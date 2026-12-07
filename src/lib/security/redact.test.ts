import assert from "node:assert/strict";
import test from "node:test";
import { redactText, redactValue } from "./redact";

const PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

test("redacts secret fields and bearer tokens but keeps public hashes", () => {
  const input = {
    mnemonic: PHRASE,
    signature: "0x" + "ab".repeat(64),
    model_hash: "0x1a52c1abe781db051e70ae357f72bb70161ca0c092df0b618f22a9292ba63306",
    note: `Authorization: Bearer flop_live_secret_token SESSION_AUTH_TOKEN=abcdef0123456789`,
  };
  const out = redactValue(input) as Record<string, string>;
  assert.equal(out.mnemonic, "[REDACTED]");
  assert.equal(out.signature, "[REDACTED]");
  assert.equal(out.model_hash, input.model_hash);
  assert.equal(out.note.includes("flop_live_secret_token"), false);
  assert.equal(out.note.includes("abcdef0123456789"), false);
  assert.match(out.note, /Bearer \[REDACTED\]/);
  assert.match(out.note, /SESSION_AUTH_TOKEN=\[REDACTED\]/);
});

test("redacts an extra secret that would otherwise look harmless", () => {
  const text = redactText(`miner address ready, phrase ${PHRASE}`, [PHRASE]);
  assert.equal(text.includes("abandon about"), false);
  assert.match(text, /\[REDACTED\]/);
});
