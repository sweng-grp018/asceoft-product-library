import { test, expect, uniquePhoto } from "../../support/qa.mjs";

async function mockCameraStream(page: import("@playwright/test").Page, mode: "live" | "denied") {
  await page.addInitScript((cameraMode) => {
    const mediaDevices = {
      getUserMedia: async () => {
        if (cameraMode === "denied") {
          throw new DOMException("Permission denied", "NotAllowedError");
        }
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 480;
        const ctx = canvas.getContext("2d");
        const drawFrame = () => {
          if (!ctx) return;
          ctx.fillStyle = "#4542bd";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(160, 120, 320, 240);
        };
        drawFrame();
        const stream = canvas.captureStream(15);
        const timer = window.setInterval(drawFrame, 100);
        for (const track of stream.getTracks()) {
          const stop = track.stop.bind(track);
          track.stop = () => {
            window.clearInterval(timer);
            stop();
          };
        }
        return stream;
      },
    };
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: mediaDevices,
    });
  }, mode);
}

async function captureLiveFrame(dialog: import("@playwright/test").Locator) {
  await expect(dialog.getByLabel("Live camera preview")).toHaveJSProperty("videoWidth", 640);
  await dialog.getByRole("button", { name: "Capture photo", exact: true }).click();
}

test.describe("phone camera capture", () => {
  test.use({ role: "STAFF" });

  test("search by image supports live camera capture and retake on mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mockCameraStream(page, "live");
    await page.goto("/search?mode=image");

    await page.getByRole("button", { name: "Take photo", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Take a product photo", exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Live camera preview")).toBeVisible();

    await captureLiveFrame(dialog);
    await expect(dialog.getByRole("img", { name: "Captured photo preview" })).toBeVisible();

    await dialog.getByRole("button", { name: "Retake", exact: true }).click();
    await expect(dialog.getByLabel("Live camera preview")).toBeVisible();

    await captureLiveFrame(dialog);
    await dialog.getByRole("button", { name: "Use photo", exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByRole("img", { name: "Selected product photo" })).toBeVisible();
    await page.getByRole("button", { name: "Find matching products", exact: true }).click();
    await expect(page.getByRole("region", { name: "Image search results" })).toBeVisible();
  });

  test("shelf photo upload (/repository?tab=shelf) saves captured photo with capturedAt", async ({
    page,
    db,
  }) => {
    await mockCameraStream(page, "live");
    await page.goto("/repository?tab=shelf");

    await page.getByRole("button", { name: "Take photo", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Take a shelf photo", exact: true });
    await expect(dialog).toBeVisible();

    await captureLiveFrame(dialog);
    const put = page.waitForResponse(
      (r) => r.request().method() === "PUT" && r.url().includes("/shelf/"),
    );
    await dialog.getByRole("button", { name: "Save photo", exact: true }).click();
    const imageId = new URL((await put).url()).pathname.split("/").pop()!;

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText("Photo saved.", { exact: true })).toBeVisible();

    const saved = await db.repositoryImage.findUniqueOrThrow({ where: { id: imageId } });
    expect(saved.capturedAt).not.toBeNull();
  });

  test("shelf photo search (/repository?tab=search) captures, saves, and runs analysis", async ({
    page,
    account,
    db,
  }) => {
    await mockCameraStream(page, "live");
    await page.goto("/repository?tab=search");

    await page.getByRole("button", { name: "Take photo", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Take a shelf photo", exact: true });
    await expect(dialog).toBeVisible();

    await captureLiveFrame(dialog);
    const put = page.waitForResponse(
      (r) => r.request().method() === "PUT" && r.url().includes("/shelf/"),
    );
    await dialog.getByRole("button", { name: "Save & find products", exact: true }).click();
    const imageId = new URL((await put).url()).pathname.split("/").pop()!;

    await expect(dialog).toHaveCount(0);
    await expect(page.getByLabel("Shelf photo results")).toBeVisible();

    const saved = await db.repositoryImage.findUniqueOrThrow({ where: { id: imageId } });
    expect(saved.capturedAt).not.toBeNull();

    const user = await db.user.findUniqueOrThrow({ where: { email: account.email } });
    const history = await db.searchHistory.findFirst({
      where: { userId: user.id, imageId },
    });
    expect(history).not.toBeNull();
  });

  test("falls back to native device camera input when camera permission is denied", async ({
    page,
    key,
  }) => {
    await mockCameraStream(page, "denied");
    await page.goto("/search?mode=image");

    await page.getByRole("button", { name: "Take photo", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Take a product photo", exact: true });
    await expect(dialog.getByRole("alert")).toContainText(/blocked/i);
    await expect(
      dialog.getByRole("button", { name: "Open device camera", exact: true }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Close", exact: true }).click();
    await expect(dialog).toHaveCount(0);

    const nativeInput = page.locator('input[type="file"][capture="environment"]');
    await nativeInput.setInputFiles(uniquePhoto(key));
    await expect(page.getByRole("img", { name: "Selected product photo" })).toBeVisible();
  });
});

test.describe("admin product reference camera capture", () => {
  test.use({ role: "ADMIN" });

  test("new product wizard stages and saves a camera-captured reference photo", async ({
    page,
    key,
    db,
  }) => {
    await mockCameraStream(page, "live");
    await page.goto("/products");

    await page.getByRole("button", { name: "Add product", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Add product", exact: true });
    await sheet.getByLabel(/Brand/).fill("Lensistry Brand");
    await sheet.getByLabel(/Product name/).fill(key);
    await sheet.getByRole("button", { name: "Continue", exact: true }).click();

    await sheet.getByRole("button", { name: "Take photo", exact: true }).click();
    const cameraDialog = page.getByRole("dialog", {
      name: "Take a product reference photo",
      exact: true,
    });
    await expect(cameraDialog).toBeVisible();
    await captureLiveFrame(cameraDialog);
    await cameraDialog.getByRole("button", { name: "Add photo", exact: true }).click();
    await expect(cameraDialog).toHaveCount(0);

    await expect(sheet.getByText("1 selected · ready to save", { exact: true })).toBeVisible();
    await sheet.getByRole("button", { name: "Continue", exact: true }).click();
    await sheet.getByRole("button", { name: "Create product", exact: true }).click();

    await expect(page.getByText(`${key} saved.`, { exact: true })).toBeVisible();
    const created = await db.product.findFirstOrThrow({
      where: { name: key },
      include: { images: true },
    });
    expect(created.images).toHaveLength(1);
  });

  test("edit product panel captures and uploads a product reference photo", async ({
    page,
    key,
    db,
  }) => {
    const product = await db.product.create({
      data: { sku: key, name: key, brand: "Test" },
    });
    await mockCameraStream(page, "live");
    await page.goto(`/products?q=${key}`);

    await page.getByRole("button", { name: `Edit ${key}`, exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Edit product", exact: true });
    await sheet.getByRole("button", { name: "Take photo", exact: true }).click();

    const cameraDialog = page.getByRole("dialog", {
      name: "Take a product reference photo",
      exact: true,
    });
    await expect(cameraDialog).toBeVisible();
    await captureLiveFrame(cameraDialog);
    const put = page.waitForResponse(
      (r) => r.request().method() === "PUT" && r.url().includes(`/reference/${product.id}/`),
    );
    await cameraDialog.getByRole("button", { name: "Save photo", exact: true }).click();
    await put;

    await expect(cameraDialog).toHaveCount(0);
    await expect(sheet.getByText("Photo saved.", { exact: true })).toBeVisible();
    expect(await db.referenceImage.count({ where: { productId: product.id } })).toBe(1);
  });

  test("workspace Quick photo lookup (/repository?tab=search&mode=lookup) captures and searches inline", async ({
    page,
  }) => {
    await mockCameraStream(page, "live");
    await page.goto("/repository?tab=search&mode=lookup");

    await page
      .getByRole("tabpanel", { name: "Quick photo lookup" })
      .getByRole("button", { name: "Take photo", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Take a product photo", exact: true });
    await expect(dialog).toBeVisible();

    await captureLiveFrame(dialog);
    await dialog.getByRole("button", { name: "Use photo", exact: true }).click();
    await expect(dialog).toHaveCount(0);

    await expect(page.getByRole("img", { name: "Selected product photo" })).toBeVisible();
    await page.getByRole("button", { name: "Find matching products", exact: true }).click();
    await expect(page.getByRole("region", { name: "Image search results" })).toBeVisible();
    await expect(page).toHaveURL(/\/repository\?tab=search&mode=lookup$/);
  });
});
