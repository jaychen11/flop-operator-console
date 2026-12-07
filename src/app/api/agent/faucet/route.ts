import { fail, json } from "@/lib/http";
import { fundAgent } from "@/lib/ops/flows";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST() {
  try {
    const result = await fundAgent();
    const succeeded =
      result.status >= 200 &&
      result.status < 300 &&
      !!result.body &&
      typeof result.body === "object" &&
      (result.body as { success?: boolean }).success === true;
    return json(
      {
        ok: succeeded,
        mode: "live",
        status: result.status,
        body: result.body,
        note: succeeded
          ? "这是官方水龙头的测试 FLOP。它不能交易，也不计空投权重。"
          : "官方水龙头没有成功。演示模式不会把这次失败改写成成功。",
      },
      succeeded ? 200 : 502,
    );
  } catch (error) {
    return fail(error, 502);
  }
}
