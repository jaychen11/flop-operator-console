import { base58Encode, ed25519PairFromSeed } from "@polkadot/util-crypto";
import { u8aConcat } from "@polkadot/util";

/** did:key for an ed25519 public key (multicodec 0xed01), the form used by TechnoCore. */
export function didKeyFromEd25519Public(publicKey: Uint8Array): string {
  if (publicKey.length !== 32) {
    throw new Error("ed25519 公钥必须是 32 字节");
  }
  return `did:key:z${base58Encode(u8aConcat(new Uint8Array([0xed, 0x01]), publicKey))}`;
}

export function didKeyFromSeed(seed: Uint8Array): { did: string; publicKey: Uint8Array } {
  if (seed.length !== 32) {
    throw new Error("DID 种子必须是 32 字节");
  }
  const pair = ed25519PairFromSeed(seed);
  return { did: didKeyFromEd25519Public(pair.publicKey), publicKey: pair.publicKey };
}
