import { fail, json } from "@/lib/http";
import { buildMinerPlan } from "@/lib/miner/commands";
import { runSsh } from "@/lib/ssh/run";
import { readDb } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const ACTIONS = ["start", "stop", "upgrade", "status"] as const;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const db = readDb();
    if (db.network !== "devnet") {
      return fail(new Error("testnet 矿工操作还没有官方发布包，已拒绝执行。"), 409);
    }
    const { id } = await context.params;
    const host = db.hosts.find((item) => item.id === id);
    if (!host) return fail(new Error("没有这台主机"), 404);
    const body = (await request.json()) as { action?: string };
    if (!ACTIONS.includes(body.action as (typeof ACTIONS)[number])) {
      return fail(new Error("动作只允许 status、start、stop、upgrade"));
    }
    const action = body.action as (typeof ACTIONS)[number];
    const plan = buildMinerPlan({
      installDir: host.installDir,
      publicHost: host.publicHost,
      useTlsSidecar: host.useTlsSidecar,
      workerName: host.workerName,
      composeProject: host.composeProject,
    });
    const script = plan.operations[action];
    if (!host.ssh) {
      return json({
        ok: true,
        executed: false,
        action,
        script,
        note: "没有 SSH 配置。下面是要在 GPU 主机上执行的命令。控制台没有连上去，也没有改动容器。",
      });
    }
    const timeout = action === "status" ? 25_000 : 180_000;
    const result = await runSsh(host.ssh, script, timeout);
    return json({ ok: result.ok, executed: true, action, output: result.output });
  } catch (error) {
    return fail(error, 500);
  }
}
