import type { Page } from "@playwright/test";
import { setTimeout as delay } from "node:timers/promises";
import { login, type Role } from "./qa.mjs";

type SignInDetails = {
  role: Role;
  stage: "sign-in form" | "authentication" | "navigation" | "complete";
  path: string;
  sessionVerified: boolean;
  sessionStatus: number | null;
  formError: string | null;
  elapsedMs: number;
};

export class QaSignInError extends Error {
  constructor(
    public readonly details: SignInDetails,
    message: string,
  ) {
    super(`QA ${details.role} sign-in failed during ${details.stage}: ${message}`);
    this.name = "QaSignInError";
  }
}

export async function signInQaAccount(
  page: Page,
  account: { email: string; password: string; role: Role },
  timeout = 30000,
) {
  const started = Date.now();
  const details: SignInDetails = {
    role: account.role,
    stage: "sign-in form",
    path: "/sign-in",
    sessionVerified: false,
    sessionStatus: null,
    formError: null,
    elapsedMs: 0,
  };
  page.setDefaultTimeout(timeout);
  page.setDefaultNavigationTimeout(timeout);
  try {
    await login(page, account.email, account.password);
    details.stage = "authentication";
    const deadline = Date.now() + timeout;
    while (!details.sessionVerified) {
      const alert = page.locator("form").getByRole("alert").first();
      if (await alert.isVisible()) {
        details.formError = (await alert.innerText()).replaceAll(account.password, "[redacted]");
        throw new Error(`Sign-in was rejected: ${details.formError}`);
      }
      let session: { user?: { email?: string; role?: string } } | null = null;
      try {
        const response = await page.request.get("/api/auth/session", {
          timeout: Math.max(1, Math.min(5000, deadline - Date.now())),
        });
        details.sessionStatus = response.status();
        if (response.ok()) session = await response.json();
      } catch {
        // Preserve the authentication deadline while a cold session route compiles.
      }
      if (session?.user) {
        if (session.user.email !== account.email || session.user.role !== account.role)
          throw new Error("The session belongs to a different account or role.");
        details.sessionVerified = true;
      } else {
        if (Date.now() >= deadline)
          throw new Error("No matching authenticated session was created before the deadline.");
        await delay(100);
      }
    }
    details.stage = "navigation";
    await page.waitForURL((url) => url.pathname !== "/sign-in", {
      timeout,
      waitUntil: "domcontentloaded",
    });
    details.stage = "complete";
    details.path = new URL(page.url()).pathname;
    details.elapsedMs = Date.now() - started;
    return details;
  } catch (error) {
    details.path = new URL(page.url()).pathname;
    details.elapsedMs = Date.now() - started;
    const message = (error instanceof Error ? error.message : String(error)).replaceAll(
      account.password,
      "[redacted]",
    );
    throw new QaSignInError(details, message);
  }
}
