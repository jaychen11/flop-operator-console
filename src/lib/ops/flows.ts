import { DEVNET } from "../official/constants";
import { minerSponsorMessage } from "../chain/sponsor";
import { addressFromMnemonic, signSr25519 } from "../agent/wallet";
import { devnetRpc, officialFetch, readAccount } from "../net/official";
import { assertOperatorSessionUrl } from "../security/allowlist";
import { redactText, redactValue } from "../security/redact";
import { audit, pushSession, readAgentSecret, readDb, readMinerSecret, updateDb, writeAgentSecret } from "../store/db";

export async function sponsorLocalMiner(hostId: string): Promise<{ status: number; body: unknown; address: string }> {
  const db = readDb();
  const host = db.hosts.find((item) => item.id === hostId);
  if (!host?.hasLocalSigner) {
    throw new Error("这台主机的矿工助记词不在本机。请在 GPU 主机上运行发布包里的 ./sponsor.sh。");
  }
  const chain = await officialFetch(`${DEVNET.faucet}/chain`);
  const genesis = chain.json && typeof chain.json === "object" ? (chain.json as { genesisHash?: string }).genesisHash : undefined;
  const rpcGenesis = await devnetRpc("chain_getBlockHash", [0]);
  if (!genesis || genesis !== rpcGenesis) {
    throw new Error("水龙头 /chain 与 RPC genesis 不一致，已拒绝签名，没有发送赞助请求。");
  }
  const mnemonic = readMinerSecret(hostId);
  const issuedAt = String(Date.now());
  const address = await addressFromMnemonic(mnemonic);
  const message = minerSponsorMessage(genesis, address, issuedAt);
  const signed = await signSr25519(mnemonic, message);
  audit(`POST https://faucet.flop.network/sponsor/miner address=${address}`);
  const response = await officialFetch(`${DEVNET.faucet}/sponsor/miner`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: signed.address, issuedAt, signature: signed.signature }),
  });
  const body = redactValue(response.json ?? { text: response.text.slice(0, 500) });
  const ok = response.status === 200 || response.status === 201;
  pushSession({
    mode: "live",
    kind: "sponsor",
    ok,
    summary: `赞助注册 HTTP ${response.status}`,
    costFlop: null,
  });
  if (signed.address !== host.address) {
    updateDb((current) => {
      const row = current.hosts.find((item) => item.id === hostId);
      if (row) row.address = signed.address;
    });
  }
  return { status: response.status, body, address: signed.address };
}

export async function fundAgent(): Promise<{ status: number; body: unknown }> {
  const secret = readAgentSecret();
  const db = readDb();
  if (!secret || !db.agent) throw new Error("还没有本地代理钱包");
  if (db.network !== "devnet") {
    throw new Error("没有已公布的 testnet 水龙头。不会把 devnet /fund 当成 testnet 领取。");
  }
  const response = await officialFetch(
    `${DEVNET.faucet}/fund`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ client: "flop-operator-console", address: db.agent.address }),
    },
    45_000,
  );
  const body = redactValue(response.json ?? { error: response.text.slice(0, 400) });
  const ok = response.status >= 200 && response.status < 300 && truthySuccess(response.json);
  pushSession({
    mode: "live",
    kind: "faucet",
    ok,
    summary: faucetSummary(response.status, response.json),
    costFlop: null,
  });
  return { status: response.status, body };
}

function truthySuccess(json: unknown): boolean {
  if (!json || typeof json !== "object") return false;
  return (json as { success?: boolean }).success === true;
}

function faucetSummary(status: number, json: unknown): string {
  if (json && typeof json === "object") {
    const row = json as { success?: boolean; amount?: unknown; error?: string; reason?: string };
    if (row.success) return `水龙头已受理，数量 ${String(row.amount ?? "?")}（测试 FLOP，无主网价值）`;
    return `水龙头拒绝 HTTP ${status}：${row.error || row.reason || "无细节"}`;
  }
  return `水龙头 HTTP ${status}`;
}

export async function enrollAgent(): Promise<{ status: number; body: unknown }> {
  const secret = readAgentSecret();
  const db = readDb();
  if (!secret || !db.agent) throw new Error("还没有本地代理钱包");
  if (db.network !== "devnet") throw new Error("钱包登记目前只在官方 devnet 网关文档中出现。");
  const challengeUrl = `${DEVNET.gateway}/v1/enroll/wallet/challenge?address=${encodeURIComponent(db.agent.address)}`;
  const challenge = await officialFetch(challengeUrl);
  if (challenge.status === 404) {
    throw new Error("网关没有挂载 /v1/enroll/wallet/challenge（文档：未设置 GATEWAY_WALLET_ENROLL 时返回 404）。没有伪造额度。");
  }
  const payload = challenge.json as { message?: string; nonce?: string } | null;
  if (challenge.status !== 200 || !payload?.message) {
    pushSession({ mode: "live", kind: "enroll", ok: false, summary: `登记挑战 HTTP ${challenge.status}`, costFlop: null });
    return { status: challenge.status, body: redactValue(challenge.json ?? { error: challenge.text.slice(0, 400) }) };
  }
  const signed = await signSr25519(secret.mnemonic, payload.message);
  const response = await officialFetch(`${DEVNET.gateway}/v1/enroll/wallet`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ address: signed.address, message: payload.message, signature: signed.signature }),
  });
  const json = response.json as { key?: string; model?: string; remaining_quota?: number; expires_at?: number } | null;
  const ok = response.status === 200 || response.status === 201;
  if (ok && json?.key) {
    writeAgentSecret({ ...secret, bearer: json.key });
    updateDb((current) => {
      if (!current.agent) return;
      current.agent.hasBearer = true;
      current.agent.enrolledModel = json.model ?? current.agent.enrolledModel;
      current.agent.quota = typeof json.remaining_quota === "number" ? json.remaining_quota : current.agent.quota;
      current.agent.expiresAt = typeof json.expires_at === "number" ? json.expires_at : current.agent.expiresAt;
    });
  }
  pushSession({
    mode: "live",
    kind: "enroll",
    ok,
    summary: ok ? `网关额度已签发，模型 ${json?.model ?? "未知"}` : `登记失败 HTTP ${response.status}`,
    costFlop: null,
  });
  const shown = redactValue(json ?? { error: response.text.slice(0, 400) });
  if (ok && json?.key && shown && typeof shown === "object") {
    (shown as { key?: string }).key = "已写入本机密钥文件。响应不再带回完整 bearer。";
  }
  return { status: response.status, body: shown };
}

