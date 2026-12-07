import { DEFAULT_MODEL, DEVNET, PACK, PACK_DA_URL } from "../official/constants";
import { assertInstallDir, assertPublicDnsName, assertSafeLocalPath, assertSshTarget } from "../security/allowlist";
import { assertDigestPin, packPins, type ImagePins } from "./pins";

export type MinerHostPlanInput = {
  installDir: string;
  publicHost: string;
  useTlsSidecar: boolean;
  workerName: string;
  composeProject: string;
  pins?: ImagePins;
};

export type CommandStep = {
  id: string;
  title: string;
  detail: string;
  command: string;
};

export type MinerPlan = {
  pins: ImagePins;
  envFile: string;
  steps: CommandStep[];
  operations: {
    start: string;
    stop: string;
    upgrade: string;
    status: string;
    anonymousProbe: string;
  };
  warnings: string[];
};

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,40}[a-z0-9])?$/;

export function slugifyHostName(name: string): string {
  const slug = name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return slug || "miner";
}

function composeFiles(useTls: boolean): string {
  const files = ["-f docker-compose.miner.yml", "-f docker-compose.backend.yml"];
  if (useTls) files.push("-f docker-compose.tls.yml");
  return files.join(" ");
}

function compose(installDir: string, useTls: boolean, args: string): string {
  return `cd ${installDir}\nsudo docker compose --env-file miner.env ${composeFiles(useTls)} ${args}`;
}

