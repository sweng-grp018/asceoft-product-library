import { test, expect } from "../../support/qa.mjs";

for (const { count, width } of [
  { count: 3, width: 1280 },
  { count: 3, width: 390 },
  { count: 1, width: 1280 },
  { count: 0, width: 390 },
]) {
  test(`edit panel preserves its draft through ${count} photos at ${width}px`, async ({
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
        images: {
          create: Array.from({ length: count }, (_, index) => ({
            objectKey: `qa/${key}/${index}`,
            contentType: "image/png",
            isPrimary: index === 0,
          })),
        },
      },
    });
    await page.route(`**/qa/${key}/**`, async (route) => {
      if (new URL(route.request().url()).pathname.endsWith("/2")) {
        await route.fulfill({ status: 404 });
      } else {
        await route.fulfill({ path: "public/images/yellowChips.png", contentType: "image/png" });
      }
    });
    await page.goto(`/products?q=${key}`);
    await page.getByRole("button", { name: `Edit ${key}`, exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Edit product", exact: true });
    const name = sheet.getByLabel(/Product name/);
    await name.fill(`${key} revised`);
    const openProduct = sheet.getByRole("button", { name: "Open product page", exact: true });

    if (!count) {
      await expect(sheet.getByText("No photos available", { exact: true })).toBeVisible();
      await expect(sheet.getByRole("button", { name: /^View .* product photo/ })).toHaveCount(0);
      await openProduct.click();
      await expect(page).toHaveURL(new RegExp(`/products/${product.id}$`));
      expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(key);
      return;
    }

    const trigger = sheet.getByRole("button", { name: /^View .* product photo/ });
    await expect(trigger.getByRole("img", { name: key, exact: true })).toBeVisible();
    if (count > 1) await expect(trigger).toContainText(`${count} photos`);
    await trigger.click();
    const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
    await expect(gallery).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Edit product", exact: true })).toHaveCount(0);
    const tiles = gallery.getByRole("button", { name: /^Enlarge photo/ });
    await expect(tiles).toHaveCount(count);
    if (count > 1) {
      await expect(gallery.getByText("Photo unavailable")).toBeVisible();
      await expect
        .poll(() =>
          tiles.evaluateAll((elements) => {
            const first = elements[0].getBoundingClientRect();
            const second = elements[1].getBoundingClientRect();
            return window.innerWidth < 400 ? second.top > first.bottom : second.top === first.top;
          }),
        )
        .toBe(true);
    }
    const availablePhoto = tiles.filter({ has: page.getByRole("img") }).first();
    await availablePhoto.click();
    const preview = page.getByRole("dialog", { name: key, exact: true });
    await expect(preview).toBeVisible();
    await expect(preview).toHaveCSS("opacity", "1");
    await expect(preview.getByRole("img")).toHaveCSS("object-fit", "contain");
    await expect(page.getByRole("dialog", { name: "Product photos", exact: true })).toHaveCount(0);
    await preview.getByRole("button", { name: "Close", exact: true }).click();
    await expect(preview).toHaveCount(0);
    await expect(gallery).toBeVisible();
    await expect(availablePhoto).toBeFocused();
    await gallery.getByRole("button", { name: "Close", exact: true }).click();
    await expect(gallery).toHaveCount(0);
    await expect(sheet).toBeVisible();
    await expect(trigger).toBeFocused();
    await expect(name).toHaveValue(`${key} revised`);
    await expect(openProduct).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/products\\?q=${key}$`));
    expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(key);

    // Keyboard dismissal also closes only the active layer.
    await trigger.click();
    await availablePhoto.click();
    await expect(preview).toHaveCSS("opacity", "1");
    await page.keyboard.press("Escape");
    await expect(preview).toHaveCount(0);
    await expect(gallery).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(gallery).toHaveCount(0);
    await expect(sheet).toBeVisible();
    await expect(name).toHaveValue(`${key} revised`);
    await sheet.getByRole("button", { name: "Save changes", exact: true }).click();
    await expect(sheet).toHaveCount(0);
    await expect
      .poll(async () => (await db.product.findUniqueOrThrow({ where: { id: product.id } })).name)
      .toBe(`${key} revised`);
  });
}
