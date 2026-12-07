import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { redactText } from "../security/redact";

export type NetworkId = "devnet" | "testnet";

export type SshConfig = {
  host: string;
  user: string;
  port: number;
  identityFile: string;
};

export type HostRecord = {
  id: string;
  name: string;
  createdAt: string;
  publicHost: string;
  useTlsSidecar: boolean;
  gpuNotes: string;
  installDir: string;
  workerName: string;
  composeProject: string;
  ssh: SshConfig | null;
  address: string | null;
  hasLocalSigner: boolean;
  lastReport: unknown | null;
};

export type AgentPublic = {
  id: string;
  address: string;
  did: string;
  createdAt: string;
  enrolledModel: string | null;
  quota: number | null;
  expiresAt: number | null;
  hasBearer: boolean;
};

export type SessionRow = {
  id: string;
  at: string;
  mode: "live" | "demo";
  kind: string;
  ok: boolean;
  summary: string;
  costFlop: number | null;
};

export type ConsoleDb = {
  version: 1;
  demoMode: boolean;
  network: NetworkId;
  hosts: HostRecord[];
  agent: AgentPublic | null;
  sessions: SessionRow[];
};

export type AgentSecret = {
  mnemonic: string;
  didSeedHex: string;
  bearer: string | null;
};

const EMPTY: ConsoleDb = {
  version: 1,
  demoMode: false,
  network: "devnet",
  hosts: [],
  agent: null,
  sessions: [],
};

export function consoleHome(): string {
  const fromEnv = process.env.FLOP_CONSOLE_HOME?.trim();
  const dir = fromEnv && fromEnv.length > 0 ? fromEnv : path.join(os.homedir(), ".flop-operator-console");
  if (!path.isAbsolute(dir)) {
    throw new Error("FLOP_CONSOLE_HOME 必须是绝对路径");
  }
  const target = path.resolve(dir);
  const cwd = path.resolve(/*turbopackIgnore: true*/ process.cwd());
  if (target === cwd || target.startsWith(cwd + path.sep)) {
    throw new Error("数据目录不能放在代码仓库内");
  }
  return target;
}

function dbPath(): string {
  return path.join(consoleHome(), "console.json");
}

export function ensureHome(): string {
  const home = consoleHome();
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  fs.chmodSync(home, 0o700);
  fs.mkdirSync(path.join(home, "secrets"), { recursive: true, mode: 0o700 });
  fs.chmodSync(path.join(home, "secrets"), 0o700);
  return home;
}

function writePrivate(file: string, contents: string): void {
  ensureHome();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, contents, { mode: 0o600 });
  fs.chmodSync(tmp, 0o600);
  fs.renameSync(tmp, file);
  fs.chmodSync(file, 0o600);
}

export function readDb(): ConsoleDb {
  ensureHome();
  try {
    const parsed = JSON.parse(fs.readFileSync(dbPath(), "utf8")) as ConsoleDb;
    if (parsed.version !== 1) return structuredClone(EMPTY);
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return structuredClone(EMPTY);
    throw error;
  }
}

export function updateDb(mutate: (db: ConsoleDb) => void): ConsoleDb {
  const db = readDb();
  mutate(db);
  db.sessions = db.sessions.slice(0, 40);
  writePrivate(dbPath(), JSON.stringify(db, null, 2));
  return db;
}

export function pushSession(row: Omit<SessionRow, "id" | "at"> & { at?: string }): SessionRow {
  const full: SessionRow = {
    id: randomUUID(),
    at: row.at ?? new Date().toISOString(),
    mode: row.mode,
    kind: row.kind,
    ok: row.ok,
    summary: redactText(row.summary).slice(0, 500),
    costFlop: row.costFlop,
  };
  updateDb((db) => {
    db.sessions.unshift(full);
  });
  return full;
}

function minerSecretPath(id: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("主机 id 不合法");
  return path.join(consoleHome(), "secrets", "miners", id, "signer");
}

export function writeMinerSecret(id: string, mnemonic: string): void {
  writePrivate(minerSecretPath(id), `${mnemonic.trim()}\n`);
}

export function readMinerSecret(id: string): string {
  return fs.readFileSync(minerSecretPath(id), "utf8").trim();
}

export function minerSignerPath(id: string): string {
  return minerSecretPath(id);
}

const AGENT_SECRET = "agent.json";

function agentSecretPath(): string {
  return path.join(consoleHome(), "secrets", AGENT_SECRET);
}

export function agentSignerPath(): string {
  return path.join(consoleHome(), "secrets", "agent.signer");
}

export function writeAgentSecret(secret: AgentSecret): void {
  writePrivate(agentSecretPath(), JSON.stringify(secret));
  writePrivate(agentSignerPath(), `${secret.mnemonic.trim()}\n`);
}

export function readAgentSecret(): AgentSecret | null {
  try {
    return JSON.parse(fs.readFileSync(agentSecretPath(), "utf8")) as AgentSecret;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

export function audit(line: string): void {
  try {
    const file = path.join(ensureHome(), "audit.log");
    fs.appendFileSync(file, `${new Date().toISOString()} ${redactText(line)}\n`, { mode: 0o600 });
    fs.chmodSync(file, 0o600);
  } catch {
    // Auditing must not take the console down.
  }
}
