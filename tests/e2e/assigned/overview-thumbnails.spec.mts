import { test, expect, png } from "../../support/qa.mjs";

test("Overview shows product thumbnails and falls back for unavailable images", async ({
  page,
  db,
  key,
}) => {
  const photoKey = `qa/${key}/catalog.png`;
  const product = await db.product.create({
    data: { sku: key, name: `${key} Catalog photo`, catalogImageKey: photoKey },
  });
  const reference = await db.product.create({
    data: {
      sku: `${key}-REF`,
      name: `${key} Reference photo`,
      images: { create: { objectKey: `qa/${key}/reference.png`, contentType: png.mimeType } },
    },
  });
  const unavailable = await db.product.create({
    data: {
      sku: `${key}-MISSING`,
      name: `${key} Missing photo`,
      catalogImageKey: `qa/${key}/missing.png`,
    },
  });
  await page.route(`**/qa/${key}/**`, (route) =>
    new URL(route.request().url()).pathname.endsWith("/missing.png")
      ? route.fulfill({ status: 404 })
      : route.fulfill({ body: png.buffer, contentType: png.mimeType }),
  );

  await page.goto("/dashboard");
  for (const [name, image] of [
    [product.name, /\/catalog\.png\?/],
    [reference.name, /\/reference\.png\?/],
  ] as const) {
    const row = page.getByRole("row").filter({ hasText: name });
    const thumbnail = row.locator("img");
    await expect(thumbnail).toHaveAttribute("src", image);
    await expect
      .poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBeGreaterThan(0);
  }
  const missingRow = page.getByRole("row").filter({ hasText: unavailable.name });
  await expect(missingRow.locator("svg")).toBeVisible();
  await expect(missingRow.locator("img")).toHaveCount(0);
});
