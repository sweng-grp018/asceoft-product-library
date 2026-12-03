import { test, expect, type Role } from "../../support/qa.mjs";

const productsUrl = new URL("/products", process.env.API_INTERNAL_URL ?? "http://localhost:4000")
  .href;

for (const role of ["STAFF", "ADMIN", "PUBLIC"] as Role[]) {
  test.describe(role, () => {
    test.use({ role });
    test("catalog creation follows role", async ({ page, key, db }) => {
      await page.goto("/products/new");
      if (role === "PUBLIC") {
        await expect(page).toHaveURL(/\/search$/);
        return;
      }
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
      await expect(page.getByText(`${key} saved.`, { exact: true })).toBeVisible();
      await expect(sheet).toBeHidden();
      await expect(page.getByRole("link", { name: key, exact: true })).toBeVisible();
      await expect.poll(() => db.product.count({ where: { name: key } })).toBe(1);
    });
    test("only Admin may edit the product", async ({ page, account, key, db }) => {
      const product = await db.product.create({ data: { sku: key, name: key } });
      const headers = account.headers;
      const url = productsUrl + "/" + product.id;
      const edit = await page.request.patch(url, { headers, data: { name: key + " revised" } });
      expect(edit.status()).toBe(role === "ADMIN" ? 200 : 403);
      expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(
        role === "ADMIN" ? key + " revised" : key,
      );
    });
    test("only Admin may permanently delete a product", async ({ page, account, key, db }) => {
      const product = await db.product.create({ data: { sku: key, name: key } });
      const headers = account.headers;
      const url = productsUrl + "/" + product.id;
      const deletion = await page.request.delete(url, { headers });
      expect(deletion.status()).toBe(role === "ADMIN" ? 204 : 403);
      const remaining = await db.product.findUnique({ where: { id: product.id } });
      if (role === "ADMIN") expect(remaining).toBeNull();
      else expect(remaining).toEqual(product);
      expect((await page.request.get(url)).status()).toBe(role === "ADMIN" ? 404 : 200);
      const list = await (await page.request.get(productsUrl, { params: { q: key } })).json();
      expect(list.total).toBe(role === "ADMIN" ? 0 : 1);
    });
  });
}

for (const role of ["STAFF", "ADMIN"] as const) {
  test.describe(`${role} product categories`, () => {
    test.use({ role });

    test("can search product suggestions and save a different category", async ({
      page,
      key,
      db,
    }) => {
      if (role === "STAFF") await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/products");
      await page.getByRole("button", { name: "Add product", exact: true }).click();
      const form = page.getByRole("dialog", { name: "Add product", exact: true });
      const category = form.getByLabel("Category", { exact: true });
      const brand = form.getByRole("combobox", { name: /Brand/ });
      const options = form.getByRole("listbox");

      const codeField = form.getByLabel("Product code (Read only)", { exact: true });
      await expect(codeField).toHaveValue(/^PH-GR-\d{5}$/);
      await expect(codeField).not.toBeEditable();
      const previewedCode = await codeField.inputValue();
      await form.getByLabel(/Product name/).fill(key);
      await brand.click();
      await expect
        .poll(() => options.evaluate((list) => list.scrollHeight > list.clientHeight))
        .toBe(true);
      await brand.press("Escape");
      await expect(form).toBeVisible();
      await expect(options).toBeHidden();
      await brand.click();
      await brand.fill("silv");
      await options.getByRole("option", { name: "Silver Swan", exact: true }).click();
      await expect(brand).toHaveValue("Silver Swan");
      await brand.fill("Test groceries");
      await category.click();
      await category.fill("canned");
      await expect(options.getByRole("option", { name: "Milk & dairy", exact: true })).toHaveCount(
        0,
      );
      await options.getByRole("option", { name: "Canned food", exact: true }).click();
      await expect(category).toHaveValue("Canned food");
      await expect(options).toHaveCount(0);

      await category.fill("milk");
      const milkOption = options.getByRole("option", { name: "Milk & dairy", exact: true });
      await expect(milkOption).toHaveAttribute("id", /.+/);
      const optionId = await milkOption.evaluate((option) => option.id);
      await category.press("ArrowDown");
      await expect(category).toHaveAttribute("aria-activedescendant", optionId);
      await category.press("Enter");
      await expect(category).toHaveValue("Milk & dairy");

      await form.getByRole("button", { name: "Continue", exact: true }).click();
      if (role === "ADMIN") {
        await form.getByRole("button", { name: "Continue", exact: true }).click();
      }
      await expect(form.getByText(previewedCode, { exact: true })).toBeVisible();
      await expect(form.getByText("Milk & dairy", { exact: true })).toBeVisible();
      await form.getByRole("button", { name: "Create product", exact: true }).click();
      await expect
        .poll(async () => (await db.product.findFirst({ where: { name: key } }))?.category)
        .toBe("Milk & dairy");
      expect((await db.product.findFirstOrThrow({ where: { name: key } })).sku).toBe(previewedCode);
    });
  });
}

