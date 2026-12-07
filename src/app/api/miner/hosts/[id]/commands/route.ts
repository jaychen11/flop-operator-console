import { DEVNET } from "@/lib/official/constants";
import { fail, json } from "@/lib/http";
import { buildMinerPlan, buildSignerCopyCommand } from "@/lib/miner/commands";
import { livePinsIfAvailable, packPins, type LiveReleases } from "@/lib/miner/pins";
import { officialFetch } from "@/lib/net/official";
import { minerSignerPath, readDb } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const db = readDb();
    if (db.network !== "devnet") {
      return fail(new Error("官方公开矿工包是 devnet。testnet 还没有可引用的发布包，所以这里不生成 testnet 命令。"), 409);
    }
    const { id } = await context.params;
    const host = db.hosts.find((item) => item.id === id);
    if (!host) return fail(new Error("没有这台主机"), 404);
    const source = new URL(request.url).searchParams.get("source");
    let pins = packPins();
    let pinSource: "pack" | "live" = "pack";
    if (source === "live") {
      const fetched = await officialFetch(DEVNET.releases);
      const live = fetched.json && typeof fetched.json === "object" ? (fetched.json as LiveReleases) : null;
      const usable = live ? livePinsIfAvailable(live) : null;
      if (!usable) {
        return fail(
          new Error("在线 releases.json 的 CLI、worker、backend 没有同时给出可用的 version@sha256。不会改用 :stable 或未审核摘要。"),
          409,
        );
      }
      pins = usable;
      pinSource = "live";
    }
    const plan = buildMinerPlan({
      installDir: host.installDir,
      publicHost: host.publicHost,
      useTlsSidecar: host.useTlsSidecar,
      workerName: host.workerName,
      composeProject: host.composeProject,
      pins,
    });
    const signerCopy = host.hasLocalSigner
      ? host.ssh
        ? buildSignerCopyCommand({
            localSignerPath: minerSignerPath(host.id),
            installDir: host.installDir,
            ssh: host.ssh,
          })
        : `# 本机 signer 在数据目录里，权限 0600。用你自己的 scp/ssh 拷到主机后执行：\nsudo install -o root -g root -m 600 ./signer ${host.installDir}/signer`
      : "# 这台主机还没有在本机生成矿工账户。可以在下面生成，或只在 GPU 主机上按官方 README 创建。不要把助记词贴进聊天或工单。";
    return json({ ok: true, pinSource, plan, signerCopy });
  } catch (error) {
    return fail(error);
  }
}
