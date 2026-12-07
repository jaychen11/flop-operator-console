import { randomUUID } from "node:crypto";
import { fail, json } from "@/lib/http";
import { slugifyHostName } from "@/lib/miner/commands";
import { assertInstallDir, assertPublicDnsName, assertSshTarget } from "@/lib/security/allowlist";
import { readDb, updateDb, type SshConfig } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    return json({ ok: true, hosts: readDb().hosts });
  } catch (error) {
    return fail(error, 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      publicHost?: string;
      gpuNotes?: string;
      useTlsSidecar?: boolean;
      installDir?: string;
      ssh?: SshConfig | null;
    };
    const name = (body.name ?? "").trim();
    if (name.length < 1 || name.length > 40 || /[\r\n]/.test(name)) {
      throw new Error("主机名称需要 1 到 40 个字符");
    }
    const publicHost = assertPublicDnsName(body.publicHost ?? "");
    const installDir = assertInstallDir(body.installDir?.trim() || "/opt/flop-miner");
    const ssh = body.ssh && body.ssh.host ? assertSshTarget(body.ssh) : null;
    const id = randomUUID();
    const slug = slugifyHostName(name);
    const suffix = id.slice(0, 4);
    const host = {
      id,
      name,
      createdAt: new Date().toISOString(),
      publicHost,
      useTlsSidecar: body.useTlsSidecar !== false,
      gpuNotes: (body.gpuNotes ?? "").slice(0, 500),
      installDir,
      workerName: `devnet-ts-${slug}-${suffix}`.slice(0, 42).replace(/-$/, "x"),
      composeProject: `flop-${slug}-${suffix}`.slice(0, 42).replace(/-$/, "x"),
      ssh,
      address: null,
      hasLocalSigner: false,
      lastReport: null,
    };
    updateDb((db) => {
      db.hosts.unshift(host);
    });
    return json({ ok: true, host }, 201);
  } catch (error) {
    return fail(error);
  }
}
