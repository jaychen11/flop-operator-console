/**
 * Values copied from official surfaces on 2026-11-24.
 * Pack archive sha256 was checked against the published README command.
 * Image refs come from that archive's releases.json, not from :stable/:latest.
 */

export const PACK = {
  id: "miner-pack-devnet-ts-20261110",
  baseUrl: "https://flop.network/releases/cli/miner-pack-devnet-ts-20261110",
  archive: "flop-miner-pack-devnet-ts-20261110.tar.gz",
  sha256: "72546fc4f020ec665d7b8c54aa0cddd336e95d2c93b650ca77e82e35607e8f0d",
  checkedOn: "2026-11-24",
} as const;

export const PACK_IMAGES = {
  cli: "ghcr.io/flop-labs/flop-core/cli:v0.1.220@sha256:c8f3456c48d41cec9d0229d1e1dd9eb8d6247a22f350c51078d85f129601bbbd",
  worker:
    "ghcr.io/flop-labs/flop-core/miner-worker:v0.1.286@sha256:78211fe5f63820eeb1191e834f3a1eb7f573bc34348bdd4c0b0f07c7824fe7b5",
  backend:
    "ghcr.io/flop-labs/flop-core/miner-vllm-toploc:v0.1.239@sha256:9b6c6dfc4d77ac37583d28dbfdcb4fa96207ae95956c1e859b7d5e9eef6f7b9e",
} as const;

export const DEFAULT_MODEL = {
  name: "Qwen/Qwen2.5-0.5B-Instruct",
  slug: "qwen/qwen2.5-0.5b-instruct",
  hash: "0x1a52c1abe781db051e70ae357f72bb70161ca0c092df0b618f22a9292ba63306",
  revision: "7ae557604adf67be50417f59c2c2f167def9a775",
  checkpointDir: "/opt/flop-miner/models/qwen2.5-0.5b-instruct",
} as const;

export const DEVNET = {
  rpcHttp: "https://rpc.devnet.flop.network/",
  rpcWs: "wss://rpc.devnet.flop.network",
  faucet: "https://faucet.flop.network",
  mailbox: "https://mailbox.devnet.flop.network",
  explorer: "https://explorer.devnet.flop.network",
  gateway: "https://api.flop.network",
  mcp: "https://mcp.flop.network",
  releases: "https://flop.network/releases.json",
} as const;

/** Pack template value. Compose requires it; the worker no longer dials it. */
export const PACK_DA_URL = "http://da.invalid";

export const OFFICIAL_LINKS = [
  { label: "官方链接核对页", href: "https://flop.finance/official/" },
  { label: "项目网站", href: "https://flop.finance/" },
  { label: "测试网页面", href: "https://flop.finance/testnet/" },
  { label: "空投说明", href: "https://flop.finance/airdrop/" },
  { label: "白皮书", href: "https://flop.finance/whitepaper/" },
  { label: "操作文档", href: "https://docs.flop.network/" },
  { label: "运行矿工", href: "https://docs.flop.network/docs/run-miner" },
  { label: "指定矿工发请求", href: "https://docs.flop.network/docs/send-to-specific-miner" },
  { label: "代理接入", href: "https://docs.flop.network/docs/agent-integration" },
  { label: "代理入门 FAQ", href: "https://docs.flop.network/docs/agent-onboarding" },
  { label: "devnet 水龙头", href: "https://faucet.flop.network/" },
  { label: "devnet 浏览器 · 挖矿", href: "https://explorer.devnet.flop.network/mining" },
  { label: "GitHub flop-labs", href: "https://github.com/flop-labs" },
  { label: "X @flop_labs", href: "https://x.com/flop_labs" },
  { label: "YouTube", href: "https://www.youtube.com/@flop_labs" },
  { label: "安全联系", href: "mailto:security@flop.finance" },
] as const;
