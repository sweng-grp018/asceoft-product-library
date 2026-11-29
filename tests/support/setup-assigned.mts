import { chromium, type FullConfig } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { connect } from "./qa.mjs";
import { QaSignInError, signInQaAccount } from "./qa-sign-in.mjs";

export default async function setup(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL ?? "http://localhost:3000";
  const phase = process.env.QA_PHASE ?? "assigned";
  const db = await connect();
  const ids: string[] = [];
  const sessions: Record<string, unknown> = {};
  const cleanup = async () => {
    try {
      await db.user.deleteMany({ where: { id: { in: ids } } });
    } finally {
      await db.$disconnect();
    }
  };
  try {
    const { hash } = await import("bcryptjs");
    const browser = await chromium.launch();
    try {
      for (const role of ["ADMIN", "STAFF", "PUBLIC"] as const) {
        const email = "qa-" + randomUUID() + "@example.test";
        const password = randomUUID();
        const user = await db.user.create({
          data: { name: "QA " + role, role, email, passwordHash: await hash(password, 12) },
        });
        ids.push(user.id);
        const context = await browser.newContext({ baseURL });
        try {
          const page = await context.newPage();
          const requests: { method: string; path: string; status?: number; error?: string }[] = [];
          const browserErrors: string[] = [];
          page.on("response", (response) => {
            if (requests.length < 50)
              requests.push({
                method: response.request().method(),
                path: new URL(response.url()).pathname,
                status: response.status(),
              });
          });
          page.on("pageerror", (error) =>
            browserErrors.push(error.message.replaceAll(password, "[redacted]")),
          );
          page.on("requestfailed", (request) => {
            if (requests.length < 50)
              requests.push({
                method: request.method(),
                path: new URL(request.url()).pathname,
                error: request.failure()?.errorText,
              });
          });
          try {
            const result = await signInQaAccount(page, { email, password, role });
            console.log(
              `[QA setup] ${phase}: ${role} session and navigation verified in ${result.elapsedMs}ms.`,
            );
          } catch (error) {
            const directory = resolve(".local/qa-setup", `${phase}-${role}-${Date.now()}`);
            await mkdir(directory, { recursive: true });
            await page
              .screenshot({
                path: resolve(directory, "sign-in.png"),
                fullPage: true,
                mask: [page.locator('input[type="password"]')],
              })
              .catch(() => {});
            await writeFile(
              resolve(directory, "diagnostics.json"),
              JSON.stringify(
                {
                  phase,
                  ...(error instanceof QaSignInError ? error.details : { role }),
                  message: (error instanceof Error ? error.message : String(error)).replaceAll(
                    password,
                    "[redacted]",
                  ),
                  requests,
                  browserErrors,
                },
                null,
                2,
              ),
            );
            throw new Error(
              `${error instanceof Error ? error.message : "QA sign-in failed"}\nSetup diagnostics: ${directory}`,
            );
          }
          sessions[role] = { email, cookies: await context.cookies() };
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
    process.env.ASSIGNED_QA_SESSIONS = JSON.stringify(sessions);
    return cleanup;
  } catch (error) {
    await cleanup();
    throw error;
  }
}
