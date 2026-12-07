/** Canonical sponsor bytes from the public pack's sponsor-request.mjs. */
export function minerSponsorMessage(genesisHash: string, address: string, issuedAt: string): string {
  if (!/^0x[0-9a-f]{64}$/.test(genesisHash)) {
    throw new Error("genesis 必须是 0x 加 32 字节");
  }
  if (!/^\d{10,16}$/.test(issuedAt)) {
    throw new Error("issuedAt 必须是毫秒时间戳");
  }
  if (!address.startsWith("5") || address.length < 47 || address.length > 50) {
    throw new Error("矿工地址格式不对");
  }
  return `flop-sponsor/v1|miner|${genesisHash}|${address}|${issuedAt}`;
}
