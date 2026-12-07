# FLOP 本机操作台

这是给操作者自己用的本地控制台，用来在 **devnet** 上跑 FLOP 矿工和代理。它不是 FLOP Labs 的官方产品，也不代表 [flop.finance](https://flop.finance/)。

没有已上线或可交易的主网 FLOP。任何购买、铸造、领取“主网 FLOP”的页面都不是官方发布。devnet 上的测试币没有价值，也不计空投权重。

## 怎么跑

需要 Node.js 22+ 和 pnpm。

```sh
pnpm install
pnpm test
pnpm dev
```

浏览器打开 [http://127.0.0.1:38471](http://127.0.0.1:38471)。进程默认只绑 `127.0.0.1`。

也可以：

```sh
docker compose up --build
```

Compose 把容器端口只发布到宿主机的 `127.0.0.1:38471`。容器里的数据在命名卷 `flop-console-data`，不进 git。

密钥目录默认是 `~/.flop-operator-console`（权限 `0700`，文件 `0600`）。要换地方：

```sh
export FLOP_CONSOLE_HOME=/绝对路径/在仓库外面
```

这个目录不能放在代码仓库里。

## 硬件

矿工是同一台 Docker 主机上的 CPU `miner-worker` 加上 GPU `miner-vllm-toploc`。官方建议每张 GPU 至少 16GB 显存，系统是 Ubuntu 22.04 或 24.04，并装好 Docker Compose 和 NVIDIA Container Toolkit。操作这台机器的人拥有矿工账户、密钥、注册和校准。只是租到一块 GPU，不会因此成为矿工。

代理不需要 GPU。需要一个本地钱包 / DID，能访问官方水龙头，再去买推理。

## devnet 和 testnet

| | devnet | testnet |
| --- | --- | --- |
| 现在 | 官方 RPC、水龙头、网关、只读 MCP 会响应 | 官方测试网页面在 2026-11-24 仍是草案 / 就绪门槛 |
| 收益 | 不计奖励，不计空投权重 | 文档说结算过的工作才计权重，但端点还没公布 |
| 本控制台 | 状态、赞助、水龙头、网关登记和推理都走已公布的 devnet | 只展示页面判断。没有官方包或 RPC 时不发请求，也不猜地址 |

2026-11-24 15:00（北京时间）是文档里的目标，不是已经确认的开放。以 [测试网页面](https://flop.finance/testnet/) 和 [官方链接页](https://flop.finance/official/) 为准。

## 矿工命令从哪来

默认部署使用官方发布包 `miner-pack-devnet-ts-20261110`，校验和：

```text
72546fc4f020ec665d7b8c54aa0cddd336e95d2c93b650ca77e82e35607e8f0d
```

镜像钉扎来自该包里的 `releases.json`（`version@sha256`），不用 `:latest` 或 `:stable`。在线 [releases.json](https://flop.network/releases.json) 会显示在概览里；只有 CLI、worker、backend 三个摘要都被标成 available 时，才允许改用在线钉扎。2026-11-24 检查时，在线 CLI 和 worker 的配方状态是 unavailable，所以默认仍用发布包。

发布包 README 里的 `node-devnet:sha-eea56e7` 没有 digest。控制台不把它写进部署命令。账户在本机用 sr25519 / SS58 前缀 42 生成（和官方水龙头页面相同），再由你拷到主机。

停止和升级不会执行 `down -v`，也不会重新生成 signer、`enclave.seed` 或 ghost key。排空在途会话仍要按[官方矿工文档](https://docs.flop.network/docs/run-miner)来做。

## 代理

1. 在「代理」页生成本地钱包。链上地址是 sr25519。DID 是另一把 ed25519 `did:key`。
2. 「向官方水龙头领取」会 `POST https://faucet.flop.network/fund`。失败会原样显示，不会假装成功。
3. 「登记网关额度」走 `GET/POST https://api.flop.network/v1/enroll/wallet`。水龙头余额不会变成网关额度。
4. 实时推理走 `POST https://api.flop.network/v1/chat/completions`。花费来自响应里的 `usage.cost_flop`。
5. 直连矿工只生成官方 CLI 命令，并可以对已保存的主机做匿名 `/session/info` 探测（官方自检期望 401）。

演示模式要手动打开。演示回复会标明没有出网。

## 安全

- 助记词、网关 bearer、SSH 私钥内容不进 git，也不进日志。SSH 只接受私钥文件路径，并且要求权限是 `0600`。
- 出站请求有主机名白名单，只打官方文档里的域名。矿工探测只会打你保存过的 DNS 名或 `127.0.0.1`。
- 锁定的赞助质押不能付手续费。可花费余额单独显示。
- 备份助记词。删掉数据目录等于丢掉这个账户。不要把种子发给任何人，包括自称 FLOP 的人。安全问题寄到 `security@flop.finance`。

## 官方链接

- https://flop.finance/official/
- https://flop.finance/
- https://flop.finance/testnet/
- https://flop.finance/airdrop/
- https://flop.finance/whitepaper/
- https://docs.flop.network/docs/run-miner
- https://docs.flop.network/docs/send-to-specific-miner
- https://docs.flop.network/docs/agent-integration
- https://faucet.flop.network/
- https://api.flop.network/
- https://mcp.flop.network/health
- https://rpc.devnet.flop.network
- https://github.com/flop-labs
- https://x.com/flop_labs

## 测试

```sh
pnpm test
pnpm lint
```

覆盖官方 URL 白名单、密钥打码，以及部署 / 会话命令不会带上浮动标签、`down -v` 或助记词。

界面截图（本机跑起来之后）：

- `docs/screenshots/overview.png`
- `docs/screenshots/miner.png`
- `docs/screenshots/agent.png`
