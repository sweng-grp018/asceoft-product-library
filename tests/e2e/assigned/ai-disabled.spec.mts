import { expect, test, uniquePhoto } from "../../support/qa.mjs";

test("without an AI service the catalog displays the unavailable state", async ({
  page,
  account,
}) => {
  const api = "http://localhost:4000/products/image-search";
  const status = await page.request.get(api + "/status");
  expect(await status.json()).toEqual({ enabled: false });
  await page.goto("/search?mode=image");
  await expect(
    page.getByText(
      "Photo search is unavailable right now. You can still search by name or product code.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Find matching products" })).toHaveCount(0);
  expect((await page.request.post(api, { headers: account.headers })).status()).toBe(503);
});

test("edit panel can upload photos while preparation is unavailable", async ({ page, key, db }) => {
  const product = await db.product.create({ data: { name: key, sku: key, brand: "Test" } });
  await page.goto(`/products?q=${key}`);
  await page.getByRole("button", { name: `Edit ${key}`, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Edit product", exact: true });
  await sheet.getByLabel(/Product name/).fill(`${key} revised`);
  await expect(
    sheet.getByText(
      "Photo search is not available yet. You can still save photos and find products by name.",
    ),
  ).toBeVisible();
  await expect(
    sheet.getByRole("button", { name: "Prepare photos for search", exact: true }),
  ).toHaveCount(0);
  await sheet.getByLabel("Photo", { exact: true }).setInputFiles(uniquePhoto(key));
  await sheet.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(sheet.getByRole("button", { name: /^View 1 product photo/ })).toBeVisible();
  await expect(sheet.getByLabel(/Product name/)).toHaveValue(`${key} revised`);
  expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(key);
});

test("workspace Photo search keeps both modes inline and unavailable when AI is disabled", async ({
  page,
}) => {
  await page.goto("/repository?tab=search");
  await expect(
    page.getByText(
      "Photo search is unavailable right now. You can still save and view shelf photos.",
    ),
  ).toBeVisible();
  await page.getByRole("tab", { name: "Quick photo lookup", exact: true }).click();
  await expect(page).toHaveURL(/\/repository\?tab=search&mode=lookup$/);
  await expect(
    page.getByText(
      "Photo search is unavailable right now. You can still search products by name or product code.",
    ),
  ).toBeVisible();
});
