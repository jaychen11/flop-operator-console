"use client";

import { useEffect, useState } from "react";
import { OFFICIAL_LINKS } from "@/lib/official/constants";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type Probe = { id: string; label: string; ok: boolean; status: number | null; summary: string };
type Status = {
  ok: boolean;
  error?: string;
  checkedAt?: string;
  network?: string;
  demoMode?: boolean;
  probes?: Probe[];
  genesis?: { faucet: string | null; rpc: string | null; match: boolean | null };
  faucet?: { status: string | null; ready: boolean | null; minerSponsor: string | null; automaticOpen: boolean | null };
  gatewayModels?: { id: string; hash: string | null }[];
  releases?: {
    liveCli: string | null;
    liveWorker: string | null;
    liveBackend: string | null;
    cliStatus: string | null;
    workerStatus: string | null;
    backendStatus: string | null;
    livePinsUsable: boolean;
  };
  pack?: { id: string; sha256: string; images: { cli: string; worker: string; backend: string } };
  testnet?: { page: string; available: boolean; note: string };
};

export function Overview() {
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/status", { cache: "no-store" });
      const data = (await response.json()) as Status;
      if (!response.ok) throw new Error(data.error || "状态接口失败");
      setStatus(data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "状态接口失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className="space-y-4">
      <Alert>
        <AlertTitle>先看这三件事</AlertTitle>
        <AlertDescription>
          <p>没有已上线、可交易、可申领的主网 FLOP。任何让你购买、铸造或领取主网 FLOP 的页面都不是官方发布。</p>
          <p className="mt-2">devnet 上的测试币没有价值，也不计空投权重。锁定的赞助质押不能付手续费，可花费余额是另一笔账。</p>
          <p className="mt-2">FLOP 不会向你要助记词。这个控制台也不会把种子发到官方域名以外的地方。</p>
        </AlertDescription>
      </Alert>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-medium">网络状态</h2>
        <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? "正在询问官方端点…" : "重新检查"}
        </Button>
      </div>
      {error ? (
        <Alert variant="destructive">
          <AlertTitle>状态没有取到</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {!status && loading ? <p className="text-sm text-muted-foreground">正在连接 faucet、RPC、网关和文档页。</p> : null}

      {status ? (
        <>
          <p className="text-xs text-muted-foreground">检查时间 {status.checkedAt}。下面的结果来自当次请求，不是缓存的“成功”。</p>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>devnet</CardTitle>
                <CardDescription>官方文档里正在运行、且不计奖励的网络。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  Genesis 一致：{" "}
                  <Badge variant={status.genesis?.match ? "secondary" : "destructive"}>
                    {status.genesis?.match === null ? "未知" : status.genesis?.match ? "水龙头与 RPC 相同" : "不一致，不要签名"}
                  </Badge>
                </p>
                <p className="break-all text-xs text-muted-foreground">水龙头 {status.genesis?.faucet || "—"}</p>
                <p className="break-all text-xs text-muted-foreground">RPC {status.genesis?.rpc || "—"}</p>
                <p>水龙头发放：{status.faucet?.status || "未知"}；ready：{String(status.faucet?.ready)}</p>
                <p>
                  矿工赞助：{status.faucet?.minerSponsor || "未知"}
                  {status.faucet?.automaticOpen === false ? "（自动通道当前不是 open）" : ""}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>testnet</CardTitle>
                <CardDescription>以官方页面为准，不猜测端点。</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <Badge variant={status.testnet?.available ? "default" : "outline"}>
                  {status.testnet?.available ? "可用" : "不可用"}
                </Badge>
                <p>页面判断：{status.testnet?.page}</p>
                <p>{status.testnet?.note}</p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>镜像钉扎</CardTitle>
              <CardDescription>
                部署默认使用已校验发布包 {status.pack?.id}。在线摘要只有在 CLI、worker、backend 都标记 available 时才允许替换。
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs break-all">
              <p>发布包 CLI {status.pack?.images.cli}</p>
              <p>发布包 worker {status.pack?.images.worker}</p>
              <p>发布包 backend {status.pack?.images.backend}</p>
              <p className="pt-2">在线 CLI {status.releases?.liveCli || "—"}（{status.releases?.cliStatus || "无配方状态"}）</p>
              <p>在线 worker {status.releases?.liveWorker || "—"}（{status.releases?.workerStatus || "无配方状态"}）</p>
              <p>在线 backend {status.releases?.liveBackend || "—"}（{status.releases?.backendStatus || "无配方状态"}）</p>
              <p className="text-sm text-foreground">
                在线钉扎可用于部署：{status.releases?.livePinsUsable ? "是" : "否，继续用发布包"}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>这次探测</CardTitle>
              <CardDescription>网关模型目录不等于已经有矿工在接单。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {status.probes?.map((probe) => (
                <details key={probe.id} className="rounded-lg border px-3 py-2">
                  <summary className="cursor-pointer text-sm">
                    <Badge variant={probe.ok ? "secondary" : "destructive"} className="mr-2">
                      {probe.ok ? "通" : "失败"}
                    </Badge>
                    {probe.label}
                    {probe.status ? ` · HTTP ${probe.status}` : ""}
                  </summary>
                  <p className="mt-2 text-xs break-all text-muted-foreground">{probe.summary}</p>
                </details>
              ))}
              {status.gatewayModels && status.gatewayModels.length > 0 ? (
                <ul className="text-sm">
                  {status.gatewayModels.map((model) => (
                    <li key={model.id} className="break-all">
                      {model.id}
                      <span className="text-muted-foreground"> {model.hash}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">这次没有列出网关模型。</p>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>官方链接</CardTitle>
          <CardDescription>只放 2026-11-24 核对过的地址。黄皮书从官方链接页进入，这里不猜路径。</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {OFFICIAL_LINKS.map((link) => (
            <a key={link.href} className="text-sm underline underline-offset-4" href={link.href}>
              {link.label}
            </a>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