test("the add drawer refreshes a taken code and preserves the draft", async ({ page, key, db }) => {
  await page.goto("/products?new=1");
  const drawer = page.getByRole("dialog", { name: "Add product", exact: true });
  const code = drawer.getByLabel("Product code (Read only)", { exact: true });
  await expect(code).toHaveValue(/^PH-GR-\d{5}$/);
  const takenCode = await code.inputValue();
  await db.product.create({ data: { sku: takenCode, name: `${key} Other product` } });
  await drawer.getByLabel(/Product name/).fill(key);
  await drawer.getByLabel(/Brand/).fill("Test groceries");
  await drawer.getByRole("button", { name: "Continue", exact: true }).click();
  await drawer.getByRole("button", { name: "Continue", exact: true }).click();
  const submit = drawer.getByRole("button", { name: "Create product", exact: true });
  await submit.click();
  await expect(drawer.getByRole("status")).toHaveText("Review the new product code before saving.");
  await expect(drawer.getByText(takenCode, { exact: true })).toHaveCount(0);
  await expect(drawer.getByText(key, { exact: true })).toBeVisible();
  await submit.click();
  await expect
    .poll(async () => (await db.product.findFirst({ where: { name: key } }))?.sku)
    .toMatch(/^PH-GR-\d{5}$/);
});

test("the products API rejects manually supplied codes on create and edit", async ({
  account,
  page,
  key,
  db,
}) => {
  const headers = account.headers;
  const supplied = await page.request.post(productsUrl, { headers, data: { sku: key, name: key } });
  expect(supplied.status()).toBe(400);
  expect(await db.product.count({ where: { name: key } })).toBe(0);
  const created = await page.request.post(productsUrl, { headers, data: { name: key } });
  expect(created.status()).toBe(201);
  const { product } = await created.json();
  expect(product.sku).toMatch(/^PH-GR-\d{5}$/);

  const changed = await page.request.patch(productsUrl + "/" + product.id, {
    headers,
    data: { sku: key, name: key + " revised" },
  });
  expect(changed.status()).toBe(400);
  expect(await db.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
    sku: product.sku,
    name: key,
  });
});

test("the edit drawer and edit page display the stored code as read only", async ({
  page,
  key,
  db,
}) => {
  const product = await db.product.create({ data: { sku: key, name: key } });
  await page.goto(`/products?q=${key}`);
  await page.getByRole("button", { name: `Edit ${key}`, exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Edit product", exact: true });
  const drawerCode = drawer.getByLabel("Product code (Read only)", { exact: true });
  await expect(drawerCode).toHaveValue(key);
  await expect(drawerCode).not.toBeEditable();

  await page.goto(`/products/${product.id}/edit`);
  const pageCode = page.getByLabel("Product code (Read only)", { exact: true });
  await expect(pageCode).toHaveValue(key);
  await expect(pageCode).not.toBeEditable();
});
