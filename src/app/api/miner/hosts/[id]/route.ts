import fs from "node:fs";
import { assertId, fail, json } from "@/lib/http";
import { consoleHome, readDb, updateDb } from "@/lib/store/db";
import path from "node:path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    assertId(id);
    updateDb((db) => {
      db.hosts = db.hosts.filter((host) => host.id !== id);
    });
    const secretDir = path.join(consoleHome(), "secrets", "miners", id);
    fs.rmSync(secretDir, { recursive: true, force: true });
    return json({ ok: true });
  } catch (error) {
    return fail(error);
  }
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const host = readDb().hosts.find((item) => item.id === id);
  if (!host) return fail(new Error("没有这台主机"), 404);
  return json({ ok: true, host });
}
