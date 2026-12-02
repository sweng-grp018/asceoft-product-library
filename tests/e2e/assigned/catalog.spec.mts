import { test, expect, type Role } from "../../support/qa.mjs";

for (const role of ["STAFF", "ADMIN", "PUBLIC"] as Role[]) {
  test.describe(role, () => {
    test.use({ role });
    test("catalog creation follows role", async ({ page, key, db }) => {
      await page.goto("/products/new");
      if (role === "PUBLIC") {
        await expect(page).toHaveURL(/\/search$/);
        return;
      }
      await expect(page.getByRole("heading", { name: "Add a product" })).toBeVisible();
      await expect(page.getByLabel(/Product name/)).toHaveAttribute(
        "placeholder",
        "Jasmine Rice 5 kg",
      );
      await expect(page.getByLabel("Brand")).toHaveAttribute("placeholder", "Jolly");
      await expect(page.getByLabel("Category")).toHaveAttribute("placeholder", "Rice & grains");
      const code = page.getByLabel("Product code");
      await expect(code).toHaveAttribute("readonly", "");
      await expect(code).toHaveValue(/^PH-GR-/);
      const preview = await code.inputValue();
      await page.getByLabel(/Product name/).fill(key);
      await page.getByRole("button", { name: "Save product" }).click();
      await expect.poll(() => db.product.count({ where: { name: key } })).toBe(1);
      await expect(page.getByRole("heading", { name: key, exact: true })).toBeVisible();
      expect((await db.product.findFirstOrThrow({ where: { name: key } })).sku).toBe(preview);
      await expect(page).toHaveURL(/\/products\?new=1$/);
      const sheet = page.getByRole("dialog", { name: "Add product", exact: true });
      await expect(sheet).toBeVisible();
      await sheet.getByLabel(/Product name/).fill(key);
      await sheet.getByLabel(/Brand/).fill("Test");
      await sheet.getByRole("button", { name: "Continue", exact: true }).click();
      if (role === "ADMIN") {
        await sheet.getByRole("button", { name: "Continue", exact: true }).click();
      }
      await sheet.getByRole("button", { name: "Create product", exact: true }).click();
      await expect.poll(() => db.product.count({ where: { name: key } })).toBe(1);
      await expect(page.getByText(`${key} saved.`, { exact: true })).toBeVisible();
    });
    test("only Admin may edit the product", async ({ page, account, key, db }) => {
      const product = await db.product.create({ data: { sku: key, name: key } });
      const headers = account.headers;
      const url = "http://localhost:4000/products/" + product.id;
      const edit = await page.request.patch(url, { headers, data: { name: key + " revised" } });
      expect(edit.status()).toBe(role === "ADMIN" ? 200 : 403);
      expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(
        role === "ADMIN" ? key + " revised" : key,
      );
    });
    test("only Admin may permanently delete a product", async ({ page, account, key, db }) => {
      const product = await db.product.create({ data: { sku: key, name: key } });
      const headers = account.headers;
      const url = "http://localhost:4000/products/" + product.id;
      const deletion = await page.request.delete(url, { headers });
      expect(deletion.status()).toBe(role === "ADMIN" ? 204 : 403);
      const remaining = await db.product.findUnique({ where: { id: product.id } });
      if (role === "ADMIN") expect(remaining).toBeNull();
      else expect(remaining).toEqual(product);
      expect((await page.request.get(url)).status()).toBe(role === "ADMIN" ? 404 : 200);
      const list = await (
        await page.request.get("http://localhost:4000/products", { params: { q: key } })
      ).json();
      expect(list.total).toBe(role === "ADMIN" ? 0 : 1);
    });
  });
}

for (const role of ["STAFF", "ADMIN"] as const) {
  test.describe(`${role} product categories`, () => {
    test.use({ role });

    test("can reopen the category menu and save a different category", async ({
      page,
      key,
      db,
    }) => {
      if (role === "STAFF") await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/products");
      await page.getByRole("button", { name: "Add product", exact: true }).click();
      const form = page.getByRole("dialog", { name: "Add product", exact: true });
      const category = form.getByLabel("Category", { exact: true });
      const trigger = form.getByRole("button", { name: "Choose a category", exact: true });
      const menu = page.getByRole("menu", { name: "Choose a category", exact: true });

      const code = form.getByLabel("Product code");
      await expect(code).toHaveAttribute("readonly", "");
      await expect(code).toHaveValue(/^PH-GR-/);
      const preview = await code.inputValue();
      await expect(form.getByRole("button", { name: "Generate new code" })).toHaveCount(0);
      await form.getByLabel(/Product name/).fill(key);
      await form.getByLabel(/Brand/).fill("Test groceries");
      await trigger.click();
      await menu.getByRole("menuitemradio", { name: "Canned food", exact: true }).click();
      await expect(category).toHaveValue("Canned food");

      if (role === "ADMIN") await trigger.press("ArrowDown");
      else await trigger.click();
      await expect(
        menu.getByRole("menuitemradio", { name: "Canned food", exact: true, checked: true }),
      ).toBeVisible();
      await menu.getByRole("menuitemradio", { name: "Milk & dairy", exact: true }).click();
      await expect(category).toHaveValue("Milk & dairy");

      await form.getByRole("button", { name: "Continue", exact: true }).click();
      if (role === "ADMIN") {
        await form.getByRole("button", { name: "Continue", exact: true }).click();
      }
      await expect(form.getByText(preview, { exact: true })).toBeVisible();
      await expect(form.getByText("Milk & dairy", { exact: true })).toBeVisible();
      await form.getByRole("button", { name: "Create product", exact: true }).click();
      await expect
        .poll(async () => (await db.product.findFirst({ where: { name: key } }))?.category)
        .toBe("Milk & dairy");
      expect((await db.product.findFirstOrThrow({ where: { name: key } })).sku).toBe(preview);
    });
  });
}

test("the products API assigns the product code and rejects client-supplied codes", async ({
  account,
  page,
  key,
  db,
}) => {
  const url = "http://localhost:4000/products";
  const headers = account.headers;
  const supplied = await page.request.post(url, { headers, data: { sku: key, name: key } });
  expect(supplied.status()).toBe(400);
  expect(await db.product.count({ where: { name: key } })).toBe(0);

  const previewResponse = await page.request.post(url + "/code-preview", { headers });
  expect(previewResponse.status()).toBe(200);
  const { code, token } = await previewResponse.json();

  const invalid = await page.request.post(url, {
    headers,
    data: { name: key, codeToken: token + "!" },
  });
  expect(invalid.status()).toBe(400);
  expect(await db.product.count({ where: { name: key } })).toBe(0);

  const created = await page.request.post(url, { headers, data: { name: key, codeToken: token } });
  expect(created.status()).toBe(201);
  const { product } = await created.json();
  expect(product.sku).toBe(code);

  const changed = await page.request.patch(url + "/" + product.id, {
    headers,
    data: { sku: key, name: key + " revised" },
  });
  expect(changed.status()).toBe(400);
  expect(await db.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
    sku: product.sku,
    name: key,
  });
});
