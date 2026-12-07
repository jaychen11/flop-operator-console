import { fail, json } from "@/lib/http";
import { agentBalance } from "@/lib/ops/flows";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    return json({ ok: true, ...(await agentBalance()) });
  } catch (error) {
    return fail(error, 502);
  }
}
