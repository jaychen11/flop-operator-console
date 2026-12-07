import { fail, json } from "@/lib/http";
import { enrollAgent } from "@/lib/ops/flows";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  try {
    const result = await enrollAgent();
    const ok = result.status === 200 || result.status === 201;
    return json({ ok, mode: "live", status: result.status, body: result.body }, ok ? 200 : 502);
  } catch (error) {
    return fail(error, 502);
  }
}