export function buildMinerPlan(input: MinerHostPlanInput): MinerPlan {
  const installDir = assertInstallDir(input.installDir);
  const publicHost = assertPublicDnsName(input.publicHost);
  if (!SLUG.test(input.workerName) || !SLUG.test(input.composeProject)) {
    throw new Error("worker 名和 compose 项目名只允许小写字母、数字和短横线");
  }
  const pins = input.pins ?? packPins();
  assertDigestPin(pins.cli, "CLI");
  assertDigestPin(pins.worker, "worker");
  assertDigestPin(pins.backend, "backend");

  const envFile = [
    `COMPOSE_PROJECT_NAME=${input.composeProject}`,
    `WORKER_NAME=${input.workerName}`,
    `FLOP_CLI=${pins.cli}`,
    `FLOP_WORKER_IMAGE=${pins.worker}`,
    `FLOP_BACKEND_IMAGE=${pins.backend}`,
    `FLOP_RPC=${DEVNET.rpcWs}`,
    `MINER_SIGNER_FILE=${installDir}/signer`,
    `MINER_ENCLAVE_KEY_FILE=${installDir}/session-keys/enclave.seed`,
    `MODEL_NAME=${DEFAULT_MODEL.name}`,
    `OPENROUTER_MODEL_SLUG=${DEFAULT_MODEL.slug}`,
    `MODEL_HASH=${DEFAULT_MODEL.hash}`,
    `MODEL_CHECKPOINT_DIR=${installDir}/models/qwen2.5-0.5b-instruct`,
    "MODEL_PRECISION=BF16",
    "TOPLOC_PRECISION=bf16",
    "DECODE_POLICY=",
    "DECODE_POLICY_HASH=",
    "OPENAI_BASE_URL=http://backend:8000/v1",
    "INFERENCE_API_KEY=",
    "SESSION_BIND_IP=127.0.0.1",
    "SESSION_HOST_PORT=8645",
    `SESSION_PUBLIC_HOST=${publicHost}`,
    "SESSION_AUTH_TOKEN=",
    `DA_URL=${PACK_DA_URL}`,
    `GHOST_MAILBOX_URL=${DEVNET.mailbox}`,
    "GHOST_KEY_FILE=/data/ghost-x25519.json",
    "",
  ].join("\n");

  const download = [
    "set -euo pipefail",
    `B=${PACK.baseUrl}`,
    "cd /tmp",
    `curl -fLO "$B/${PACK.archive}"`,
    'curl -fLO "$B/README.md"',
    `echo "${PACK.sha256}  ${PACK.archive}" | sha256sum -c -`,
    `sudo mkdir -p ${installDir}`,
    `sudo tar xzf ${PACK.archive} -C ${installDir} --strip-components=1`,
  ].join("\n");

  const configure = [
    "set -euo pipefail",
    `cd ${installDir}`,
    `sudo ./fetch-model.sh ${DEFAULT_MODEL.name} ${DEFAULT_MODEL.revision} ${installDir}/models/qwen2.5-0.5b-instruct`,
    "sudo install -d -o root -g root -m 700 session-keys",
    "sudo sh -c 'umask 077; set -C; test ! -e session-keys/enclave.seed && openssl rand -hex 32 > session-keys/enclave.seed'",
    "sudo cp miner.env.example miner.env",
    "sudo chmod 600 miner.env",
    `sudo tee miner.env >/dev/null <<'EOF'\n${envFile}EOF`,
    "sudo sed -i \\",
    '  -e "s/^INFERENCE_API_KEY=.*/INFERENCE_API_KEY=$(openssl rand -hex 32)/" \\',
    '  -e "s/^SESSION_AUTH_TOKEN=.*/SESSION_AUTH_TOKEN=$(openssl rand -hex 32)/" \\',
    "  miner.env",
    "sudo ./decode-policy.sh miner.env",
  ].join("\n");

  const start = [
    compose(installDir, input.useTlsSidecar, "pull"),
    compose(installDir, input.useTlsSidecar, "up -d"),
  ].join("\n");

  const steps: CommandStep[] = [
    {
      id: "download",
      title: "下载并校验官方发布包",
      detail: "校验和来自官方 run-miner 文档。校验失败就停止，不要改用别的镜像。",
      command: download,
    },
    {
      id: "configure",
      title: "拉模型、写 env、解析 decode policy",
      detail:
        "INFERENCE_API_KEY 和 SESSION_AUTH_TOKEN 在矿工主机上用 openssl 生成，不会经过这个控制台。enclave.seed 已存在时不会覆盖。DECODE_POLICY 留给官方 decode-policy.sh 填写。",
      command: configure,
    },
    {
      id: "sponsor",
      title: "赞助注册",
      detail:
        "在矿工主机上执行。赞助会注册账户。不要先自己 miner register。先看水龙头 /limits：status 不是 open 时，无 grant 的请求会被拒绝。锁定的赞助质押不能付手续费。",
      command: [
        `cd ${installDir}`,
        "curl -fsS https://faucet.flop.network/limits",
        `sudo env FLOP_CLI='${pins.cli}' SPONSOR_URL=https://faucet.flop.network FLOP_RPC=${DEVNET.rpcWs} ./sponsor.sh`,
      ].join("\n"),
    },
    {
      id: "start",
      title: "启动（保留已有卷和密钥）",
      detail: input.useTlsSidecar
        ? "包含官方 tls sidecar。会话端口留在 127.0.0.1:8645。"
        : "你选择了自建隧道，因此不加入 docker-compose.tls.yml。隧道应指向 127.0.0.1:8645。",
      command: start,
    },
  ];

  return {
    pins,
    envFile,
    steps,
    operations: {
      start,
      stop: [
        "# 只停止容器。不要 down -v，不要删除 signer、enclave.seed 或 worker-data。",
        compose(installDir, input.useTlsSidecar, "stop"),
      ].join("\n"),
      upgrade: [
        "# 升级前按官方说明排空：暂停新匹配，等已签名的子任务完成并核对。",
        "# 保留账户、signer、session/ghost 密钥和 worker-data。不要重新生成密钥。",
        compose(installDir, input.useTlsSidecar, "pull"),
        compose(installDir, input.useTlsSidecar, "up -d"),
        `cd ${installDir}`,
        "sudo ./self-check.sh --json" + (input.useTlsSidecar ? "" : " --no-tls"),
      ].join("\n"),
      status: [
        compose(installDir, input.useTlsSidecar, "ps"),
        "nvidia-smi -L || true",
        `cd ${installDir}`,
        "sudo ./self-check.sh --json" + (input.useTlsSidecar ? "" : " --no-tls"),
      ].join("\n"),
      anonymousProbe: `curl -sS -o /dev/null -w '%{http_code}\\n' https://${publicHost}/session/info`,
    },
    warnings: [
      "devnet 不计奖励，也不计空投权重。",
      "操作 GPU 主机的人拥有矿工账户、密钥、注册和校准。只是租到 GPU 不会成为矿工。",
      "建议每张 GPU 16GB 以上显存。官方校验过的服务演练用过 A40 与 Qwen2.5-0.5B-Instruct。",
      "发布包 README 里的 node-devnet:sha-eea56e7 没有 digest。本控制台不把它写进部署命令。",
      "miner.env.example 里的 :stable 是浮动标签。这里写入的是发布包 releases.json 的 version@sha256。",
    ],
  };
}

