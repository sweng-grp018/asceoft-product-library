import { test, expect, uniquePhoto } from "../../support/qa.mjs";

for (const width of [1280, 390]) {
  test(`product gallery selects, deletes and uploads photos at ${width}px`, async ({
    page,
    key,
    db,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    const product = await db.product.create({
      data: {
        sku: key,
        name: key,
        images: {
          create: Array.from({ length: 3 }, (_, index) => ({
            objectKey: `qa/${key}/${index}`,
            contentType: "image/png",
          })),
        },
      },
    });
    await page.route(`**/qa/${key}/**`, (route) =>
      route.fulfill({ path: "public/images/yellowChips.png", contentType: "image/png" }),
    );
    await page.goto(`/products/${product.id}`);
    const documentStarted = await page.evaluate(() => performance.timeOrigin);
    const trigger = page.getByRole("button", { name: /^View .* product photo/ });
    await expect(trigger).toContainText("3 photos");
    await trigger.click();
    const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
    await expect(gallery.getByRole("button", { name: "Delete", exact: true })).toBeDisabled();
    await gallery.getByRole("button", { name: /^Enlarge photo 1 / }).click();
    const preview = page.getByRole("dialog", { name: key, exact: true });
    await expect(preview.getByRole("img")).toHaveCSS("object-fit", "contain");
    await preview.getByRole("button", { name: "Close", exact: true }).click();
    await expect(gallery).toBeVisible();

    await gallery.getByRole("button", { name: "Select", exact: true }).click();
    const tiles = gallery.getByRole("button", { name: /^Select photo/ });
    await tiles.nth(0).click();
    await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect(gallery.getByRole("status")).toHaveText("1 selected");
    await tiles.nth(0).click();
    await expect(tiles.nth(0)).toHaveAttribute("aria-pressed", "false");
    await expect(gallery.getByRole("button", { name: "Delete", exact: true })).toBeDisabled();
    await tiles.nth(0).click();
    await tiles.nth(1).click();
    await expect(gallery.getByRole("status")).toHaveText("2 selected");
    await expect(preview).toHaveCount(0);
    await gallery.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(tiles).toHaveCount(0);
    await expect(gallery.getByRole("button", { name: /^Enlarge photo/ })).toHaveCount(3);

    await gallery.getByRole("button", { name: "Select", exact: true }).click();
    await expect(gallery.getByRole("status")).toHaveText("0 selected");
    await tiles.nth(0).click();
    await tiles.nth(1).click();
    await gallery.getByRole("button", { name: "Delete", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "Delete 2 photos?", exact: true });
    await expect(confirmation).toBeVisible();
    await expect(page.getByRole("dialog", { name: "Product photos", exact: true })).toHaveCount(0);
    await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(gallery.getByRole("status")).toHaveText("2 selected");
    expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(3);
    await gallery.getByRole("button", { name: "Delete", exact: true }).click();
    await confirmation.getByRole("button", { name: "Delete permanently", exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(gallery).toBeVisible();
    await expect(gallery.getByRole("button", { name: /^Enlarge photo/ })).toHaveCount(1);
    await expect(gallery.locator(":focus")).toHaveCount(1);
    expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(1);
    await gallery.getByRole("button", { name: "Close", exact: true }).click();
    await expect(trigger).toHaveAccessibleName(`View 1 product photo for ${key}`);

    await trigger.click();
    await gallery.getByRole("button", { name: "Select", exact: true }).click();
    await tiles.first().click();
    await gallery.getByRole("button", { name: "Delete", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Delete photo?", exact: true })
      .getByRole("button", { name: "Delete permanently", exact: true })
      .click();
    await expect(gallery.getByText("No photos saved yet", { exact: true })).toBeVisible();
    await expect(gallery.getByRole("button", { name: "Delete", exact: true })).toBeDisabled();
    await gallery.getByRole("button", { name: "Close", exact: true }).click();
    await expect(gallery).toHaveCount(0);
    await expect(page.getByText("No photos saved yet", { exact: true })).toBeVisible();
    await expect(trigger).toHaveCount(0);
    expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(0);

    const upload = page.getByLabel("Photo", { exact: true });
    await upload.focus();
    await expect(upload).toBeFocused();
    await upload.setInputFiles(uniquePhoto(key));
    await page.getByRole("button", { name: "Save photo", exact: true }).click();
    await expect(page.getByText("Photo saved.", { exact: true })).toBeVisible();
    await expect(trigger).toHaveAccessibleName(`View 1 product photo for ${key}`);
    await expect(trigger.getByRole("img", { name: key, exact: true })).toBeVisible();
    expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(1);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStarted);
    await expect(page).toHaveURL(new RegExp(`/products/${product.id}$`));
    await expect(page.getByRole("link", { name: "Back to products", exact: true })).toHaveAttribute(
      "href",
      "/products",
    );
  });
}

test("a failed deletion retains the selection and can be retried", async ({ page, key, db }) => {
  const product = await db.product.create({
    data: {
      name: key,
      sku: key,
      images: { create: { objectKey: `qa/${key}`, contentType: "image/png" } },
    },
  });
  await page.goto(`/products/${product.id}`);
  await page.getByRole("button", { name: /^View 1 product photo/ }).click();
  const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
  await gallery.getByRole("button", { name: "Select", exact: true }).click();
  await gallery.getByRole("button", { name: /^Select photo/ }).click();
  await gallery.getByRole("button", { name: "Delete", exact: true }).click();
  await page.route(
    `**/products/${product.id}`,
    async (route) => {
      if (route.request().method() === "POST" && route.request().headers()["next-action"]) {
        await route.abort("failed");
      } else {
        await route.fallback();
      }
    },
    { times: 1 },
  );
  const confirmation = page.getByRole("dialog", { name: "Delete photo?", exact: true });
  await confirmation.getByRole("button", { name: "Delete permanently", exact: true }).click();
  await expect(
    confirmation.getByText("We could not delete the selected photos. Please try again."),
  ).toBeVisible();
  expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(1);
  await confirmation.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(gallery.getByRole("status")).toHaveText("1 selected");
  await expect(gallery.getByRole("button", { name: /^Select photo/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await gallery.getByRole("button", { name: "Delete", exact: true }).click();
  await confirmation.getByRole("button", { name: "Delete permanently", exact: true }).click();
  await expect(confirmation).toHaveCount(0);
  await expect(gallery.getByText("No photos saved yet", { exact: true })).toBeVisible();
  expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(0);
});

test.describe("Staff photo access", () => {
  test.use({ role: "STAFF" });
  test("staff can preview photos without deletion or upload controls", async ({
    page,
    key,
    db,
  }) => {
    const product = await db.product.create({
      data: {
        name: key,
        sku: key,
        images: { create: { objectKey: `qa/${key}`, contentType: "image/png" } },
      },
    });
    await page.goto(`/products/${product.id}`);
    await expect(page.getByRole("button", { name: "Save photo", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: /^View 1 product photo/ }).click();
    const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
    await expect(gallery.getByRole("button", { name: "Select", exact: true })).toHaveCount(0);
    await expect(gallery.getByRole("button", { name: "Delete", exact: true })).toHaveCount(0);
    await gallery.getByRole("button", { name: /^Enlarge photo/ }).click();
    await expect(page.getByRole("dialog", { name: key, exact: true })).toBeVisible();
  });
});
