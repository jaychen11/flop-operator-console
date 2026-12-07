import { fail, json } from "@/lib/http";
import { redactValue } from "@/lib/security/redact";
import { updateDb } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const text = await request.text();
    if (text.length > 100_000) return fail(new Error("自检结果太大"));
    const parsed = JSON.parse(text) as unknown;
    const report = redactValue(parsed);
    let found = false;
    updateDb((db) => {
      const host = db.hosts.find((item) => item.id === id);
      if (!host) return;
      host.lastReport = report;
      found = true;
    });
    if (!found) return fail(new Error("没有这台主机"), 404);
    return json({ ok: true, report });
  } catch (error) {
    return fail(error);
  }
}
