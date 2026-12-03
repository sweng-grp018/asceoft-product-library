import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import type { Request, Response } from "express";
import type { Prisma } from "../../generated/prisma/client.js";

// These tests replace database writes and never connect to a database.
process.env.DATABASE_URL ??= "postgresql://unused:unused@127.0.0.1:1/unused";
process.env.JWT_SECRET ??= "product-create-test-secret-at-least-32-characters";
process.env.S3_ENDPOINT ??= "http://127.0.0.1:1";
process.env.S3_BUCKET ??= "unused";
process.env.S3_ACCESS_KEY_ID ??= "unused";
process.env.S3_SECRET_ACCESS_KEY ??= "unused";
const { db } = await import("../../lib/db.js");
const { Prisma: PrismaRuntime } = await import("../../generated/prisma/client.js");
const { catalogRoutes } = await import("./routes.js");
const { signProductCode } = await import("./product-code.js");
const route = catalogRoutes.stack.find(
  (layer) =>
    layer.route?.path === "/" && layer.route.stack.some((entry) => entry.method === "post"),
)!.route!;
const handler = route.stack.at(-1)!.handle;

async function create(body: unknown, userId = "test-user") {
  let status = 200;
  let result: { product?: { sku: string }; error?: string } = {};
  const res = {
    status(value: number) {
      status = value;
      return this;
    },
    json(value: typeof result) {
      result = value;
      return this;
    },
  };
  const req = { body, viewer: { id: userId } } as unknown as Request;
  await handler(req, res as Response, () => {});
  return { status, ...result };
}

function mockCreate(t: TestContext, implementation: (...args: never[]) => unknown) {
  const original = db.product.create;
  db.product.create = implementation as typeof original;
  t.after(() => {
    db.product.create = original;
  });
}

function duplicate(field = "sku") {
  return new PrismaRuntime.PrismaClientKnownRequestError("Duplicate", {
    code: "P2002",
    clientVersion: "7.10.1",
    meta: { target: [field] },
  });
}

test("assigns a five-digit code when no preview is supplied", async (t) => {
  mockCreate(t, async ({ data }: { data: Prisma.ProductCreateInput }) => data);
  const result = await create({ name: "Rice" });
  assert.equal(result.status, 201);
  assert.match(result.product!.sku, /^PH-GR-\d{5}$/);
});

test("pads generated codes with leading zeroes", async (t) => {
  t.mock.method(crypto, "randomInt", () => 7);
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  mockCreate(t, async ({ data }: { data: Prisma.ProductCreateInput }) => data);
  assert.equal((await create({ name: "Rice" })).product!.sku, "PH-GR-00007");
});

test("retries a generated code after a database uniqueness conflict", async (t) => {
  let nextCode = 37940;
  t.mock.method(crypto, "randomInt", () => nextCode++);
  syncBuiltinESMExports();
  t.after(() => {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  });
  let attempts = 0;
  mockCreate(t, async ({ data }: { data: Prisma.ProductCreateInput }) => {
    if (++attempts === 1) {
      assert.equal(data.sku, "PH-GR-37940");
      throw duplicate();
    }
    return data;
  });
  const result = await create({ name: "Rice" });
  assert.equal(result.status, 201);
  assert.equal(result.product!.sku, "PH-GR-37941");
  assert.equal(attempts, 2);
});

test("saves the server-signed previewed code", async (t) => {
  mockCreate(t, async ({ data }: { data: Prisma.ProductCreateInput }) => data);
  const sku = "PH-GR-00007";
  const codeToken = await signProductCode(sku, "test-user");
  const result = await create({ name: "Rice", codeToken });
  assert.equal(result.status, 201);
  assert.equal(result.product!.sku, sku);
});

test("rejects a forged preview or a preview issued to a different user", async (t) => {
  mockCreate(t, async () => assert.fail("Invalid previews must not create a product"));
  const [header, payload, signature] = (await signProductCode("PH-GR-00007", "test-user")).split(
    ".",
  );
  const claim = JSON.parse(Buffer.from(payload, "base64url").toString());
  const forgedPayload = Buffer.from(JSON.stringify({ ...claim, sku: "PH-GR-00008" })).toString(
    "base64url",
  );
  assert.equal(
    (await create({ name: "Rice", codeToken: `${header}.${forgedPayload}.${signature}` })).status,
    409,
  );
  assert.equal(
    (await create({ name: "Rice", codeToken: `${header}.${payload}.${signature}` }, "other-user"))
      .status,
    409,
  );
});

for (const constraint of [{ index: "Product_sku_key" }, { fields: ["sku"] }]) {
  test(`retries product-code conflicts reported by the Prisma PostgreSQL adapter: ${JSON.stringify(constraint)}`, async (t) => {
    let attempts = 0;
    mockCreate(t, async ({ data }: { data: Prisma.ProductCreateInput }) => {
      if (++attempts === 1) {
        throw new PrismaRuntime.PrismaClientKnownRequestError("Duplicate", {
          code: "P2002",
          clientVersion: "7.10.1",
          meta: {
            driverAdapterError: {
              cause: { kind: "UniqueConstraintViolation", constraint },
            },
            table: "Product",
          },
        });
      }
      return data;
    });
    const result = await create({ name: "Rice" });
    assert.equal(result.status, 201);
    assert.match(result.product!.sku, /^PH-GR-\d{5}$/);
    assert.equal(attempts, 2);
  });
}

test("reports a preview collision without silently assigning a different code", async (t) => {
  let attempts = 0;
  mockCreate(t, async () => {
    attempts++;
    throw duplicate();
  });
  const codeToken = await signProductCode("PH-GR-00007", "test-user");
  assert.equal((await create({ name: "Rice", codeToken })).status, 409);
  assert.equal(attempts, 1);
});

for (const error of [new Error("Database unavailable"), duplicate("id")]) {
  test(`propagates other database errors: ${error.message} ${"meta" in error ? "id" : ""}`, async (t) => {
    let attempts = 0;
    mockCreate(t, async () => {
      attempts++;
      throw error;
    });
    await assert.rejects(create({ name: "Rice" }), (value) => value === error);
    assert.equal(attempts, 1);
  });
}

test("stops retrying repeated generated-code collisions", async (t) => {
  let attempts = 0;
  mockCreate(t, async () => {
    attempts++;
    throw duplicate();
  });
  const result = await create({ name: "Rice" });
  assert.equal(result.status, 503);
  assert.ok(result.error);
  assert.ok(attempts > 1 && attempts <= 100);
});

test("rejects invalid creation fields before saving", async (t) => {
  let writes = 0;
  mockCreate(t, async () => {
    writes++;
    throw new Error("Unexpected write");
  });
  for (const body of [
    { name: "" },
    { name: "Rice", sku: "PH-GR-00007" },
    { name: "Rice", sku: 123 },
    { name: "Rice", sku: "x".repeat(101) },
    { name: "Rice", unknown: true },
  ]) {
    assert.equal((await create(body)).status, 400);
  }
  assert.equal(writes, 0);
});
