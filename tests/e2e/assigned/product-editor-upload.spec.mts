import { test, expect, uniquePhoto, unavailablePhoto } from "../../support/qa.mjs";

for (const width of [1280, 390]) {
  test(`edit panel uploads and prepares photos without saving its draft at ${width}px`, async ({
    page,
    key,
    db,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const product = await db.product.create({ data: { name: key, sku: key, brand: "Test" } });
    await page.goto(`/products?q=${key}`);
    await page.getByRole("button", { name: `Edit ${key}`, exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Edit product", exact: true });
    const name = sheet.getByLabel(/Product name/);
    await name.fill(`${key} revised`);
    // An invalid, unsaved product field must not block the independent photo form.
    const brand = sheet.getByRole("combobox", { name: /Brand/ });
    await brand.clear();
    await expect(brand).toHaveAttribute("aria-expanded", "true");
    await brand.press("Escape");
    await expect(brand).toHaveAttribute("aria-expanded", "false");
    await expect(brand).toHaveValue("");
    const documentStarted = await page.evaluate(() => performance.timeOrigin);
    await expect(sheet.locator("form form")).toHaveCount(0);
    await expect(
      sheet.getByText("Add a photo before preparing this product for photo search."),
    ).toBeVisible();
    const input = sheet.getByLabel("Photo", { exact: true });
    let releaseUpload: () => void = () => {};
    const uploadGate = new Promise<void>((resolve) => {
      releaseUpload = resolve;
    });
    await page.route("**/reference/**", async (route) => {
      if (route.request().method() === "PUT") {
        await uploadGate;
        await route.continue();
      } else await route.fallback();
    });
    await input.setInputFiles(uniquePhoto(key));
    await sheet.getByRole("button", { name: "Save photo", exact: true }).click();
    try {
      await expect(
        sheet.getByRole("button", { name: "Saving photo…", exact: true }),
      ).toBeDisabled();
      await expect(input).toBeDisabled();
    } finally {
      releaseUpload();
    }
    const galleryTrigger = sheet.getByRole("button", { name: /^View .* product photo/ });
    await expect(sheet.getByText("Photo saved.", { exact: true })).toBeVisible();
    await expect(galleryTrigger).toHaveAccessibleName(`View 1 product photo for ${key}`);
    await expect(input).toHaveValue("");
    await expect(name).toHaveValue(`${key} revised`);
    await input.setInputFiles(uniquePhoto(key + "-second"));
    await sheet.getByRole("button", { name: "Save photo", exact: true }).click();
    await expect(galleryTrigger).toContainText("2 photos");
    const prepare = sheet.getByRole("button", { name: "Prepare photos for search", exact: true });
    await prepare.click();
    await expect(
      sheet.getByText("Product photos are ready for search.", { exact: true }),
    ).toBeVisible();
    const prepared = await db.product.findUniqueOrThrow({
      where: { id: product.id },
      include: { images: true },
    });
    expect(prepared.name).toBe(key);
    expect(prepared.brand).toBe("Test");
    expect(prepared.indexStatus).toBe("INDEXED");
    expect(prepared.images).toHaveLength(2);
    expect(prepared.images.every((photo) => photo.embedding.length === 512)).toBe(true);

    // The newly uploaded photos retain the shared preview and deletion controls.
    await galleryTrigger.click();
    const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
    await expect(gallery.getByRole("button", { name: /^Enlarge photo/ })).toHaveCount(2);
    await gallery.getByRole("button", { name: /^Enlarge photo 1 / }).click();
    const preview = page.getByRole("dialog", { name: key, exact: true });
    await expect(preview.getByRole("img")).toHaveCSS("object-fit", "contain");
    await preview.getByRole("button", { name: "Close", exact: true }).click();
    await gallery.getByRole("button", { name: "Select", exact: true }).click();
    for (const tile of await gallery.getByRole("button", { name: /^Select photo/ }).all())
      await tile.click();
    await gallery.getByRole("button", { name: "Delete", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Delete 2 photos?", exact: true })
      .getByRole("button", { name: "Delete permanently", exact: true })
      .click();
    await expect(gallery.getByText("No photos available", { exact: true })).toBeVisible();
    await gallery.getByRole("button", { name: "Close", exact: true }).click();
    await expect(sheet).toBeVisible();
    await expect(prepare).toHaveCount(0);
    await expect(
      sheet.getByText("Add a photo before preparing this product for photo search."),
    ).toBeVisible();
    await expect(
      sheet.getByRole("button", { name: "Open product page", exact: true }),
    ).toBeVisible();
    await expect(name).toHaveValue(`${key} revised`);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStarted);
    await brand.fill("Saved brand");
    await sheet.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect
      .poll(async () => (await db.product.findUniqueOrThrow({ where: { id: product.id } })).name)
      .toBe(`${key} revised`);
  });
}

test("edit-panel photo errors preserve the product draft", async ({ page, key, db }) => {
  const product = await db.product.create({ data: { name: key, sku: key, brand: "Test" } });
  await page.goto(`/products?q=${key}`);
  await page.getByRole("button", { name: `Edit ${key}`, exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Edit product", exact: true });
  const name = sheet.getByLabel(/Product name/);
  await name.fill(`${key} revised`);
  const input = sheet.getByLabel("Photo", { exact: true });
  await input.setInputFiles({
    name: "invalid.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid photo"),
  });
  await sheet.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(sheet.getByRole("alert")).toContainText("We could not save that photo.");
  expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(0);
  await expect(name).toHaveValue(`${key} revised`);
  await input.setInputFiles(unavailablePhoto);
  await sheet.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(sheet.getByText("Photo saved.", { exact: true })).toBeVisible();
  await sheet.getByRole("button", { name: "Prepare photos for search", exact: true }).click();
  await expect(sheet.getByRole("alert")).toContainText("Indexing failed");
  await expect(name).toHaveValue(`${key} revised`);
  await expect(
    sheet.getByRole("button", { name: "Prepare photos for search", exact: true }),
  ).toBeEnabled();
  expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).indexStatus).toBe(
    "FAILED",
  );
  expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(key);
});
