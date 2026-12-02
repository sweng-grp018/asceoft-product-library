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

      await expect(form.getByLabel("Product code")).toBeEditable();
      await expect(form.getByLabel("Product code")).toHaveAttribute(
        "placeholder",
        "Assigned when saved",
      );
      await expect(form.getByRole("button", { name: "Generate new code" })).toHaveCount(0);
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

      await category.click();
      await category.fill("milk");
      await expect(
        options.getByRole("option", { name: "Milk & dairy", exact: true }),
      ).toBeVisible();
      await category.press("ArrowDown");
      await category.press("Enter");
      await expect(category).toHaveValue("Milk & dairy");

      await form.getByRole("button", { name: "Continue", exact: true }).click();
      if (role === "ADMIN") {
        await form.getByRole("button", { name: "Continue", exact: true }).click();
      }
      await expect(form.getByText("Assigned when saved", { exact: true })).toBeVisible();
      await expect(form.getByText("Milk & dairy", { exact: true })).toBeVisible();
      await form.getByRole("button", { name: "Create product", exact: true }).click();
      await expect
        .poll(async () => (await db.product.findFirst({ where: { name: key } }))?.category)
        .toBe("Milk & dairy");
      expect((await db.product.findFirstOrThrow({ where: { name: key } })).sku).toMatch(
        /^PH-GR-\d{5}$/,
      );
    });

    test("can create a product with a manually entered code", async ({ page, key, db }) => {
      const manualCode = key + "-MANUAL";
      await page.goto("/products?new=1");
      const form = page.getByRole("dialog", { name: "Add product", exact: true });
      await form.getByLabel("Product code").fill(manualCode);
      await form.getByLabel(/Product name/).fill(key);
      await form.getByLabel(/Brand/).fill("Test groceries");
      await form.getByRole("button", { name: "Continue", exact: true }).click();
      if (role === "ADMIN") {
        await form.getByRole("button", { name: "Continue", exact: true }).click();
      }
      await expect(form.getByText(manualCode, { exact: true })).toBeVisible();
      await form.getByRole("button", { name: "Create product", exact: true }).click();
      await expect
        .poll(async () => (await db.product.findFirst({ where: { name: key } }))?.sku)
        .toBe(manualCode);
    });
  });
}

test("the products API preserves manual codes and rejects duplicates", async ({
  account,
  page,
  key,
  db,
}) => {
  const url = "http://localhost:4000/products";
  const headers = account.headers;
  const supplied = await page.request.post(url, { headers, data: { sku: key, name: key } });
  expect(supplied.status()).toBe(201);
  const { product } = await supplied.json();
  expect(product.sku).toBe(key);
  expect(await db.product.findUniqueOrThrow({ where: { id: product.id } })).toMatchObject({
    sku: key,
    name: key,
  });

  const duplicate = await page.request.post(url, {
    headers,
    data: { sku: key, name: key + " duplicate" },
  });
  expect(duplicate.status()).toBe(409);
  expect(await db.product.count({ where: { sku: key } })).toBe(1);
  expect(await db.product.count({ where: { name: key + " duplicate" } })).toBe(0);
});

for (const [label, sku] of [
  ["omitted", undefined],
  ["empty", ""],
  ["whitespace", "   "],
] as const) {
  test(`the products API assigns a five-digit code when ${label} and locks it after creation`, async ({
    account,
    page,
    key,
    db,
  }) => {
    const url = "http://localhost:4000/products";
    const headers = account.headers;
    const created = await page.request.post(url, {
      headers,
      data: { name: key, ...(sku === undefined ? {} : { sku }) },
    });
    expect(created.status()).toBe(201);
    const { product } = await created.json();
    expect(product.sku).toMatch(/^PH-GR-\d{5}$/);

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
}
