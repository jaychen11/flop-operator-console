import { spawn } from "node:child_process";
import fs from "node:fs";
import { assertSshTarget } from "../security/allowlist";
import { redactText } from "../security/redact";
import type { SshConfig } from "../store/db";

export async function runSsh(ssh: SshConfig, remoteCommand: string, timeoutMs = 20000): Promise<{ ok: boolean; output: string }> {
  const target = assertSshTarget(ssh);
  if (!fs.existsSync(target.identityFile)) {
    return { ok: false, output: "找不到 SSH 私钥文件。控制台不会接收粘贴进来的私钥内容。" };
  }
  const mode = fs.statSync(target.identityFile).mode & 0o077;
  if (mode !== 0) {
    return { ok: false, output: "SSH 私钥对同组或其他用户可读。请先 chmod 600，再重试。" };
  }
  if (remoteCommand.trim().length === 0) {
    return { ok: false, output: "空命令" };
  }
  if (/(mnemonic|secretPhrase|seed phrase)\s*[:=]/i.test(remoteCommand)) {
    return { ok: false, output: "命令里像是夹带了助记词，已拒绝执行。" };
  }
  const args = [
    "-o",
    "BatchMode=yes",
    "-o",
    "StrictHostKeyChecking=accept-new",
    "-o",
    "ConnectTimeout=8",
    "-p",
    String(target.port),
    "-i",
    target.identityFile,
    `${target.user}@${target.host}`,
    remoteCommand,
  ];
  return new Promise((resolve) => {
    const child = spawn("ssh", args.slice(0, -1).concat("bash", "-s"), { stdio: ["pipe", "pipe", "pipe"] });
    child.stdin.write(remoteCommand);
    child.stdin.end();
    let output = "";
    const take = (chunk: Buffer) => {
      if (output.length < 48_000) output += chunk.toString("utf8");
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
    }, timeoutMs);
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ ok: false, output: redactText(error.message) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, output: redactText(output).slice(0, 48_000) });
    });
  });
}
