import assert from "node:assert/strict";
import { test } from "node:test";
import { createServer } from "node:http";
import axios from "axios";
import { jwtVerify } from "jose";
import {
  embeddingResult,
  EMBEDDING_MODEL,
  createAiClient,
  ServerInferenceUnavailableError,
} from "./ai.js";

test("only the supported embedding dimensions and model can be used for matching", () => {
  const valid = { model: EMBEDDING_MODEL, embedding: [1, ...Array<number>(511).fill(0)] };
  assert.equal(embeddingResult.safeParse(valid).success, true);
  assert.equal(embeddingResult.safeParse({ ...valid, model: "other" }).success, false);
  assert.equal(embeddingResult.safeParse({ ...valid, embedding: [1, 0] }).success, false);
  assert.equal(
    embeddingResult.safeParse({ ...valid, embedding: Array(512).fill(0) }).success,
    false,
  );
  assert.equal(
    embeddingResult.safeParse({ ...valid, embedding: [NaN, ...valid.embedding.slice(1)] }).success,
    false,
  );
});

test("disabled server inference fails before any network request", (t) => {
  const original = axios.defaults.adapter;
  let requests = 0;
  axios.defaults.adapter = async () => {
    requests++;
    throw new Error("Unexpected network request");
  };
  t.after(() => {
    axios.defaults.adapter = original;
  });
  assert.throws(() => createAiClient(undefined), ServerInferenceUnavailableError);
  assert.equal(requests, 0);
});

test("Axios preserves inference payloads and handles unavailable or malformed responses", async (t) => {
  const image = Buffer.from("local prototype image");
  let malformed = false;
  const server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    assert.equal(req.method, "POST");
    assert.match(req.headers["content-type"] ?? "", /application\/json/);
    assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()), {
      imageBase64: image.toString("base64"),
    });
    res.setHeader("content-type", "application/json");
    res.statusCode = req.url === "/embed" ? 503 : 200;
    res.end(malformed ? "invalid JSON" : JSON.stringify({ detections: [] }));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const infer = createAiClient(`http://127.0.0.1:${address.port}`);
  assert.deepEqual(await infer("/detect", image), { detections: [] });
  await assert.rejects(infer("/embed", image), {
    message: "AI inference unavailable",
    status: 502,
  });
  malformed = true;
  await assert.rejects(infer("/detect", image), {
    message: "AI inference unavailable",
    status: 502,
  });
});

test("hosted inference sends an object reference scoped by a short-lived token", async (t) => {
  const secret = "separate-test-key-with-at-least-32-characters";
  const reference = {
    objectKey:
      "reference/7dcf8376-db64-4b41-97f5-dbe4a2d87259/1e95ba65-7594-40a1-a939-e866893de0c1",
    contentType: "image/png",
  };
  let fail = false;
  const server = createServer(async (req, res) => {
    try {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(Buffer.from(chunk));
      assert.deepEqual(JSON.parse(Buffer.concat(chunks).toString()), reference);
      assert.equal(req.url, "/embed");
      assert.equal(req.headers["x-vercel-protection-bypass"], "test-inference-bypass");
      const { payload } = await jwtVerify(
        req.headers.authorization?.slice("Bearer ".length) ?? "",
        new TextEncoder().encode(secret),
        { issuer: "lensistry-api", audience: "lensistry-onnx", algorithms: ["HS256"] },
      );
      assert.equal(payload.sub, reference.objectKey);
      assert.equal(payload.route, "/embed");
      assert.equal(payload.contentType, reference.contentType);
      assert.equal(payload.exp! - payload.iat!, 60);
      res.statusCode = fail ? 429 : 200;
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ ok: true }));
    } catch (error) {
      res.statusCode = 500;
      res.end(JSON.stringify({ error: String(error) }));
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const infer = createAiClient(`http://127.0.0.1:${address.port}`, secret, "test-inference-bypass");
  assert.deepEqual(await infer("/embed", reference), { ok: true });
  await assert.rejects(infer("/embed", Buffer.from("photo")), /does not accept/);
  fail = true;
  await assert.rejects(infer("/embed", reference), { status: 429 });
  assert.throws(() => createAiClient("http://inference.example", secret), /requires an HTTPS/);
});
