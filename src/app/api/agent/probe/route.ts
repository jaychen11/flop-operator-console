import { fail, json } from "@/lib/http";
import { probeMiner } from "@/lib/ops/flows";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { endpoint?: string };
    const result = await probeMiner(body.endpoint ?? "");
    return json({ ok: true, mode: "live", ...result });
  } catch (error) {
    return fail(error);
  }
}
