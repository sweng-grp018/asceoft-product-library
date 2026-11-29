import { createServer } from "node:http";
import { test, expect, type Browser, type Page } from "@playwright/test";
import { signInQaAccount } from "../support/qa-sign-in.mjs";

const account = { email: "qa@example.test", password: "QA-only-password", role: "ADMIN" as const };
type Scenario = {
  delay?: number;
  rejection?: boolean;
  session?: boolean;
  navigate?: boolean;
  wrongRole?: boolean;
};

async function withSignInServer(
  browser: Browser,
  options: Scenario,
  run: (page: Page) => Promise<void>,
) {
  const {
    delay = 0,
    rejection = false,
    session = true,
    navigate = true,
    wrongRole = false,
  } = options;
  let authenticated = false;
  const server = createServer((request, response) => {
    if (request.url === "/api/auth/session") {
      response.setHeader("Content-Type", "application/json");
      response.end(
        JSON.stringify(
          authenticated && session
            ? { user: { email: account.email, role: wrongRole ? "STAFF" : account.role } }
            : {},
        ),
      );
    } else if (request.url === "/submit") {
      authenticated = !rejection;
      response.end("ok");
    } else {
      response.setHeader("Content-Type", "text/html");
      response.end(
        request.url === "/sign-in"
          ? `
        <form onsubmit="event.preventDefault(); fetch('/submit', {method:'POST'}).then(() => {
          ${rejection ? "document.querySelector('[role=alert]').hidden = false" : navigate ? `setTimeout(() => location.assign('/dashboard'), ${delay})` : ""}
        })">
          <label>Email address<input type="email"></label>
          <label>Password<input type="password"></label>
          <button>Sign in</button>
          <p role="alert" hidden>Check your email and password and try again.</p>
        </form>`
          : "<h1>Overview</h1>",
      );
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Missing sign-in fixture address");
    const context = await browser.newContext({ baseURL: `http://127.0.0.1:${address.port}` });
    try {
      await run(await context.newPage());
    } finally {
      await context.close();
    }
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
}

test("QA bootstrap accepts a verified session while navigation takes longer than five seconds", async ({
  browser,
}) => {
  await withSignInServer(browser, { delay: 6000 }, async (page) => {
    await signInQaAccount(page, account);
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

test("QA bootstrap identifies rejected credentials", async ({ browser }) => {
  await withSignInServer(browser, { rejection: true }, async (page) => {
    await expect(signInQaAccount(page, account, 3000)).rejects.toMatchObject({
      name: "QaSignInError",
      details: {
        stage: "authentication",
        sessionVerified: false,
        formError: "Check your email and password and try again.",
      },
    });
  });
});

test("QA bootstrap distinguishes a stalled redirect from failed authentication", async ({
  browser,
}) => {
  await withSignInServer(browser, { navigate: false }, async (page) => {
    await expect(signInQaAccount(page, account, 1000)).rejects.toMatchObject({
      name: "QaSignInError",
      details: { stage: "navigation", sessionVerified: true, path: "/sign-in" },
    });
  });
});

test("QA bootstrap rejects navigation without an authenticated session", async ({ browser }) => {
  await withSignInServer(browser, { session: false }, async (page) => {
    await expect(signInQaAccount(page, account, 1000)).rejects.toMatchObject({
      name: "QaSignInError",
      details: { stage: "authentication", sessionVerified: false, sessionStatus: 200 },
    });
  });
});

test("QA bootstrap rejects a session with the wrong role", async ({ browser }) => {
  await withSignInServer(browser, { wrongRole: true }, async (page) => {
    await expect(signInQaAccount(page, account, 3000)).rejects.toThrow("different account or role");
  });
});
