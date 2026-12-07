import { fail, json } from "@/lib/http";
import { credentialStatus } from "@/lib/ops/flows";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await credentialStatus();
    return json({ ok: result.status === 200, status: result.status, body: result.body }, result.status === 200 ? 200 : 502);
  } catch (error) {
    return fail(error, 502);
  }
}
