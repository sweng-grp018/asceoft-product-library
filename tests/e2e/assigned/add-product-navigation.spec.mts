import { test, expect } from "../../support/qa.mjs";

test("Add product opens after repeated visits to Overview", async ({ page }) => {
  await page.goto("/dashboard");

  const drawer = page.getByRole("dialog", { name: "Add product", exact: true });
  for (let visit = 0; visit < 2; visit++) {
    await page.getByRole("link", { name: "Add product", exact: true }).click();
    await expect(page).toHaveURL(/\/products\?new=1$/);
    await expect(drawer).toBeVisible();
    await expect(drawer.getByLabel(/Product name/)).toHaveValue("");
    await drawer.getByLabel(/Product name/).fill("Unsaved product");
    await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(drawer).toBeHidden();
    await expect(page).toHaveURL(/\/products$/);
    await page.getByRole("link", { name: "Overview", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  }

  await page.goto("/products?q=milk&page=2");
  await page.getByRole("button", { name: "Add product", exact: true }).click();
  await expect(page).toHaveURL(/\/products\?q=milk&page=2&new=1$/);
  await page.reload();
  await expect(drawer).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page).toHaveURL(/\/products\?q=milk&page=2$/);
});
