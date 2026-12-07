import { fail, json } from "@/lib/http";
import { consoleHome, readDb, updateDb, type NetworkId } from "@/lib/store/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const db = readDb();
    return json({
      ok: true,
      demoMode: db.demoMode,
      network: db.network,
      home: consoleHome(),
    });
  } catch (error) {
    return fail(error, 500);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { demoMode?: boolean; network?: NetworkId };
    const db = updateDb((current) => {
      if (typeof body.demoMode === "boolean") current.demoMode = body.demoMode;
      if (body.network === "devnet" || body.network === "testnet") current.network = body.network;
    });
    return json({ ok: true, demoMode: db.demoMode, network: db.network });
  } catch (error) {
    return fail(error);
  }
}
