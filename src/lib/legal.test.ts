import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { TERMS_VERSION, consentOf, isDeletionAdmin } from "./legal.ts";

describe("terms consent", () => {
  it("stores the current terms version only when the box is checked", () => {
    assert.equal(TERMS_VERSION, "2026-11");
    assert.deepEqual(consentOf(true), { version: "2026-11" });
  });

  it("rejects a missing or unchecked box", () => {
    assert.throws(() => consentOf(false), /الشروط/);
    assert.throws(() => consentOf(undefined), /الشروط/);
    assert.throws(() => consentOf("true"), /الشروط/);
  });
});

describe("deletion admin allowlist", () => {
  it("matches a signed-in email and nobody else", () => {
    const raw = " Owner@Example.com , other@example.com ";
    assert.equal(isDeletionAdmin("owner@example.com", raw), true);
    assert.equal(isDeletionAdmin("  OTHER@example.com ", raw), true);
    assert.equal(isDeletionAdmin("stranger@example.com", raw), false);
    assert.equal(isDeletionAdmin(null, raw), false);
    assert.equal(isDeletionAdmin("owner@example.com", ""), false);
    assert.equal(isDeletionAdmin("owner@example.com", undefined), false);
  });
});
