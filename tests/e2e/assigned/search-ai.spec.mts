import { test, expect, uniquePhoto, unavailablePhoto } from "../../support/qa.mjs";
import { deleteUploadedFixture } from "../../../src/api/test-support/qa-storage.js";
import { test as visitorTest, type Request } from "@playwright/test";
for (const role of ["ADMIN", "STAFF"] as const) {
  test.describe(role, () => {
    test.use({ role });
    test("mocked shelf match and correction permissions", async ({ page, account, key, db }) => {
      const photo = uniquePhoto(key);
      const embedded = await page.request.post("http://127.0.0.1:18080/embed", {
        data: { imageBase64: photo.buffer.toString("base64") },
      });
      expect(embedded.ok()).toBe(true);
      const { embedding: vector } = await embedded.json();
      const product = await db.product.create({
        data: {
          name: key,
          sku: key,
          indexStatus: "INDEXED",
          images: {
            create: {
              objectKey: "qa/" + key,
              contentType: "image/png",
              embedding: vector,
              embeddingModel: "openclip-ViT-B-32-openai",
            },
          },
        },
      });
      await page.goto("/repository");
      await page.locator("#upload-photo").setInputFiles(photo);
      const put = page.waitForResponse(
        (r) => r.request().method() === "PUT" && r.url().includes("/shelf/"),
      );
      await page.getByRole("button", { name: "Save photo" }).click();
      const id = new URL((await put).url()).pathname.split("/").pop()!;
      await expect(page.getByText("Photo saved.", { exact: true })).toBeVisible();
      await page.goto("/detection");
      await page.getByRole("button", { name: "Change photo", exact: true }).click();
      const shelfPicker = page.getByRole("dialog", { name: "Choose a shelf photo", exact: true });
      await expect(shelfPicker).toBeVisible();
      await shelfPicker.locator(`[data-image-id="${id}"]`).click();
      await expect(shelfPicker).toHaveCount(0);
      await page.getByRole("button", { name: "Find products", exact: true }).click();
      await expect(page.getByText("1 item found", { exact: true })).toBeVisible();
      await expect(
        page.getByRole("img", { name: "Detected item 1", exact: true }),
      ).toHaveJSProperty("naturalWidth", 8);
      const user = await db.user.findUniqueOrThrow({ where: { email: account.email } });
      const history = await db.searchHistory.findFirstOrThrow({
        where: { userId: user.id, imageId: id },
        include: { matches: true },
      });
      expect(history.matches.map((m) => m.productId)).toEqual([product.id]);
      const save = page.getByRole("button", { name: "Save product choice" });
      if (role === "STAFF") {
        const denied = await page.request.patch(
          `http://localhost:4000/repository/searches/${history.id}/matches/${history.matches[0].id}`,
          {
            headers: account.headers,
            data: { productId: null },
          },
        );
        expect.soft(denied.status()).toBe(403);
        expect
          .soft(await db.detectionMatch.findUniqueOrThrow({ where: { id: history.matches[0].id } }))
          .toMatchObject({ productId: product.id, manuallySet: false });
        await expect(save).toBeHidden();
        return;
      }
      await page.getByLabel("Product", { exact: true }).click();
      await page.getByRole("combobox", { name: "Search options" }).fill("unknown");
      await page.getByRole("option", { name: "Unknown product", exact: true }).click();
      await save.click();
      await expect(page.getByText("Product choice saved.")).toBeVisible();
      expect(
        await db.detectionMatch.findUnique({ where: { id: history.matches[0].id } }),
      ).toMatchObject({ productId: null, manuallySet: true });
    });
  });
}
test("unavailable inference gives an actionable message", async ({ page }) => {
  await page.goto("/search?mode=image");
  await expect(page.getByLabel("Product photo", { exact: true })).toBeEnabled();
  await page.getByLabel("Product photo", { exact: true }).setInputFiles(unavailablePhoto);
  await page.getByRole("button", { name: "Find matching products" }).click();
  await expect(
    page.getByText("Photo search is unavailable right now. Please try again later."),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Image search results" })).toHaveCount(0);
  await expect(page.getByRole("img", { name: "Selected product photo" })).toBeVisible();
});

visitorTest("visitors must sign in to search by product photo", async ({ page, request }) => {
  await page.goto("/search?mode=image");
  await expect(page.getByText("Sign in to search with a product photo.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Find matching products" })).toHaveCount(0);
  expect((await request.post("http://localhost:4000/products/image-search")).status()).toBe(401);
});

