import { createSr25519Account } from "@/lib/agent/wallet";
import { fail, json } from "@/lib/http";
import { readDb, updateDb, writeMinerSecret } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const existing = readDb().hosts.find((host) => host.id === id);
    if (!existing) return fail(new Error("没有这台主机"), 404);
    if (existing.hasLocalSigner) {
      return fail(new Error("这台主机已经有本地矿工账户。不会重新生成，以免覆盖 signer。"));
    }
    const account = await createSr25519Account();
    writeMinerSecret(id, account.mnemonic);
    updateDb((db) => {
      const host = db.hosts.find((item) => item.id === id);
      if (!host) return;
      host.hasLocalSigner = true;
      host.address = account.address;
    });
    return json({
      ok: true,
      address: account.address,
      mnemonic: account.mnemonic,
      backup:
        "助记词只这一次显示，并已写入本机数据目录（0600）。请离线备份。控制台不会把它发到官方以外的地方，也不会写进部署命令。丢失后无法恢复这个矿工账户。",
    });
  } catch (error) {
    return fail(error, 500);
  }
}
