import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { createPrivacyPinConfig, isValidPrivacyPin, verifyPrivacyPinConfig } from "../src/privacy-pin.js";

if (!globalThis.crypto) globalThis.crypto = webcrypto;

test("privacy PINs accept only four to six numeric digits", () => {
  assert.equal(isValidPrivacyPin("1234"), true);
  assert.equal(isValidPrivacyPin("12345"), true);
  assert.equal(isValidPrivacyPin("123456"), true);
  for (const value of ["123", "1234567", "12a4", "", " 1234", 123456]) {
    assert.equal(isValidPrivacyPin(value), false);
  }
});

test("privacy PIN verifier uses a salted local derivation and verifies exact input", async () => {
  const config = await createPrivacyPinConfig("731942");
  assert.equal(config.version, 1);
  assert.equal(config.iterations, 600_000);
  assert.notEqual(config.salt, config.verifier);
  assert.equal(await verifyPrivacyPinConfig("731942", config), true);
  assert.equal(await verifyPrivacyPinConfig("731943", config), false);
  assert.equal(await verifyPrivacyPinConfig("731942", { ...config, version: 9 }), false);
});
