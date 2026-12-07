import assert from "node:assert/strict";
import test from "node:test";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { decodeAccountInfo, formatFlop, systemAccountStorageKey } from "./account";

test("system account storage key matches the devnet faucet signer", async () => {
  await cryptoWaitReady();
  assert.equal(
    systemAccountStorageKey("5DZsAQuavUAM7A6XvoTkDQgtQdRCMcALdUd6Bx4FSoFMF8ux"),
    "0x26aa394eea5630e07c48ae0c9558cef7b99d880ec681799c0cf30e8886371da9186f68574cfee59efa182cb996f383554279ad3f80ad40e45bd5c848dd6800b9ebb3e8dcd3b4be3058fb6e5c623c111b",
  );
});

test("decodes free balance and formats 18 decimals", () => {
  const bytes = new Uint8Array(80);
  bytes[16] = 1;
  const hex = `0x${Buffer.from(bytes).toString("hex")}`;
  const decoded = decodeAccountInfo(hex);
  assert.equal(decoded?.free, BigInt(1));
  assert.equal(formatFlop(BigInt("1500000000000000000")), "1.5");
  assert.equal(decodeAccountInfo("0x"), null);
});
