import { blake2AsU8a, decodeAddress, xxhashAsU8a } from "@polkadot/util-crypto";
import { hexToU8a, u8aConcat, u8aToHex } from "@polkadot/util";

export const FLOP_DECIMALS = 18;

export function systemAccountStorageKey(address: string): string {
  const id = decodeAddress(address);
  if (id.length !== 32) {
    throw new Error("账户公钥不是 32 字节");
  }
  return u8aToHex(
    u8aConcat(xxhashAsU8a("System", 128), xxhashAsU8a("Account", 128), blake2AsU8a(id, 128), id),
  );
}

export type AccountBalances = {
  nonce: number;
  free: bigint;
  reserved: bigint;
  frozen: bigint;
  flags: bigint;
};

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] +
    (bytes[offset + 1] << 8) +
    (bytes[offset + 2] << 16) +
    bytes[offset + 3] * 2 ** 24
  );
}

function readU128(bytes: Uint8Array, offset: number): bigint {
  let value = BigInt(0);
  for (let i = 0; i < 16; i++) {
    value += BigInt(bytes[offset + i]) << BigInt(8 * i);
  }
  return value;
}

/** SCALE AccountInfo used by the live devnet runtime (80 bytes). */
export function decodeAccountInfo(hex: string | null | undefined): AccountBalances | null {
  if (!hex || hex === "0x") return null;
  const bytes = hexToU8a(hex);
  if (bytes.length < 80) {
    throw new Error(`账户存储长度异常: ${bytes.length}`);
  }
  return {
    nonce: readU32(bytes, 0),
    free: readU128(bytes, 16),
    reserved: readU128(bytes, 32),
    frozen: readU128(bytes, 48),
    flags: readU128(bytes, 64),
  };
}

export function formatFlop(raw: bigint, fractionDigits = 6): string {
  const negative = raw < BigInt(0);
  const value = negative ? -raw : raw;
  const base = BigInt(10) ** BigInt(FLOP_DECIMALS);
  const whole = value / base;
  const fraction = (value % base).toString().padStart(FLOP_DECIMALS, "0").slice(0, fractionDigits).replace(/0+$/, "");
  const text = fraction ? `${whole.toString()}.${fraction}` : whole.toString();
  return negative ? `-${text}` : text;
}
