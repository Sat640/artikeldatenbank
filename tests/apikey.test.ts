import { test } from "node:test";
import assert from "node:assert/strict";
import { bearerToken, keysMatch } from "../src/lib/apikey";

test("Schlüssel für die Kassen-Schnittstelle", () => {
  assert.equal(bearerToken("Bearer abc123"), "abc123");
  assert.equal(bearerToken("bearer  abc123 "), "abc123");
  assert.equal(bearerToken("Basic abc"), null);
  assert.equal(bearerToken(null), null);
  assert.equal(keysMatch("geheim", "geheim"), true);
  assert.equal(keysMatch("geheim", "geheim2"), false);
  assert.equal(keysMatch(null, "geheim"), false);
  assert.equal(keysMatch("x", undefined), false);
});
