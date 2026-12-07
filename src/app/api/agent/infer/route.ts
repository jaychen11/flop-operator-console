import { fail, json } from "@/lib/http";
import { runInference } from "@/lib/ops/flows";
import { readDb } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { prompt?: string; demo?: boolean };
    if (body.demo && !readDb().demoMode) {
      return fail(new Error("演示推理只有在打开演示模式后才会返回，而且会标明未出网。"));
    }
    const result = await runInference(body.prompt ?? "", body.demo === true);
    return json({ ok: result.status === 200, ...result }, result.status === 200 ? 200 : 502);
  } catch (error) {
    return fail(error, 502);
  }
}
