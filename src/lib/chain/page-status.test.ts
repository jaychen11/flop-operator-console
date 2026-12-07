import assert from "node:assert/strict";
import test from "node:test";
import { interpretTestnetPage } from "../net/official";

test("treats the published testnet page wording as draft", () => {
  const html = "<h1>The testnet is where the network is earned.</h1> Status Draft Opens Q4 2026 Dates and rules are provisional readiness";
  assert.equal(interpretTestnetPage(html), "draft");
  assert.equal(interpretTestnetPage("The testnet is now open for miners."), "claims-open");
  assert.equal(interpretTestnetPage("hello"), "unclear");
});
