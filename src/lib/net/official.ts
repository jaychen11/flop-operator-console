import { DEVNET } from "../official/constants";
import { assertOfficialHttpUrl } from "../security/allowlist";
import { redactText, redactValue } from "../security/redact";
import { decodeAccountInfo, formatFlop, systemAccountStorageKey, type AccountBalances } from "../chain/account";
import { audit } from "../store/db";
import { livePinsIfAvailable, recipeStatus, type LiveReleases } from "../miner/pins";
import { PACK_IMAGES } from "../official/constants";

export type Probe = {
  id: string;
  label: string;
  ok: boolean;
  status: number | null;
  summary: string;
};

type Fetched = { status: number; text: string; json: unknown | null };

export async function officialFetch(input: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Fetched> {
  const url = assertOfficialHttpUrl(input);
  audit(`${init.method ?? "GET"} ${url.origin}${url.pathname}`);
  const response = await fetch(url, {
    ...init,
    headers: {
      accept: "application/json, text/plain, text/html",
      "user-agent": "flop-operator-console/0.1 (unofficial; local)",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  const text = (await response.text()).slice(0, 1_500_000);
  let json: unknown = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: response.status, text, json };
}

function summarize(result: Fetched): string {
  if (result.json && typeof result.json === "object") {
    return JSON.stringify(redactValue(result.json)).slice(0, 420);
  }
  const text = result.text.replace(/\s+/g, " ").slice(0, 240);
  return redactText(text || `HTTP ${result.status}`);
}

export async function devnetRpc(method: string, params: unknown[]): Promise<unknown> {
  const result = await officialFetch(DEVNET.rpcHttp, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!result.json || typeof result.json !== "object") {
    throw new Error(`RPC ${method} 没有返回 JSON`);
  }
  const body = result.json as { result?: unknown; error?: { message?: string } };
  if (body.error) throw new Error(body.error.message || `RPC ${method} 失败`);
  return body.result;
}

export function interpretTestnetPage(html: string): "draft" | "claims-open" | "unclear" {
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  if (/testnet is (now )?open/i.test(text) || /onboarding is open/i.test(text)) return "claims-open";
  if (/draft/i.test(text) && (/readiness/i.test(text) || /provisional/i.test(text) || /q4 2026/i.test(text))) {
    return "draft";
  }
  if (/\bdraft\b/i.test(text)) return "draft";
  return "unclear";
}

export async function collectNetworkStatus(): Promise<{
  checkedAt: string;
  probes: Probe[];
  genesis: { faucet: string | null; rpc: string | null; match: boolean | null };
  faucet: {
    status: string | null;
    ready: boolean | null;
    minerSponsor: string | null;
    automaticOpen: boolean | null;
  };
  gatewayModels: { id: string; hash: string | null }[];
  releases: {
    liveCli: string | null;
    liveWorker: string | null;
    liveBackend: string | null;
    cliStatus: string | null;
    workerStatus: string | null;
    backendStatus: string | null;
    livePinsUsable: boolean;
  };
  testnet: { page: "draft" | "claims-open" | "unclear" | "unreachable"; available: boolean; note: string };
}> {
  const [limits, health, chain, models, mcp, releases, testnetPage, rpcHealth, rpcChain, rpcGenesis] =
    await Promise.all([
      officialFetch(`${DEVNET.faucet}/limits`).catch((error: Error) => error),
      officialFetch(`${DEVNET.faucet}/health`).catch((error: Error) => error),
      officialFetch(`${DEVNET.faucet}/chain`).catch((error: Error) => error),
      officialFetch(`${DEVNET.gateway}/v1/models`).catch((error: Error) => error),
      officialFetch(`${DEVNET.mcp}/health`).catch((error: Error) => error),
      officialFetch(DEVNET.releases).catch((error: Error) => error),
      officialFetch("https://flop.finance/testnet/").catch((error: Error) => error),
      devnetRpc("system_health", []).catch((error: Error) => error),
      devnetRpc("system_chain", []).catch((error: Error) => error),
      devnetRpc("chain_getBlockHash", [0]).catch((error: Error) => error),
    ]);

  const probes: Probe[] = [
    asProbe("faucet-limits", "水龙头 /limits", limits),
    asProbe("faucet-health", "水龙头 /health", health),
    asProbe("faucet-chain", "水龙头 /chain", chain),
    asProbe("gateway-models", "网关 /v1/models", models),
    asProbe("mcp", "托管 MCP /health", mcp),
    asProbe("releases", "releases.json", releases),
    rpcProbe("rpc-health", "devnet RPC system_health", rpcHealth),
    rpcProbe("rpc-chain", "devnet RPC system_chain", rpcChain),
    rpcProbe("rpc-genesis", "devnet RPC genesis", rpcGenesis),
  ];

  const faucetGenesis = jsonField(chain, "genesisHash");
  const rpcGenesisHex = typeof rpcGenesis === "string" ? rpcGenesis : null;
  const limitsJson = isFetched(limits) ? limits.json : null;
  const healthJson = isFetched(health) ? health.json : null;
  const sponsor = dig(limitsJson, ["sponsor", "miner"]) as { status?: string; automatic?: { open?: boolean } } | null;
  const live = isFetched(releases) && releases.json && typeof releases.json === "object" ? (releases.json as LiveReleases) : null;

  const modelRows: { id: string; hash: string | null }[] = [];
  if (isFetched(models) && models.json && typeof models.json === "object") {
    const data = (models.json as { data?: unknown[] }).data ?? [];
    for (const item of data.slice(0, 8)) {
      if (!item || typeof item !== "object") continue;
      const row = item as { id?: string; "x-flop"?: { model_hash?: string } };
      if (row.id) modelRows.push({ id: row.id, hash: row["x-flop"]?.model_hash ?? null });
    }
  }

  let testnet: { page: "draft" | "claims-open" | "unclear" | "unreachable"; available: boolean; note: string };
  if (!isFetched(testnetPage) || testnetPage.status >= 400) {
    testnet = {
      page: "unreachable",
      available: false,
      note: "打不开 https://flop.finance/testnet/ 。在官方页面明确开放、并公布端点之前，这里不会切换到 testnet。",
    };
  } else {
    const page = interpretTestnetPage(testnetPage.text);
    testnet = {
      page,
      available: false,
      note:
        page === "claims-open"
          ? "页面措辞像是已经开放，但官方文档仍没有公布 testnet RPC、水龙头或矿工包。控制台不会猜地址，因此仍把 testnet 标成不可用。"
          : page === "draft"
            ? "官方测试网页面仍是草案 / 就绪门槛。2026-11-24 15:00（北京时间）是目标，不是已确认的开放。devnet 不计空投权重。"
            : "已打开测试网页面，但没法从正文判断它是否开放。请直接看官方页面。控制台不会假设它已上线。",
    };
  }

  return {
    checkedAt: new Date().toISOString(),
    probes,
    genesis: {
      faucet: typeof faucetGenesis === "string" ? faucetGenesis : null,
      rpc: rpcGenesisHex,
      match: faucetGenesis && rpcGenesisHex ? faucetGenesis === rpcGenesisHex : null,
    },
    faucet: {
      status: typeof dig(limitsJson, ["faucet", "status"]) === "string" ? (dig(limitsJson, ["faucet", "status"]) as string) : null,
      ready: typeof dig(healthJson, ["ready"]) === "boolean" ? (dig(healthJson, ["ready"]) as boolean) : null,
      minerSponsor: typeof sponsor?.status === "string" ? sponsor.status : null,
      automaticOpen: typeof sponsor?.automatic?.open === "boolean" ? sponsor.automatic.open : null,
    },
    gatewayModels: modelRows,
    releases: {
      liveCli: live?.cli?.image ?? null,
      liveWorker: live?.["miner-worker"]?.image ?? null,
      liveBackend: live?.["miner-vllm-toploc"]?.image ?? null,
      cliStatus: live ? recipeStatus(live, live.cli?.image) : null,
      workerStatus: live ? recipeStatus(live, live["miner-worker"]?.image) : null,
      backendStatus: live ? recipeStatus(live, live["miner-vllm-toploc"]?.image) : null,
      livePinsUsable: live ? livePinsIfAvailable(live) !== null : false,
    },
    testnet,
  };
}

function isFetched(value: Fetched | Error): value is Fetched {
  return !(value instanceof Error) && typeof (value as Fetched).status === "number";
}

function asProbe(id: string, label: string, value: Fetched | Error): Probe {
  if (!isFetched(value)) {
    return { id, label, ok: false, status: null, summary: value.message };
  }
  return {
    id,
    label,
    ok: value.status >= 200 && value.status < 300,
    status: value.status,
    summary: summarize(value),
  };
}

function rpcProbe(id: string, label: string, value: unknown): Probe {
  if (value instanceof Error) return { id, label, ok: false, status: null, summary: value.message };
  return { id, label, ok: true, status: 200, summary: JSON.stringify(value).slice(0, 300) };
}

function jsonField(value: Fetched | Error, key: string): unknown {
  if (!isFetched(value) || !value.json || typeof value.json !== "object") return null;
  return (value.json as Record<string, unknown>)[key];
}

function dig(value: unknown, path: string[]): unknown {
  let current = value;
  for (const key of path) {
    if (!current || typeof current !== "object") return null;
    current = (current as Record<string, unknown>)[key];
  }
  return current ?? null;
}

export async function readAccount(address: string): Promise<{ balances: AccountBalances | null; flop: { free: string; reserved: string; frozen: string } }> {
  const key = systemAccountStorageKey(address);
  const raw = await devnetRpc("state_getStorage", [key]);
  const balances = decodeAccountInfo(typeof raw === "string" ? raw : null);
  if (!balances) {
    return { balances: null, flop: { free: "0", reserved: "0", frozen: "0" } };
  }
  return {
    balances,
    flop: {
      free: formatFlop(balances.free),
      reserved: formatFlop(balances.reserved),
      frozen: formatFlop(balances.frozen),
    },
  };
}

export function packImageNote(): { cli: string; worker: string; backend: string } {
  return { ...PACK_IMAGES };
}
