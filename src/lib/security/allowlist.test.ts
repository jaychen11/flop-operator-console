import assert from "node:assert/strict";
import test from "node:test";
import { OFFICIAL_LINKS } from "../official/constants";
import {
  AllowlistError,
  assertInstallDir,
  assertOfficialHttpUrl,
  assertOfficialLink,
  assertOperatorSessionUrl,
  assertPublicDnsName,
} from "./allowlist";

test("every in-app official link is on the allowlist", () => {
  for (const link of OFFICIAL_LINKS) {
    assert.doesNotThrow(() => assertOfficialLink(link.href));
  }
});

test("allows documented FLOP https hosts only", () => {
  assert.equal(assertOfficialHttpUrl("https://faucet.flop.network/fund").hostname, "faucet.flop.network");
  assert.equal(assertOfficialHttpUrl("https://api.flop.network/v1/models").pathname, "/v1/models");
  assert.equal(assertOfficialLink("mailto:security@flop.finance").protocol, "mailto:");
  assert.equal(assertOfficialLink("https://github.com/flop-labs").hostname, "github.com");
});

test("rejects lookalike and unofficial hosts", () => {
  const rejected = [
    "https://faucet.flop.network.evil.com/fund",
    "https://evilflop.network/fund",
    "https://faucet.flop.network.attacker.test/",
    "http://faucet.flop.network/fund",
    "https://user:pw@faucet.flop.network/fund",
    "https://rpc.testnet.flop.network/",
    "https://flop.finance.scam/official",
  ];
  for (const url of rejected) {
    assert.throws(() => assertOfficialHttpUrl(url), AllowlistError);
  }
  assert.throws(() => assertOfficialLink("mailto:support@flop.finance"), AllowlistError);
  assert.throws(() => assertOfficialLink("https://t.me/flop"), AllowlistError);
});

test("session probes stay on the saved miner or loopback", () => {
  assert.equal(
    assertOperatorSessionUrl("https://miner.example.com/session/info", ["miner.example.com"]).hostname,
    "miner.example.com",
  );
  assert.equal(assertOperatorSessionUrl("http://127.0.0.1:8645/session/info", []).hostname, "127.0.0.1");
  assert.throws(
    () => assertOperatorSessionUrl("https://other.example/session/info", ["miner.example.com"]),
    AllowlistError,
  );
  assert.throws(
    () => assertOperatorSessionUrl("https://api.flop.network/session/info", ["api.flop.network"]),
    AllowlistError,
  );
  assert.throws(() => assertPublicDnsName("miner.example.ts.net"), AllowlistError);
  assert.throws(() => assertPublicDnsName("https://miner.example.com"), AllowlistError);
  assert.equal(assertInstallDir("/opt/flop-miner"), "/opt/flop-miner");
  assert.throws(() => assertInstallDir("/tmp/flop-miner"), AllowlistError);
  assert.throws(() => assertInstallDir("/opt/flop-miner/../../etc"), AllowlistError);
});
