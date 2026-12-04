import assert from "node:assert/strict";
import { test } from "node:test";
import { authRateLimitKey } from "./rate-limit.js";

const peerIp = "192.0.2.10";

test("uses a validated client IP on the private Vercel binding", () => {
  const key = (clientIp: string) =>
    authRateLimitKey({ ip: peerIp, headers: { "x-lensistry-client-ip": clientIp } }, true);

  assert.equal(key("198.51.100.12"), "198.51.100.12");
  assert.notEqual(key("198.51.100.12"), key("198.51.100.13"));
  assert.equal(key("2001:db8:1234:5601::1"), key("2001:db8:1234:56fe::2"));
});

test("falls back to the direct address outside Vercel or without a single valid client IP", () => {
  const headers = {
    forwarded: "for=198.51.100.12",
    "x-forwarded-for": "198.51.100.12",
  };

  assert.equal(
    authRateLimitKey(
      { ip: peerIp, headers: { ...headers, "x-lensistry-client-ip": "198.51.100.12" } },
      false,
    ),
    peerIp,
  );
  for (const clientIp of [undefined, "invalid", ["198.51.100.12", "198.51.100.13"]]) {
    assert.equal(
      authRateLimitKey(
        { ip: peerIp, headers: { ...headers, "x-lensistry-client-ip": clientIp } },
        true,
      ),
      peerIp,
    );
  }
});
