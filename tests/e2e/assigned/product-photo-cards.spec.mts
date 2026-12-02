import { test, expect, png } from "../../support/qa.mjs";

test.use({ role: "STAFF" });

test("Product photos cards show active previews and keep the selected page when returning", async ({
  page,
  key,
  db,
  account,
}) => {
  const now = Date.now() + 60_000;
  const photoKey = (file: string) => `qa/${key}/${file}.png`;
  await db.product.createMany({
    data: Array.from({ length: 12 }, (_, index) => ({
      sku: `${key}-${index}`,
      name: `${key} Product ${index}`,
      createdAt: new Date(now + index),
    })),
  });
  const saved = await db.product.create({
    data: {
      sku: `${key}-SAVED`,
      name: `${key} Saved photos`,
      createdAt: new Date(now - 1),
      images: {
        create: ["archived", "first", "cover", "third", "fourth"].map((file, index) => ({
          objectKey: photoKey(file),
          contentType: "image/png",
          createdAt: new Date(now + index),
          archivedAt: file === "archived" ? new Date(now) : null,
          isPrimary: file === "cover",
        })),
      },
    },
  });
  const catalog = await db.product.create({
    data: {
      sku: `${key}-CATALOG`,
      name: `${key} Catalog`,
      catalogImageKey: photoKey("catalog"),
      createdAt: new Date(now - 2),
    },
  });
  await page.route(`**/qa/${key}/**`, (route) =>
    route.fulfill({ body: png.buffer, contentType: png.mimeType }),
  );

  const badPage = await page.request.get("http://localhost:4000/products/photos?page=0", {
    headers: account.headers,
  });
  expect(badPage.status()).toBe(400);

  await page.goto("/repository?tab=products");
  const panel = page.getByRole("tabpanel", { name: "Product photos" });
  const cards = panel.locator('[data-slot="card"]');
  await expect(cards).toHaveCount(12);
  await expect(cards.first().getByText("No photos yet")).toBeVisible();
  await expect(panel.getByRole("button", { name: "Previous" })).toBeDisabled();

  await panel.getByRole("button", { name: "Next" }).click();
  await expect(page).toHaveURL(/\/repository\?tab=products&page=2$/);
  const card = cards.filter({ hasText: saved.name });
  await expect(card.getByText("4 reference photos")).toBeVisible();
  await expect(card.getByRole("img")).toHaveCount(3);
  const cover = card.getByRole("img", { name: saved.name + " photo 1" });
  await expect(cover).toHaveAttribute("src", /\/cover\.png\?/);
  await expect(cover).toHaveJSProperty("naturalWidth", 8);
  await expect(
    cards
      .filter({ hasText: catalog.name })
      .getByRole("img", { name: catalog.name + " catalog photo" }),
  ).toHaveJSProperty("naturalWidth", 8);

  await card.getByRole("link", { name: "View product and photos" }).click();
  await expect(page).toHaveURL(/\?from=photos&page=2$/);
  await page.reload();
  await page.getByRole("link", { name: "Back to Product photos" }).click();
  await expect(page).toHaveURL(/\/repository\?tab=products&page=2$/);
  await expect(card).toBeVisible();
  await panel.getByRole("button", { name: "Previous" }).click();
  await expect(page).toHaveURL(/\/repository\?tab=products$/);
  await expect(cards).toHaveCount(12);

  await panel.getByLabel("Search product photos by code, name, or brand").fill(`${key}-SAVED`);
  await panel.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/repository\\?tab=products&q=${key}-SAVED$`));
  await expect(cards).toHaveCount(1);
  await expect(card).toBeVisible();

  await panel.getByLabel("Filter by photo search status").selectOption("not-ready");
  await expect(page).toHaveURL(
    new RegExp(`/repository\\?tab=products&q=${key}-SAVED&status=not-ready$`),
  );
  await card.getByRole("link", { name: "View product and photos" }).click();
  await expect(page).toHaveURL(new RegExp(`\\?from=photos&q=${key}-SAVED&status=not-ready$`));
  await page.getByRole("link", { name: "Back to Product photos" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/repository\\?tab=products&q=${key}-SAVED&status=not-ready$`),
  );
  await expect(card).toBeVisible();
});
