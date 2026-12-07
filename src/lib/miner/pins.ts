import { PACK_IMAGES } from "../official/constants";

const PIN =
  /^ghcr\.io\/flop-labs\/flop-core\/[a-z0-9-]+:v\d+\.\d+\.\d+@sha256:[a-f0-9]{64}$/;

export type ImagePins = {
  cli: string;
  worker: string;
  backend: string;
};

export function assertDigestPin(ref: string, label: string): string {
  if (/:(latest|stable)(@|$)/.test(ref)) {
    throw new Error(`${label} 使用了浮动标签，已拒绝`);
  }
  if (!PIN.test(ref)) {
    throw new Error(`${label} 不是 ghcr.io version@sha256 钉扎`);
  }
  return ref;
}

export function packPins(): ImagePins {
  return {
    cli: assertDigestPin(PACK_IMAGES.cli, "CLI"),
    worker: assertDigestPin(PACK_IMAGES.worker, "miner-worker"),
    backend: assertDigestPin(PACK_IMAGES.backend, "miner-vllm-toploc"),
  };
}

export type LiveComponent = {
  latest?: string;
  image?: string;
};

export type LiveReleases = {
  cli?: LiveComponent;
  "miner-worker"?: LiveComponent;
  "miner-vllm-toploc"?: LiveComponent;
  models?: Record<string, { name?: string }>;
  build_recipes?: Record<string, { status?: string; image?: string }>;
};

export function recipeStatus(live: LiveReleases, image: string | undefined): string | null {
  if (!image) return null;
  const digest = image.split("@")[1];
  if (!digest) return null;
  for (const [key, recipe] of Object.entries(live.build_recipes ?? {})) {
    if (key.endsWith(`@${digest}`) || recipe.image === image) {
      return recipe.status ?? "unknown";
    }
  }
  return null;
}

/** Live pins are usable only when every image is digest-pinned and marked available. */
export function livePinsIfAvailable(live: LiveReleases): ImagePins | null {
  const cli = live.cli?.image;
  const worker = live["miner-worker"]?.image;
  const backend = live["miner-vllm-toploc"]?.image;
  if (!cli || !worker || !backend) return null;
  try {
    assertDigestPin(cli, "live CLI");
    assertDigestPin(worker, "live worker");
    assertDigestPin(backend, "live backend");
  } catch {
    return null;
  }
  if (recipeStatus(live, cli) !== "available") return null;
  if (recipeStatus(live, worker) !== "available") return null;
  if (recipeStatus(live, backend) !== "available") return null;
  return { cli, worker, backend };
}
