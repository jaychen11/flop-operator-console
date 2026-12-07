import { fail, json } from "@/lib/http";
import { directSessionCommand, keystoreImportCommand } from "@/lib/miner/commands";
import { packPins } from "@/lib/miner/pins";
import { agentSignerPath, consoleHome, readDb } from "@/lib/store/db";
import path from "node:path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    if (!readDb().agent) return fail(new Error("先在本机创建或导入代理钱包。"));
    const body = (await request.json()) as { minerAddress?: string; endpoint?: string };
    const pins = packPins();
    const secrets = path.join(consoleHome(), "secrets");
    return json({
      ok: true,
      importCommand: keystoreImportCommand({
        signerPath: agentSignerPath(),
        keystoreDir: secrets,
        pins,
      }),
      runCommand: directSessionCommand({
        keystoreDir: secrets,
        minerAddress: body.minerAddress ?? "",
        endpoint: body.endpoint ?? "",
        pins,
      }),
      note: "这两条命令按官方 CLI 写法生成。控制台没有执行它们，也没有把助记词写进命令。直连会话还要求矿工已校准，并且文档写明公开付费会话可能仍未完全开放。",
    });
  } catch (error) {
    return fail(error);
  }
}
