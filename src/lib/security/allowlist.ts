/** Hosts this process may contact. Exact match only — suffixes are not trusted. */
export const OFFICIAL_HTTPS_HOSTS = new Set([
  "flop.finance",
  "ask.flop.finance",
  "docs.flop.network",
  "flop.network",
  "api.flop.network",
  "mcp.flop.network",
  "faucet.flop.network",
  "rpc.devnet.flop.network",
  "mailbox.devnet.flop.network",
  "explorer.devnet.flop.network",
]);

const LINK_HOSTS = new Set([
  ...OFFICIAL_HTTPS_HOSTS,
  "github.com",
  "x.com",
  "www.youtube.com",
  "www.tiktok.com",
]);

export class AllowlistError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AllowlistError";
  }
}

function parseUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new AllowlistError("不是合法 URL");
  }
  if (url.username || url.password) {
    throw new AllowlistError("URL 不能带用户信息");
  }
  if (url.hostname !== url.hostname.toLowerCase() || url.hostname.endsWith(".")) {
    throw new AllowlistError("主机名必须是小写且不能带末尾点");
  }
  return url;
}

export function assertOfficialHttpUrl(input: string): URL {
  const url = parseUrl(input);
  if (url.protocol !== "https:") {
    throw new AllowlistError("官方地址只允许 https");
  }
  if (!OFFICIAL_HTTPS_HOSTS.has(url.hostname)) {
    throw new AllowlistError(`拒绝非官方主机: ${url.hostname}`);
  }
  return url;
}

export function assertOfficialLink(input: string): URL {
  if (input.startsWith("mailto:")) {
    const address = input.slice("mailto:".length);
    if (address !== "security@flop.finance") {
      throw new AllowlistError("只允许官方安全邮箱");
    }
    return new URL(input);
  }
  const url = parseUrl(input);
  if (url.protocol !== "https:") {
    throw new AllowlistError("官方链接只允许 https");
  }
  if (!LINK_HOSTS.has(url.hostname)) {
    throw new AllowlistError(`拒绝非官方链接主机: ${url.hostname}`);
  }
  return url;
}

export function isLoopbackHost(hostname: string): boolean {
  return hostname === "127.0.0.1" || hostname === "localhost" || hostname === "[::1]" || hostname === "::1";
}

const DNS_NAME =
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function assertPublicDnsName(host: string): string {
  const name = host.trim().toLowerCase();
  if (!DNS_NAME.test(name)) {
    throw new AllowlistError("公开会话主机必须是 DNS 名，不能带协议、端口或路径");
  }
  if (name.endsWith(".ts.net")) {
    throw new AllowlistError("官方安装器拒绝 *.ts.net");
  }
  if (OFFICIAL_HTTPS_HOSTS.has(name) || LINK_HOSTS.has(name)) {
    throw new AllowlistError("矿工会话主机不能填官方 FLOP 域名");
  }
  return name;
}

const INSTALL_DIR = /^\/opt\/flop-miner(?:\/[A-Za-z0-9._-]+)*$/;

export function assertInstallDir(dir: string): string {
  if (!INSTALL_DIR.test(dir) || dir.includes("..")) {
    throw new AllowlistError("安装目录只允许 /opt/flop-miner 及其子目录");
  }
  return dir;
}

export function assertOperatorSessionUrl(input: string, allowedHosts: readonly string[]): URL {
  const url = parseUrl(input);
  const allowed = new Set(allowedHosts.map((host) => host.toLowerCase()));
  if (isLoopbackHost(url.hostname)) {
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new AllowlistError("本机会话只允许 http 或 https");
    }
  } else if (url.protocol !== "https:") {
    throw new AllowlistError("公网矿工端点必须是 https");
  }
  if (!isLoopbackHost(url.hostname) && !allowed.has(url.hostname)) {
    throw new AllowlistError("会话探测只发往已保存的矿工主机");
  }
  if (OFFICIAL_HTTPS_HOSTS.has(url.hostname)) {
    throw new AllowlistError("不会把矿工探测发到官方域名");
  }
  const path = url.pathname.replace(/\/$/, "") || "/";
  if (path !== "/session/info" && path !== "/session/info-proof") {
    throw new AllowlistError("矿工探测只允许 /session/info");
  }
  if (url.search || url.hash) {
    throw new AllowlistError("矿工探测不能带查询串");
  }
  return url;
}

const SSH_HOST =
  /^(?:(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}|(?:\d{1,3}\.){3}\d{1,3})$/;
const SSH_USER = /^[a-z_][a-z0-9_-]{0,31}$/;

export function assertSshTarget(input: { host: string; user: string; port: number; identityFile: string }): {
  host: string;
  user: string;
  port: number;
  identityFile: string;
} {
  const host = input.host.trim().toLowerCase();
  if (!SSH_HOST.test(host)) {
    throw new AllowlistError("SSH 主机只允许域名或 IPv4");
  }
  if (!SSH_USER.test(input.user)) {
    throw new AllowlistError("SSH 用户名不合法");
  }
  if (!Number.isInteger(input.port) || input.port < 1 || input.port > 65535) {
    throw new AllowlistError("SSH 端口不合法");
  }
  if (!input.identityFile.startsWith("/") || input.identityFile.includes("..") || /[\s'"`$;&|<>]/.test(input.identityFile)) {
    throw new AllowlistError("SSH 私钥必须是绝对路径");
  }
  return { host, user: input.user, port: input.port, identityFile: input.identityFile };
}

export function assertSafeLocalPath(filePath: string): string {
  if (!filePath.startsWith("/") || filePath.includes("..") || /[\s'"`$;&|<>\n]/.test(filePath)) {
    throw new AllowlistError("本地文件路径不合法");
  }
  return filePath;
}