for (const role of ["PUBLIC", "STAFF", "ADMIN"] as const) {
  test.describe(role, () => {
    test.use({ role });
    test("image search displays the product matching the mock embedding", async ({
      page,
      key,
      db,
    }) => {
      const photo = uniquePhoto(key);
      const embedded = await page.request.post("http://127.0.0.1:18080/embed", {
        data: { imageBase64: photo.buffer.toString("base64") },
      });
      expect(embedded.ok()).toBe(true);
      const { embedding: vector } = await embedded.json();
      const product = await db.product.create({
        data: {
          name: key,
          sku: key,
          indexStatus: "INDEXED",
          images: {
            create: {
              objectKey: "qa/" + key,
              contentType: "image/png",
              embedding: vector,
              embeddingModel: "openclip-ViT-B-32-openai",
            },
          },
        },
      });
      await page.goto("/search?mode=image");
      await page.route("**/qa/" + key + "?*", (route) =>
        route.fulfill({ contentType: "image/png", body: photo.buffer }),
      );
      await expect(page.getByLabel("Product photo", { exact: true })).toBeEnabled();
      await page.getByLabel("Product photo", { exact: true }).setInputFiles(photo);
      const preview = page.getByRole("img", { name: "Selected product photo" });
      await expect(preview).toHaveJSProperty("naturalWidth", 8);
      const previewUrl = await preview.getAttribute("src");
      await page.getByRole("button", { name: "Find matching products" }).click();
      const match = page
        .getByRole("region", { name: "Image search results" })
        .getByRole("link", { name: new RegExp(key) });
      await expect(match).toHaveAttribute("href", "/search/" + product.id + "?from=image-search");
      await expect(preview).toHaveAttribute("src", previewUrl!);
      await expect(match.getByRole("img", { name: key })).toHaveJSProperty("naturalWidth", 8);
      const similarityFilter = page.getByLabel("Minimum similarity (0–100%)", { exact: true });
      await expect(similarityFilter).toHaveValue("80");
      await similarityFilter.fill("90");
      await expect(page.getByText("Showing 1 of 1 detection")).toBeVisible();
      await expect(match).toBeVisible();
      await similarityFilter.fill("101");
      await expect(page.getByText("Enter a percentage between 0 and 100.")).toBeVisible();
      await page.getByRole("button", { name: "Clear minimum similarity", exact: true }).click();
      await expect(similarityFilter).toHaveValue("");
      await expect(match).toBeVisible();
      const tabRequests: string[] = [];
      const recordTabRequest = (request: Request) => {
        if (request.headers()["next-action"] || new URL(request.url()).pathname === "/search") {
          tabRequests.push(request.url());
        }
      };
      page.on("request", recordTabRequest);
      await page.getByRole("tab", { name: "Search by name", exact: true }).click();
      await expect(page.getByRole("region", { name: "Image search results" })).toHaveCount(0);
      await page.getByLabel("Find products", { exact: true }).fill(key + " draft");
      await page.getByRole("tab", { name: "Search by image", exact: true }).click();
      await expect(match).toBeVisible();
      await expect(preview).toHaveAttribute("src", previewUrl!);
      page.off("request", recordTabRequest);
      expect(tabRequests).toEqual([]);
      const enlargeUpload = page.getByRole("button", {
        name: "Enlarge uploaded image",
        exact: true,
      });
      await enlargeUpload.focus();
      await page.keyboard.press("Enter");
      const uploadPopup = page.getByRole("dialog", { name: "Uploaded image", exact: true });
      await expect(uploadPopup.getByRole("img")).toHaveJSProperty("naturalWidth", 8);
      await expect(uploadPopup.getByRole("img")).toHaveAttribute("src", previewUrl!);
      await expect(uploadPopup.getByRole("img")).toHaveCSS("object-fit", "contain");
      await uploadPopup.getByRole("button", { name: "Close", exact: true }).click();
      await expect(uploadPopup).toHaveCount(0);
      await expect(enlargeUpload).toBeFocused();
      await expect(match).toBeVisible();
      await expect(preview).toHaveAttribute("src", previewUrl!);
      await expect(page).toHaveURL(/\/search\?mode=image$/);
      await match.click();
      await expect(page.getByRole("heading", { name: key, exact: true })).toBeVisible();
      await page.getByRole("button", { name: "View 1 product photo for " + key }).click();
      const gallery = page.getByRole("dialog", { name: "Product photos", exact: true });
      await gallery.getByRole("button", { name: "Enlarge photo 1 of " + key }).click();
      await page
        .getByRole("dialog", { name: key, exact: true })
        .getByRole("button", { name: "Close", exact: true })
        .click();
      await gallery.getByRole("button", { name: "Close", exact: true }).click();
      await page.getByRole("link", { name: "Back to search results", exact: true }).click();
      await expect(page).toHaveURL(/\/search\?mode=image$/);
      await expect(page.getByRole("tab", { name: "Search by image", exact: true })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(match).toBeVisible();
      await expect(preview).toHaveJSProperty("naturalWidth", 8);
      // The preview must load again after the search page's effects resume.
      await enlargeUpload.click();
      await expect(uploadPopup.getByRole("img")).toHaveJSProperty("naturalWidth", 8);
      await page.keyboard.press("Escape");
      await expect(uploadPopup).toHaveCount(0);
      expect(
        await page
          .getByLabel("Product photo", { exact: true })
          .evaluate((input: HTMLInputElement) => input.files?.[0]?.name),
      ).toBe(photo.name);

      // A separate, missing object avoids reusing the browser's decoded thumbnail.
      await db.referenceImage.update({
        where: { objectKey: "qa/" + key },
        data: { objectKey: "qa/missing-" + key },
      });
      await page.getByRole("button", { name: "Find matching products" }).click();
      await expect(match.getByText("Photo unavailable")).toBeAttached();
      await page.getByRole("button", { name: "Remove uploaded image", exact: true }).click();
      await expect(preview).toHaveCount(0);
      await expect(match).toHaveCount(0);
      await expect(uploadPopup).toHaveCount(0);
      const input = page.getByLabel("Product photo", { exact: true });
      await expect(input).toHaveValue("");
      await expect(input).toBeFocused();
      await page.getByRole("tab", { name: "Search by name", exact: true }).click();
      await expect(page.getByLabel("Find products", { exact: true })).toHaveValue(key + " draft");
      await page.getByRole("tab", { name: "Search by image", exact: true }).click();
      await expect(preview).toHaveCount(0);
      await expect(match).toHaveCount(0);
      await input.setInputFiles(photo);
      await expect(preview).toHaveJSProperty("naturalWidth", 8);
      await expect(match).toHaveCount(0);
      await page.getByRole("button", { name: "Find matching products" }).click();
      await expect(match).toBeVisible();
      await page
        .getByRole("link", { name: role === "PUBLIC" ? "Profile" : "Open workspace", exact: true })
        .click();
      await expect(page).toHaveURL(
        new RegExp(
          (role === "PUBLIC" ? "/account" : role === "STAFF" ? "/products" : "/overview") + "$",
        ),
      );
      await page.goBack();
      await expect(page).toHaveURL(/\/search\?mode=image$/);
      await expect(input).toHaveValue("");
      await expect(preview).toHaveCount(0);
      await expect(page.getByRole("region", { name: "Image search results" })).toHaveCount(0);
      await page.getByRole("tab", { name: "Search by name", exact: true }).click();
      await expect(page.getByLabel("Find products", { exact: true })).toHaveValue("");
      await page.goto((role === "PUBLIC" ? "/search/" : "/products/") + product.id);
      await expect(
        page.getByRole("link", { name: "Back to products", exact: true }),
      ).toHaveAttribute("href", role === "PUBLIC" ? "/search" : "/products");
      await expect(
        page.getByRole("link", { name: "Back to search results", exact: true }),
      ).toHaveCount(0);
    });
  });
}

test("workspace Photo search runs quick lookup, shelf shortcut, and inline shelf upload without leaving /repository", async ({
  page,
  account,
  key,
  db,
}) => {
  const photo = uniquePhoto(key);
  const embedded = await page.request.post("http://127.0.0.1:18080/embed", {
    data: { imageBase64: photo.buffer.toString("base64") },
  });
  expect(embedded.ok()).toBe(true);
  const { embedding: vector } = await embedded.json();
  const product = await db.product.create({
    data: {
      name: key,
      sku: key,
      indexStatus: "INDEXED",
      images: {
        create: {
          objectKey: "qa/" + key,
          contentType: "image/png",
          embedding: vector,
          embeddingModel: "openclip-ViT-B-32-openai",
        },
      },
    },
  });

  const user = await db.user.findUniqueOrThrow({ where: { email: account.email } });
  const createdProductSearchIds: string[] = [];
  const createdObjectKeys: string[] = [];

  try {
    await page.goto("/repository?tab=search");
    await page.getByRole("tab", { name: "Quick photo lookup", exact: true }).click();
    await expect(page).toHaveURL(/\/repository\?tab=search&mode=lookup$/);

    await page.route("**/qa/" + key + "?*", (route) =>
      route.fulfill({ contentType: "image/png", body: photo.buffer }),
    );
    await page.getByLabel("Photo to look up", { exact: true }).setInputFiles(photo);
    await page.getByRole("button", { name: "Find matching products" }).click();
    const match = page
      .getByRole("region", { name: "Image search results" })
      .getByRole("link", { name: new RegExp(key) });
    await expect(match).toHaveAttribute("href", "/products/" + product.id + "?from=photo-search");
    await match.click();
    await expect(page).toHaveURL(new RegExp(`/products/${product.id}\\?from=photo-search$`));
    await page.getByRole("link", { name: "Back to Photo search", exact: true }).click();
    await expect(page).toHaveURL(/\/repository\?tab=search&mode=lookup$/);

    const productHistoryRows = await db.searchHistory.findMany({
      where: {
        userId: user.id,
        query: { startsWith: "product:" },
        matches: { some: { productId: product.id } },
      },
      select: { id: true, query: true },
    });
    expect(productHistoryRows).toHaveLength(1);
    for (const row of productHistoryRows) {
      createdProductSearchIds.push(row.id);
      if (row.query?.startsWith("product:")) {
        const objectKey = row.query.slice("product:".length);
        if (objectKey) createdObjectKeys.push(objectKey);
      }
    }

    await page.getByRole("tab", { name: "Recent searches", exact: true }).click();
    await expect(page).toHaveURL(/\/repository\?tab=search&mode=history$/);
    const typeFilter = page.getByRole("radiogroup", { name: "Filter by search type", exact: true });
    await typeFilter.getByRole("radio", { name: "Product searches", exact: true }).click();
    await expect(page).toHaveURL(/\/repository\?tab=search&mode=history&kind=product$/);
    await expect(page.getByRole("heading", { name: /^Product search from / })).toBeVisible();
    await expect(
      page
        .getByLabel("Saved search results", { exact: true })
        .getByRole("link", { name: key, exact: true }),
    ).toBeVisible();

    await typeFilter.getByRole("radio", { name: "Shelf searches", exact: true }).click();
    await expect(page).toHaveURL(/\/repository\?tab=search&mode=history&kind=shelf$/);
    await expect(page.getByRole("heading", { name: /^Product search from / })).toHaveCount(0);

    await page.getByRole("tab", { name: "Saved shelf scan", exact: true }).click();
    await page.getByRole("button", { name: "Upload new shelf photo", exact: true }).click();
    const uploadForm = page
      .locator("form")
      .filter({ has: page.locator("#search-upload-shelf-photo") });
    await uploadForm.getByLabel("Photo", { exact: true }).setInputFiles(photo);
    const put = page.waitForResponse(
      (r) => r.request().method() === "PUT" && r.url().includes("/shelf/"),
    );
    await uploadForm.getByRole("button", { name: "Save photo" }).click();
    const uploadedId = new URL((await put).url()).pathname.split("/").pop()!;
    await expect(page.locator('input[name="imageId"]')).toHaveValue(uploadedId);

    await page.goto("/repository?tab=shelf");
    await page.locator(`[href="/repository?tab=search&mode=shelf&photo=${uploadedId}"]`).click();
    await expect(page).toHaveURL(
      new RegExp(`/repository\\?tab=search&mode=shelf&photo=${uploadedId}$`),
    );
    await expect(page.locator('input[name="imageId"]')).toHaveValue(uploadedId);
  } finally {
    if (createdProductSearchIds.length > 0) {
      await db.searchHistory.deleteMany({ where: { id: { in: createdProductSearchIds } } });
    }
    for (const objectKey of createdObjectKeys) {
      await deleteUploadedFixture(objectKey).catch(() => {});
    }
  }
});
