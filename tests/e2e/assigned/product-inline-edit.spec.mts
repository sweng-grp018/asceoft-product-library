import { test, expect, uniquePhoto } from "../../support/qa.mjs";

for (const width of [1280, 390]) {
  test(`product details edit inline and retain photo interactions at ${width}px`, async ({
    page,
    key,
    db,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const product = await db.product.create({
      data: {
        name: key,
        sku: key,
        brand: "Test groceries",
        category: "Snacks",
        description: "Original description",
        images: { create: { objectKey: `qa/${key}`, contentType: "image/png" } },
      },
    });
    await page.route(`**/qa/${key}*`, (route) =>
      route.fulfill({ path: "public/images/yellowChips.png", contentType: "image/png" }),
    );
    await page.goto(`/products/${product.id}`);
    const initialUrl = page.url();
    const documentStarted = await page.evaluate(() => performance.timeOrigin);
    const details = page.getByRole("region", { name: "Product details", exact: true });
    const photos = page.getByRole("region", { name: "Product photos", exact: true });
    await expect(details.getByRole("heading", { name: key, exact: true })).toBeVisible();
    await expect(details.getByText("Test groceries", { exact: true })).toBeVisible();
    const positions = await page.getByRole("region").evaluateAll((regions) =>
      regions.map((region) => {
        const box = region.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, left: box.left, width: box.width };
      }),
    );
    expect(positions[1].top).toBeGreaterThan(positions[0].bottom);
    expect(positions[1].left).toBe(positions[0].left);
    expect(positions[1].width).toBe(positions[0].width);
    const outline = () => details.evaluate((element) => getComputedStyle(element).outlineColor);
    const originalOutline = await outline();
    const edit = details.getByRole("button", { name: "Edit product", exact: true });
    await edit.click();
    const name = details.getByLabel(/Product name/);
    await expect(name).toBeFocused();
    await expect(details.getByLabel("Product code (read only)", { exact: true })).toHaveAttribute(
      "readonly",
      "",
    );
    await expect.poll(outline).not.toBe(originalOutline);
    await name.fill("Discard this name");
    await details.getByLabel(/Brand/).fill("Discard this brand");
    await details.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(edit).toBeFocused();
    await expect(details.getByRole("heading", { name: key, exact: true })).toBeVisible();
    await expect.poll(outline).toBe(originalOutline);
    await edit.click();
    await expect(name).toHaveValue(key);
    await expect(details.getByLabel(/Brand/)).toHaveValue("Test groceries");
    await name.fill("");
    await details.getByRole("button", { name: "Save changes", exact: true }).click();
    expect(await name.evaluate((element: HTMLInputElement) => element.validity.valueMissing)).toBe(
      true,
    );
    // Server validation also keeps the form and entered values intact.
    await name.fill("   ");
    await details.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(details.getByRole("alert")).toContainText("Enter a product name");
    await name.fill(`${key} revised`);
    await details.getByLabel(/Brand/).fill("Updated groceries");
    await details.getByLabel("Category", { exact: true }).fill("Canned goods");
    await details.getByLabel("Description", { exact: true }).fill("Updated description");

    await photos.getByRole("button", { name: /^View 1 product photo/ }).click();
    const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
    await gallery.getByRole("button", { name: /^Enlarge photo/ }).click();
    await page
      .getByRole("dialog", { name: key, exact: true })
      .getByRole("button", { name: "Close", exact: true })
      .click();
    await gallery.getByRole("button", { name: "Close", exact: true }).click();
    await expect(name).toHaveValue(`${key} revised`);
    await photos.getByLabel("Photo", { exact: true }).setInputFiles(uniquePhoto(key));
    await photos.getByRole("button", { name: "Save photo", exact: true }).click();
    await expect(photos.getByRole("button", { name: /^View 2 product photos/ })).toBeVisible();
    await expect(name).toHaveValue(`${key} revised`);
    expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(key);

    let releaseSave: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      releaseSave = resolve;
    });
    await page.route(`**/products/${product.id}`, async (route) => {
      if (route.request().method() === "POST") await gate;
      await route.continue();
    });
    await details.getByRole("button", { name: "Save changes", exact: true }).click();
    try {
      await expect(details.getByRole("button", { name: "Saving…", exact: true })).toBeDisabled();
      await expect(name).toBeDisabled();
      await expect(details.getByRole("button", { name: "Cancel", exact: true })).toBeDisabled();
    } finally {
      releaseSave();
    }
    await expect(edit).toBeVisible();
    await expect(
      details.getByRole("heading", { name: `${key} revised`, exact: true }),
    ).toBeVisible();
    await expect(details.getByText("Updated groceries", { exact: true })).toBeVisible();
    await expect(details.getByText("Updated description", { exact: true })).toBeVisible();
    await expect.poll(outline).toBe(originalOutline);
    await expect(edit).toBeFocused();
    const saved = await db.product.findUniqueOrThrow({ where: { id: product.id } });
    expect(saved).toMatchObject({
      name: `${key} revised`,
      brand: "Updated groceries",
      category: "Canned goods",
      description: "Updated description",
      sku: key,
    });
    expect(page.url()).toBe(initialUrl);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStarted);
  });
}

test("inline edit retains its draft after a failed save", async ({ page, key, db }) => {
  const product = await db.product.create({ data: { name: key, sku: key, brand: "Test" } });
  await page.goto(`/products/${product.id}`);
  const details = page.getByRole("region", { name: "Product details", exact: true });
  await details.getByRole("button", { name: "Edit product", exact: true }).click();
  await details.getByLabel(/Product name/).fill(`${key} revised`);
  await page.route(`**/products/${product.id}`, (route) => route.abort("failed"), { times: 1 });
  await details.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(details.getByRole("alert")).toHaveText(
    "We could not save your changes. Please try again.",
  );
  await expect(details.getByLabel(/Product name/)).toHaveValue(`${key} revised`);
  expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(key);
  await details.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(details.getByRole("heading", { name: `${key} revised`, exact: true })).toBeVisible();
});

test.describe("Staff product details", () => {
  test.use({ role: "STAFF" });
  test("staff sees product information without inline editing controls", async ({
    page,
    key,
    db,
  }) => {
    const product = await db.product.create({ data: { name: key, sku: key, brand: "Test" } });
    await page.goto(`/products/${product.id}`);
    const details = page.getByRole("region", { name: "Product details", exact: true });
    await expect(details.getByRole("heading", { name: key, exact: true })).toBeVisible();
    await expect(details.getByRole("button", { name: "Edit product", exact: true })).toHaveCount(0);
    await expect(details.getByRole("form", { name: "Edit product", exact: true })).toHaveCount(0);
  });
});
