import assert from "node:assert/strict";
import test from "node:test";
import { PACK } from "../official/constants";
import { buildMinerPlan, buildSignerCopyCommand, directSessionCommand, keystoreImportCommand } from "./commands";
import { livePinsIfAvailable } from "./pins";

const PHRASE = "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about";

function plan() {
  return buildMinerPlan({
    installDir: "/opt/flop-miner",
    publicHost: "miner.example.com",
    useTlsSidecar: true,
    workerName: "devnet-ts-miner",
    composeProject: "flop-miner",
  });
}

test("deploy commands use pack digest pins and the published checksum", () => {
  const built = plan();
  const blob = [...built.steps.map((step) => step.command), ...Object.values(built.operations), built.envFile].join("\n");
  assert.match(blob, new RegExp(PACK.sha256));
  assert.match(blob, /@sha256:[a-f0-9]{64}/);
  assert.doesNotMatch(blob, /:stable\b/);
  assert.doesNotMatch(blob, /:latest\b/);
  assert.equal(blob.includes(PHRASE), false);
  for (const command of [built.operations.stop, built.operations.upgrade, built.operations.start]) {
    const executable = command
      .split("\n")
      .filter((line) => !line.trim().startsWith("#"))
      .join("\n");
    assert.doesNotMatch(executable, /\bdown\b/);
    assert.doesNotMatch(executable, /--volumes/);
  }
  assert.match(built.operations.stop, /不要 down -v/);
  assert.match(built.operations.upgrade, /不要重新生成密钥/);
});

test("rejects shell metacharacters in the public host", () => {
  assert.throws(() =>
    buildMinerPlan({
      installDir: "/opt/flop-miner",
      publicHost: "miner.example.com;rm -rf /",
      useTlsSidecar: true,
      workerName: "devnet-ts-miner",
      composeProject: "flop-miner",
    }),
  );
});

test("signer copy and session commands do not embed the seed", () => {
  const copy = buildSignerCopyCommand({
    localSignerPath: "/var/lib/flop-operator/secrets/miners/signer",
    installDir: "/opt/flop-miner",
    ssh: { host: "10.1.2.3", user: "ubuntu", port: 22, identityFile: "/home/ubuntu/.ssh/id_ed25519" },
  });
  assert.equal(copy.includes(PHRASE), false);
  assert.match(copy, /install -o root -g root -m 600/);
  assert.doesNotMatch(copy, /down -v/);

  const run = directSessionCommand({
    keystoreDir: "/var/lib/flop-operator/secrets",
    minerAddress: "5DZsAQuavUAM7A6XvoTkDQgtQdRCMcALdUd6Bx4FSoFMF8ux",
    endpoint: "https://miner.example.com",
    pins: plan().pins,
  });
  const imported = keystoreImportCommand({
    signerPath: "/var/lib/flop-operator/secrets/agent.signer",
    keystoreDir: "/var/lib/flop-operator/secrets",
    pins: plan().pins,
  });
  assert.equal(run.includes(PHRASE), false);
  assert.equal(imported.includes(PHRASE), false);
  assert.match(run, /@sha256:/);
  assert.match(imported, /--secret-env MINER_SECRET/);
});

test("live releases pins are refused unless every digest is available", () => {
  assert.equal(
    livePinsIfAvailable({
      cli: { image: "ghcr.io/flop-labs/flop-core/cli:v0.1.455@sha256:bddf38047b88c9b699474e090a6edd8345a51f986154c3c70f6eb676afcd06f8" },
      "miner-worker": {
        image: "ghcr.io/flop-labs/flop-core/miner-worker:v0.1.418@sha256:1b3c8b617d6af333a75f2dd7796bc29b082c11875fc250007a639312a6fd672c",
      },
      "miner-vllm-toploc": {
        image: "ghcr.io/flop-labs/flop-core/miner-vllm-toploc:v0.1.239@sha256:9b6c6dfc4d77ac37583d28dbfdcb4fa96207ae95956c1e859b7d5e9eef6f7b9e",
      },
      build_recipes: {
        "ghcr.io/flop-labs/flop-core/cli@sha256:bddf38047b88c9b699474e090a6edd8345a51f986154c3c70f6eb676afcd06f8": {
          status: "unavailable",
        },
      },
    }),
    null,
  );
  assert.throws(() =>
    buildMinerPlan({
      installDir: "/opt/flop-miner",
      publicHost: "miner.example.com",
      useTlsSidecar: false,
      workerName: "devnet-ts-miner",
      composeProject: "flop-miner",
      pins: {
        cli: "ghcr.io/flop-labs/flop-core/cli:stable",
        worker: plan().pins.worker,
        backend: plan().pins.backend,
      },
    }),
  );
});
