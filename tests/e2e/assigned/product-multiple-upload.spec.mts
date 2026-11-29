import type { Page } from "@playwright/test";
import { test, expect, uniquePhoto } from "../../support/qa.mjs";

async function openPhotoEditor(page: Page, surface: "panel" | "details", id: string, key: string) {
  await page.goto(surface === "panel" ? `/products?q=${key}` : `/products/${id}`);
  if (surface === "panel")
    await page.getByRole("button", { name: `Edit ${key}`, exact: true }).click();
  const editor =
    surface === "panel"
      ? page.getByRole("dialog", { name: "Edit product", exact: true })
      : page.getByRole("region", { name: "Product details", exact: true });
  if (surface === "details")
    await editor.getByRole("button", { name: "Edit product", exact: true }).click();
  const name = editor.getByLabel(/Product name/);
  await name.fill(`${key} revised`);
  const photos =
    surface === "panel"
      ? editor
      : page.getByRole("region", { name: "Product photos", exact: true });
  return { editor, photos, name };
}

for (const surface of ["panel", "details"] as const) {
  for (const width of [1280, 390]) {
    test(`${surface} saves a multiple-photo selection at ${width}px`, async ({ page, key, db }) => {
      await page.setViewportSize({ width, height: 900 });
      const product = await db.product.create({ data: { sku: key, name: key, brand: "Test" } });
      const { editor, photos, name } = await openPhotoEditor(page, surface, product.id, key);
      const input = photos.getByLabel("Photo", { exact: true });
      await expect(input).toHaveJSProperty("multiple", true);
      const files = ["front", "back", "side"].map((part) => ({
        ...uniquePhoto(key + part),
        name: `${part}.png`,
      }));
      await input.setInputFiles(files);
      await expect(photos.getByText("3 photos selected.", { exact: true })).toBeVisible();
      let releaseFirst: () => void = () => {};
      let releaseLast: () => void = () => {};
      const firstGate = new Promise<void>((resolve) => {
        releaseFirst = resolve;
      });
      const lastGate = new Promise<void>((resolve) => {
        releaseLast = resolve;
      });
      let uploads = 0;
      await page.route("**/reference/**", async (route) => {
        if (route.request().method() === "PUT") {
          uploads += 1;
          if (uploads === 1) await firstGate;
          if (uploads === 3) await lastGate;
          await route.continue();
        } else await route.fallback();
      });
      const started = await page.evaluate(() => performance.timeOrigin);
      await photos.getByRole("button", { name: "Save photo", exact: true }).click();
      try {
        await expect(
          photos.getByRole("button", { name: "Saving photos…", exact: true }),
        ).toBeDisabled();
        await expect(input).toBeDisabled();
        await expect(photos.getByText("Saving photo 1 of 3…", { exact: true })).toBeVisible();
        await input.evaluate((element: HTMLInputElement) => element.form?.requestSubmit());
      } finally {
        releaseFirst();
      }
      try {
        await expect(photos.getByText("Saving photo 3 of 3…", { exact: true })).toBeVisible();
        await expect(photos.getByRole("button", { name: /^View 2 product photos/ })).toBeVisible();
        await expect(name).toHaveValue(`${key} revised`);
      } finally {
        releaseLast();
      }
      await expect(photos.getByText("3 photos saved.", { exact: true })).toBeVisible();
      const galleryTrigger = photos.getByRole("button", { name: /^View 3 product photos/ });
      await expect(galleryTrigger).toContainText("3 photos");
      expect(uploads).toBe(3);
      await expect(input).toHaveValue("");
      expect(await input.evaluate((element: HTMLInputElement) => element.files?.length)).toBe(0);
      await expect(photos.getByText(/photos? selected\./)).toHaveCount(0);
      expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(3);
      await photos.getByRole("button", { name: "Prepare photos for search", exact: true }).click();
      await expect(
        photos.getByText("Product photos are ready for search.", { exact: true }),
      ).toBeVisible();
      expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).indexStatus).toBe(
        "INDEXED",
      );
      await galleryTrigger.click();
      const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
      await expect(gallery.getByRole("button", { name: /^Enlarge photo/ })).toHaveCount(3);
      await gallery.getByRole("button", { name: "Close", exact: true }).click();
      await expect(gallery).toHaveCount(0);
      await expect(name).toHaveValue(`${key} revised`);
      expect((await db.product.findUniqueOrThrow({ where: { id: product.id } })).name).toBe(key);
      expect(await page.evaluate(() => performance.timeOrigin)).toBe(started);
      if (surface === "panel")
        await expect(
          editor.getByRole("button", { name: "Open product page", exact: true }),
        ).toBeVisible();
      await editor.getByRole("button", { name: "Save changes", exact: true }).click();
      await expect(editor.getByRole("button", { name: "Save changes", exact: true })).toHaveCount(
        0,
      );
      await expect
        .poll(async () => (await db.product.findUniqueOrThrow({ where: { id: product.id } })).name)
        .toBe(`${key} revised`);
    });
  }

  test(`${surface} retries only the photos that failed to upload`, async ({ page, key, db }) => {
    const product = await db.product.create({ data: { sku: key, name: key, brand: "Test" } });
    const { photos, name } = await openPhotoEditor(page, surface, product.id, key);
    const input = photos.getByLabel("Photo", { exact: true });
    const files = ["front", "retry", "back"].map((part) => ({
      ...uniquePhoto(key + part),
      name: `${part}.png`,
    }));
    let fail = true;
    let uploads = 0;
    await page.route("**/reference/**", async (route) => {
      if (route.request().method() !== "PUT") {
        await route.fallback();
        return;
      }
      uploads += 1;
      if (fail && route.request().postDataBuffer()?.equals(files[1].buffer)) {
        fail = false;
        await route.abort("failed");
      } else await route.continue();
    });
    await input.setInputFiles(files);
    await photos.getByRole("button", { name: "Save photo", exact: true }).click();
    await expect(photos.getByText("2 photos saved.", { exact: true })).toBeVisible();
    await expect(photos.getByRole("alert")).toContainText(
      "retry.png: We could not save that photo.",
    );
    expect(
      await input.evaluate((element: HTMLInputElement) =>
        Array.from(element.files ?? [], (file) => file.name),
      ),
    ).toEqual(["retry.png"]);
    await expect(photos.getByText("1 photo selected.", { exact: true })).toBeVisible();
    await expect(photos.getByRole("button", { name: /^View 2 product photos/ })).toBeVisible();
    await expect(name).toHaveValue(`${key} revised`);
    await photos.getByRole("button", { name: "Save photo", exact: true }).click();
    await expect(photos.getByText("Photo saved.", { exact: true })).toBeVisible();
    await expect(photos.getByRole("alert")).toHaveCount(0);
    await expect(photos.getByRole("button", { name: /^View 3 product photos/ })).toBeVisible();
    await expect(input).toHaveValue("");
    expect(uploads).toBe(4);
    expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(3);
    await expect(name).toHaveValue(`${key} revised`);
  });

  test(`${surface} validates every selected file while saving valid photos`, async ({
    page,
    key,
    db,
  }) => {
    const product = await db.product.create({ data: { sku: key, name: key, brand: "Test" } });
    const { photos, name } = await openPhotoEditor(page, surface, product.id, key);
    const input = photos.getByLabel("Photo", { exact: true });
    await input.setInputFiles([
      { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("notes") },
      { name: "large.png", mimeType: "image/png", buffer: Buffer.alloc(11 * 1024 * 1024) },
      { name: "empty.png", mimeType: "image/png", buffer: Buffer.alloc(0) },
      { ...uniquePhoto(key), name: "valid.png" },
    ]);
    await expect(photos.getByText("4 photos selected.", { exact: true })).toBeVisible();
    const errors = photos.getByRole("alert");
    await expect(errors).toContainText("notes.txt is not a JPG, PNG or WEBP file.");
    await expect(errors).toContainText("large.png is 11.0 MB");
    await expect(errors).toContainText("empty.png is empty.");
    await photos.getByRole("button", { name: "Save photo", exact: true }).click();
    await expect(photos.getByText("Photo saved.", { exact: true })).toBeVisible();
    await expect(photos.getByRole("button", { name: /^View 1 product photo/ })).toBeVisible();
    expect(
      await input.evaluate((element: HTMLInputElement) =>
        Array.from(element.files ?? [], (file) => file.name),
      ),
    ).toEqual(["notes.txt", "large.png", "empty.png"]);
    expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(1);
    await expect(errors).toContainText("large.png");
    await expect(name).toHaveValue(`${key} revised`);
    await input.setInputFiles({ ...uniquePhoto(key + "replacement"), name: "replacement.png" });
    await expect(errors).toHaveCount(0);
    await photos.getByRole("button", { name: "Save photo", exact: true }).click();
    await expect(photos.getByRole("button", { name: /^View 2 product photos/ })).toBeVisible();
    await expect(input).toHaveValue("");
  });
}
