import { fail, json } from "@/lib/http";
import { sponsorLocalMiner } from "@/lib/ops/flows";
import { readDb } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    if (readDb().network !== "devnet") {
      return fail(new Error("赞助接口目前只公布在 devnet 水龙头。不会对 testnet 发送。"), 409);
    }
    const { id } = await context.params;
    const result = await sponsorLocalMiner(id);
    const ok = result.status === 200 || result.status === 201;
    return json({
      ok,
      status: result.status,
      address: result.address,
      body: result.body,
      note: ok
        ? "水龙头接受了赞助请求。这不等于校准完成，也不等于有收益。"
        : "赞助没有成功。请看官方返回的 reason / action / retryAfterSeconds，不要换一个新账户重试。",
    }, ok ? 200 : 502);
  } catch (error) {
    return fail(error, 502);
  }
}
