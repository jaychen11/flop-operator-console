import assert from "node:assert/strict";
import test from "node:test";
import { cryptoWaitReady } from "@polkadot/util-crypto";
import { didKeyFromSeed } from "./did";
import { minerSponsorMessage } from "./sponsor";

test("ed25519 did:key is stable", async () => {
  await cryptoWaitReady();
  const seed = new Uint8Array(32).fill(7);
  assert.equal(didKeyFromSeed(seed).did, "did:key:z6MkvDqGT54cXesYGvABpF1UapVNwjCqRcafi4Px6Thv5T3Z");
});

test("sponsor message matches the public pack format", () => {
  assert.equal(
    minerSponsorMessage(
      "0x99c172c095340ace980631f9123544c6bebd4839f3437e463533422d8be2d631",
      "5DZsAQuavUAM7A6XvoTkDQgtQdRCMcALdUd6Bx4FSoFMF8ux",
      "1700000000000",
    ),
    "flop-sponsor/v1|miner|0x99c172c095340ace980631f9123544c6bebd4839f3437e463533422d8be2d631|5DZsAQuavUAM7A6XvoTkDQgtQdRCMcALdUd6Bx4FSoFMF8ux|1700000000000",
  );
});
