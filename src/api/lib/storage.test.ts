import assert from "node:assert/strict";
import { test } from "node:test";

test("a search upload signs the size, type and write-once condition without an empty-body checksum", async (t) => {
  for (const [key, value] of Object.entries({
    DATABASE_URL: "postgresql://test:test@127.0.0.1/test",
    JWT_SECRET: "local-storage-test-secret-longer-than-32-characters",
    S3_ENDPOINT: "http://127.0.0.1:9000",
    S3_REGION: "us-east-1",
    S3_BUCKET: "test",
    S3_ACCESS_KEY_ID: "test",
    S3_SECRET_ACCESS_KEY: "test",
  })) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const { uploadUrl } = await import("./storage.js");
  const query = new URL(await uploadUrl("search/test/fixture", "image/png", 64)).searchParams;
  assert.equal(query.get("X-Amz-SignedHeaders"), "content-length;content-type;host;if-none-match");
  assert.equal(query.get("X-Amz-Expires"), "300");
  assert.ok([...query.keys()].every((key) => !key.toLowerCase().includes("checksum")));
});
