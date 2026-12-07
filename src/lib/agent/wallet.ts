import { randomBytes } from "node:crypto";
import { Keyring } from "@polkadot/keyring";
import { u8aToHex, hexToU8a } from "@polkadot/util";
import { cryptoWaitReady, mnemonicGenerate, mnemonicValidate } from "@polkadot/util-crypto";
import { didKeyFromSeed } from "../chain/did";

export type AgentMaterial = {
  mnemonic: string;
  address: string;
  did: string;
  didSeedHex: string;
};

async function ready(): Promise<void> {
  await cryptoWaitReady();
}

export async function createAgentMaterial(): Promise<AgentMaterial> {
  await ready();
  const mnemonic = mnemonicGenerate(12);
  return materialFromMnemonic(mnemonic, u8aToHex(randomBytes(32)));
}

export async function importAgentMaterial(mnemonic: string, didSeedHex?: string): Promise<AgentMaterial> {
  await ready();
  const phrase = mnemonic.trim().replace(/\s+/g, " ");
  if (!mnemonicValidate(phrase)) {
    throw new Error("助记词校验失败");
  }
  const seed = didSeedHex && /^0x[0-9a-fA-F]{64}$/.test(didSeedHex) ? didSeedHex : u8aToHex(randomBytes(32));
  return materialFromMnemonic(phrase, seed);
}

function materialFromMnemonic(mnemonic: string, didSeedHex: string): AgentMaterial {
  const pair = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromMnemonic(mnemonic);
  const did = didKeyFromSeed(hexToU8a(didSeedHex)).did;
  return { mnemonic, address: pair.address, did, didSeedHex };
}

export async function addressFromMnemonic(mnemonic: string): Promise<string> {
  await ready();
  return new Keyring({ type: "sr25519", ss58Format: 42 }).addFromMnemonic(mnemonic.trim()).address;
}

export async function createSr25519Account(): Promise<{ mnemonic: string; address: string }> {
  await ready();
  const mnemonic = mnemonicGenerate(12);
  return { mnemonic, address: await addressFromMnemonic(mnemonic) };
}

export async function signSr25519(mnemonic: string, message: string): Promise<{ address: string; signature: string }> {
  await ready();
  const pair = new Keyring({ type: "sr25519", ss58Format: 42 }).addFromMnemonic(mnemonic.trim());
  const signature = u8aToHex(pair.sign(new TextEncoder().encode(message)));
  return { address: pair.address, signature };
}
