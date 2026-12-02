import { test, expect, type Role } from "../../support/qa.mjs";

test("legacy dashboard links redirect to Overview", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/overview$/);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
});

test("invalid routes and missing products show navigation to a valid page", async ({ page }) => {
  const response = await page.goto("/unknown/route");
  expect(response?.status()).toBe(404);
  const title = page.getByRole("heading", { name: "Page not found" });
  await expect(title).toBeVisible();
  const overviewLink = page.getByRole("link", { name: "Go to overview", exact: true });
  await expect(overviewLink.locator("svg")).toBeVisible();
  await overviewLink.click();
  await expect(page).toHaveURL(/\/overview$/);

  await page.goto("/products/00000000-0000-0000-0000-000000000000");
  await expect(title).toBeVisible();
  const browseLink = page.getByRole("link", { name: "Browse products", exact: true });
  await expect(browseLink.locator("svg")).toBeVisible();
  await browseLink.click();
  await expect(page).toHaveURL(/\/search$/);

  await page.context().clearCookies();
  await page.goto("/unknown/route");
  await expect(overviewLink).toHaveCount(0);
  const homeLink = page.getByRole("link", { name: "Go to home", exact: true });
  await expect(homeLink.locator("svg")).toBeVisible();
  await homeLink.click();
  await expect(page).toHaveURL(/\/sign-in$/);
});

for (const [role, destination] of [
  ["ADMIN", "overview"],
  ["STAFF", "products"],
  ["PUBLIC", "search"],
] satisfies [Role, string][]) {
  test.describe(role, () => {
    test.use({ role });

    test("signed-in entry routes open the permitted home", async ({ page }) => {
      const root = await page.request.get("/", { maxRedirects: 0 });
      expect(root.headers().location).toBe("/overview");
      for (const path of ["/", "/sign-in"]) {
        await page.goto(path);
        await expect(page).toHaveURL(new RegExp(`/${destination}$`));
      }
    });
  });
}
