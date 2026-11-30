import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { safeNext } from "./return-path.ts";

describe("safeNext", () => {
  it("keeps an in-app path and query", () => {
    assert.equal(safeNext("/shop/4"), "/shop/4");
    assert.equal(safeNext("/order/new?shop=4&product=2"), "/order/new?shop=4&product=2");
    assert.equal(safeNext("/orders"), "/orders");
  });

  it("rejects off-site and login loops", () => {
    assert.equal(safeNext("https://evil.example/shop"), "/");
    assert.equal(safeNext("//evil.example"), "/");
    assert.equal(safeNext("/%2F%2Fevil.example"), "/");
    assert.equal(safeNext("/login?next=/orders"), "/");
    assert.equal(safeNext(null), "/");
  });
});
