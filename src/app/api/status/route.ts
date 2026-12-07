import { PACK, PACK_IMAGES } from "@/lib/official/constants";
import { fail, json } from "@/lib/http";
import { collectNetworkStatus } from "@/lib/net/official";
import { readDb } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const [status, db] = await Promise.all([collectNetworkStatus(), Promise.resolve(readDb())]);
    return json({
      ok: true,
      demoMode: db.demoMode,
      network: db.network,
      pack: { ...PACK, images: PACK_IMAGES },
      ...status,
    });
  } catch (error) {
    return fail(error, 500);
  }
}