export async function credentialStatus(): Promise<{ status: number; body: unknown }> {
  const secret = readAgentSecret();
  if (!secret?.bearer) throw new Error("还没有网关 bearer。水龙头打款不会自动产生额度。");
  const response = await officialFetch(`${DEVNET.gateway}/v1/keys/me`, {
    headers: { authorization: `Bearer ${secret.bearer}` },
  });
  const body = redactValue(response.json ?? { error: response.text.slice(0, 300) });
  if (response.status === 200 && response.json && typeof response.json === "object") {
    const row = response.json as { remaining_quota?: number; expires_at?: number; scope?: { model?: string } };
    updateDb((current) => {
      if (!current.agent) return;
      if (typeof row.remaining_quota === "number") current.agent.quota = row.remaining_quota;
      if (typeof row.expires_at === "number") current.agent.expiresAt = row.expires_at;
      if (typeof row.scope?.model === "string") current.agent.enrolledModel = row.scope.model;
    });
  }
  return { status: response.status, body };
}

export async function runInference(prompt: string, demo: boolean): Promise<{ mode: "live" | "demo"; status: number; body: unknown }> {
  const text = prompt.trim();
  if (text.length < 1 || text.length > 2000) throw new Error("提示词长度需要在 1 到 2000 字之间");
  if (demo) {
    const body = {
      mode: "demo",
      simulated: true,
      warning: "这是演示输出，没有请求官方网关，没有花费，也不能当作验证过的工作。",
      choices: [{ message: { role: "assistant", content: "（演示）控制台没有把这条请求发到任何矿工。" } }],
      usage: null,
    };
    pushSession({ mode: "demo", kind: "inference", ok: true, summary: "演示推理，未出网", costFlop: null });
    return { mode: "demo", status: 200, body };
  }
  const secret = readAgentSecret();
  const db = readDb();
  if (!secret?.bearer || !db.agent?.enrolledModel) {
    throw new Error("还没有可用的网关额度。请先领取水龙头测试币（可选）并完成钱包登记。不会模拟一次成功的推理。");
  }
  const response = await officialFetch(`${DEVNET.gateway}/v1/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${secret.bearer}`,
    },
    body: JSON.stringify({
      model: db.agent.enrolledModel,
      messages: [{ role: "user", content: text }],
      max_tokens: 64,
      max_cost_flop: 0.02,
      max_wait_ms: 60000,
    }),
  }, 70000);
  const json = response.json as { usage?: { cost_flop?: number }; error?: { message?: string } } | null;
  const cost = typeof json?.usage?.cost_flop === "number" ? json.usage.cost_flop : null;
  const content = extractContent(json);
  pushSession({
    mode: "live",
    kind: "inference",
    ok: response.status === 200,
    summary: response.status === 200 ? content.slice(0, 240) || "网关返回了空内容" : `推理失败 HTTP ${response.status}`,
    costFlop: cost,
  });
  return { mode: "live", status: response.status, body: redactValue(json ?? { error: response.text.slice(0, 500) }) };
}

function extractContent(json: unknown): string {
  if (!json || typeof json !== "object") return "";
  const choices = (json as { choices?: { message?: { content?: string } }[] }).choices;
  return choices?.[0]?.message?.content ?? "";
}

export async function probeMiner(endpoint: string): Promise<{ status: number; summary: string }> {
  const db = readDb();
  const allowed = db.hosts.map((host) => host.publicHost);
  const url = assertOperatorSessionUrl(endpoint, allowed);
  audit(`PROBE ${url.origin}${url.pathname}`);
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    cache: "no-store",
    headers: { "user-agent": "flop-operator-console/0.1 (unofficial; local)" },
  });
  const summary =
    response.status === 401
      ? "匿名请求返回 401。按官方自检，这说明会话路径是通的，且没有携带令牌。"
      : `HTTP ${response.status}。官方自检期望匿名 /session/info 为 401；其他状态按实显示，不视为已校准。`;
  pushSession({ mode: "live", kind: "probe", ok: response.status === 401, summary, costFlop: null });
  return { status: response.status, summary: redactText(summary) };
}

export async function agentBalance(): Promise<{ address: string; flop: { free: string; reserved: string; frozen: string }; note: string }> {
  const db = readDb();
  if (!db.agent) throw new Error("还没有本地代理钱包");
  const account = await readAccount(db.agent.address);
  return {
    address: db.agent.address,
    flop: account.flop,
    note: "free 是可花费余额。锁定的赞助质押不能付手续费，也不能拿来买推理。持有水龙头余额本身不计空投权重。",
  };
}
