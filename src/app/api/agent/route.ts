import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { createAgentMaterial, importAgentMaterial } from "@/lib/agent/wallet";
import { fail, json } from "@/lib/http";
import { agentSignerPath, consoleHome, readDb, updateDb, writeAgentSecret } from "@/lib/store/db";
import path from "node:path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const db = readDb();
    return json({
      ok: true,
      agent: db.agent,
      sessions: db.sessions,
      demoMode: db.demoMode,
      network: db.network,
    });
  } catch (error) {
    return fail(error, 500);
  }
}

export async function POST(request: Request) {
  try {
    if (readDb().agent) {
      return fail(new Error("本机已经有一个代理钱包。删除它之前不会再生成，避免你弄丢正在用的助记词。"));
    }
    const body = (await request.json()) as { action?: string; mnemonic?: string };
    const material =
      body.action === "import"
        ? await importAgentMaterial(body.mnemonic ?? "")
        : await createAgentMaterial();
    const id = randomUUID();
    writeAgentSecret({ mnemonic: material.mnemonic, didSeedHex: material.didSeedHex, bearer: null });
    const agent = {
      id,
      address: material.address,
      did: material.did,
      createdAt: new Date().toISOString(),
      enrolledModel: null,
      quota: null,
      expiresAt: null,
      hasBearer: false,
    };
    updateDb((db) => {
      db.agent = agent;
    });
    return json({
      ok: true,
      agent,
      mnemonic: material.mnemonic,
      backup:
        "这是 FLOP 链上的 sr25519 钱包，另有一个本地 ed25519 DID（TechnoCore 用的 did:key）。助记词只显示这一次。devnet 余额没有主网价值，持有它也不计空投权重。",
    });
  } catch (error) {
    return fail(error);
  }
}

export async function DELETE() {
  try {
    const secretFile = path.join(consoleHome(), "secrets", "agent.json");
    fs.rmSync(secretFile, { force: true });
    fs.rmSync(agentSignerPath(), { force: true });
    updateDb((db) => {
      db.agent = null;
    });
    return json({ ok: true });
  } catch (error) {
    return fail(error, 500);
  }
}