export function buildSignerCopyCommand(input: {
  localSignerPath: string;
  installDir: string;
  ssh: { host: string; user: string; port: number; identityFile: string };
}): string {
  const localSignerPath = assertSafeLocalPath(input.localSignerPath);
  const installDir = assertInstallDir(input.installDir);
  const ssh = assertSshTarget(input.ssh);
  return [
    "# 在操作者本机执行。种子只存在于本地文件，不会出现在这条命令里。",
    `scp -P ${ssh.port} -i ${ssh.identityFile} ${localSignerPath} ${ssh.user}@${ssh.host}:/tmp/flop-miner-signer`,
    `ssh -p ${ssh.port} -i ${ssh.identityFile} ${ssh.user}@${ssh.host} 'sudo install -o root -g root -m 600 /tmp/flop-miner-signer ${installDir}/signer && rm -f /tmp/flop-miner-signer'`,
  ].join("\n");
}

export function keystoreImportCommand(input: { signerPath: string; keystoreDir: string; pins: ImagePins }): string {
  const signerPath = assertSafeLocalPath(input.signerPath);
  const keystoreDir = assertSafeLocalPath(input.keystoreDir);
  assertDigestPin(input.pins.cli, "CLI");
  return [
    "read -r -s -p 'Keystore password: ' FLOP_KEY_PASSWORD && export FLOP_KEY_PASSWORD && echo",
    `MINER_SECRET="$(cat ${signerPath})"`,
    `docker run --rm --network host -e MINER_SECRET -e FLOP_KEY_PASSWORD -v ${keystoreDir}:/work ${input.pins.cli} \\`,
    "  keys import --type sr25519 --secret-env MINER_SECRET --out /work/agent.json --password-env FLOP_KEY_PASSWORD",
    "unset MINER_SECRET FLOP_KEY_PASSWORD",
  ].join("\n");
}

export function directSessionCommand(input: {
  keystoreDir: string;
  minerAddress: string;
  endpoint: string;
  pins: ImagePins;
}): string {
  const keystoreDir = assertSafeLocalPath(input.keystoreDir);
  if (!/^5[1-9A-HJ-NP-Za-km-z]{46,48}$/.test(input.minerAddress)) {
    throw new Error("矿工地址看起来不是 SS58");
  }
  let endpoint: URL;
  try {
    endpoint = new URL(input.endpoint);
  } catch {
    throw new Error("端点不是 URL");
  }
  if (endpoint.protocol !== "https:" && endpoint.hostname !== "127.0.0.1" && endpoint.hostname !== "localhost") {
    throw new Error("直连端点必须是 https，或本机 http");
  }
  assertDigestPin(input.pins.cli, "CLI");
  return [
    "read -r -s -p 'Keystore password: ' FLOP_KEY_PASSWORD && export FLOP_KEY_PASSWORD && echo",
    `docker run --rm --network host -e FLOP_KEY_PASSWORD -v ${keystoreDir}:/work ${input.pins.cli} \\`,
    "  --network devnet --rpc wss://rpc.devnet.flop.network \\",
    "  --keystore /work/agent.json --password-env FLOP_KEY_PASSWORD session run \\",
    `  --miner '${input.minerAddress}' --model ${DEFAULT_MODEL.slug} \\`,
    "  --prompt 'Say hello.' --max-flop 0.01 --via auto \\",
    `  --endpoint '${endpoint.origin}' --json`,
    "unset FLOP_KEY_PASSWORD",
  ].join("\n");
}
