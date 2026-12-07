"use client";

import { useEffect, useState } from "react";
import { CopyBlock } from "@/components/copy-block";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Agent = {
  address: string;
  did: string;
  enrolledModel: string | null;
  quota: number | null;
  expiresAt: number | null;
  hasBearer: boolean;
};

type Session = {
  id: string;
  at: string;
  mode: "live" | "demo";
  kind: string;
  ok: boolean;
  summary: string;
  costFlop: number | null;
};

async function readJson(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

export function AgentConsole() {
  const [agent, setAgent] = useState<Agent | null>(null);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [demoMode, setDemoMode] = useState(false);
  const [mnemonic, setMnemonic] = useState<string | null>(null);
  const [importPhrase, setImportPhrase] = useState("");
  const [prompt, setPrompt] = useState("用一句话说明 devnet 测试币没有主网价值。");
  const [miner, setMiner] = useState("");
  const [endpoint, setEndpoint] = useState("https://miner.example.com");
  const [direct, setDirect] = useState<{ importCommand: string; runCommand: string; note: string } | null>(null);
  const [balance, setBalance] = useState<string | null>(null);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const data = await readJson(await fetch("/api/agent", { cache: "no-store" }));
    setAgent((data.agent as Agent | null) ?? null);
    setSessions((data.sessions as Session[]) ?? []);
    setDemoMode(Boolean(data.demoMode));
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh().catch((caught: Error) => setError(caught.message)), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!agent) return;
    let cancel = false;
    void fetch("/api/agent/balance", { cache: "no-store" })
      .then((response) => response.json())
      .then((data: { flop?: { free: string; reserved: string; frozen: string } }) => {
        if (cancel || !data.flop) return;
        setBalance(`可花费 ${data.flop.free} · 预留 ${data.flop.reserved} · 冻结 ${data.flop.frozen}`);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [agent]);

  async function create(action: "create" | "import") {
    setBusy(true);
    setError(null);
    setMnemonic(null);
    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action, mnemonic: importPhrase }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(String(data.error || "没有创建钱包"));
      setMnemonic(String(data.mnemonic));
      setOutput(String(data.backup));
      setImportPhrase("");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "没有创建钱包");
    } finally {
      setBusy(false);
    }
  }

  async function call(url: string, init?: RequestInit) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(url, init);
      const data = await readJson(response);
      setOutput(JSON.stringify(data, null, 2));
      if (!response.ok && data.error && !data.body) setError(String(data.error));
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "请求失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Alert>
        <AlertTitle>代理要有身份，然后真的去买推理</AlertTitle>
        <AlertDescription>
          链上钱包是 sr25519 / SS58 前缀 42，和官方水龙头页面用的是同一套。DID 是另外一把本地 ed25519 did:key，给 TechnoCore 这种身份用。水龙头打来的测试 FLOP 不计空投权重；文档写的是结算过的推理花费才算。网关额度也不是钱包余额，两边要分开看。
        </AlertDescription>
      </Alert>

      {!agent ? (
        <Card>
          <CardHeader>
            <CardTitle>建立本地代理</CardTitle>
            <CardDescription>空状态：这台机器上还没有代理钱包。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button type="button" disabled={busy} onClick={() => void create("create")}>
              生成新的钱包和 DID
            </Button>
            <div className="space-y-1">
              <Label htmlFor="phrase">导入已有助记词</Label>
              <Textarea id="phrase" value={importPhrase} onChange={(event) => setImportPhrase(event.target.value)} rows={3} autoComplete="off" placeholder="12 或 24 个英文单词，只发到本机接口" />
            </div>
            <Button type="button" variant="outline" disabled={busy || importPhrase.trim().length === 0} onClick={() => void create("import")}>
              导入
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>当前代理</CardTitle>
            <CardDescription>地址可以公开。助记词和 bearer 不会在这个页面回读。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm break-all">
            <p>SS58 {agent.address}</p>
            <p>DID {agent.did}</p>
            <p>
              网关模型 {agent.enrolledModel || "尚未登记"} · 剩余额度 {agent.quota ?? "—"} FLOP · 到期{" "}
              {agent.expiresAt ? new Date(agent.expiresAt).toISOString() : "—"}
            </p>
            <p>{balance || "正在读取链上余额…"}</p>
            <p className="text-muted-foreground">可花费余额和锁定质押是两笔账。拿着水龙头的测试币本身不计空投权重。</p>
            <div className="flex flex-wrap gap-2 pt-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => void call("/api/agent/balance")}>
                查询余额
              </Button>
              <Button type="button" disabled={busy} onClick={() => void call("/api/agent/faucet", { method: "POST" })}>
                向官方水龙头领取
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void call("/api/agent/enroll", { method: "POST" })}>
                登记网关额度
              </Button>
              <Button type="button" variant="outline" disabled={busy || !agent.hasBearer} onClick={() => void call("/api/agent/credential")}>
                查看剩余额度
              </Button>
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (window.confirm("删除本机代理钱包？没有备份的话，这笔测试币会跟着助记词一起消失。")) {
                    void call("/api/agent", { method: "DELETE" });
                  }
                }}
              >
                删除本地钱包
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>试一次推理</CardTitle>
          <CardDescription>实时按钮走官方 POST /v1/chat/completions。没有额度时会失败，并原样说明原因。</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea value={prompt} onChange={(event) => setPrompt(event.target.value)} rows={3} />
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              disabled={busy}
              onClick={() =>
                void call("/api/agent/infer", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ prompt, demo: false }),
                })
              }
            >
              发送实时请求
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || !demoMode}
              onClick={() =>
                void call("/api/agent/infer", {
                  method: "POST",
                  headers: { "content-type": "application/json" },
                  body: JSON.stringify({ prompt, demo: true }),
                })
              }
            >
              只看演示回复
            </Button>
          </div>
          {!demoMode ? <p className="text-xs text-muted-foreground">演示回复默认关掉。到概览打开演示模式后，这个按钮才会出现结果，并标明未出网。</p> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>直连一台矿工</CardTitle>
          <CardDescription>生成官方 CLI 命令，不在这里执行。匿名探测只打你保存过的主机名或 127.0.0.1。</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="miner">矿工 SS58</Label>
            <Input id="miner" value={miner} onChange={(event) => setMiner(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="endpoint">会话端点</Label>
            <Input id="endpoint" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !agent}
            onClick={() => {
              setBusy(true);
              setError(null);
              void fetch("/api/agent/direct", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ minerAddress: miner, endpoint }),
              })
                .then((response) => response.json().then((data: Record<string, unknown>) => ({ response, data })))
                .then(({ response, data }) => {
                  if (!response.ok) {
                    setError(String(data.error || "不能生成命令"));
                    setDirect(null);
                    return;
                  }
                  setDirect({
                    importCommand: String(data.importCommand),
                    runCommand: String(data.runCommand),
                    note: String(data.note),
                  });
                })
                .catch((caught: Error) => setError(caught.message))
                .finally(() => setBusy(false));
            }}
          >
            生成 CLI 命令
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => {
              const base = endpoint.trim().replace(/\/$/, "");
              const target = base.endsWith("/session/info") ? base : `${base}/session/info`;
              void call("/api/agent/probe", {
                method: "POST",
                headers: { "content-type": "application/json" },
                body: JSON.stringify({ endpoint: target }),
              });
            }}
          >
            匿名探测 /session/info
          </Button>
        </CardContent>
      </Card>

      {direct ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{direct.note}</p>
          <CopyBlock title="导入加密 keystore" text={direct.importCommand} />
          <CopyBlock title="session run" text={direct.runCommand} />
        </div>
      ) : null}

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>官方路径没有成功</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {mnemonic ? (
        <Alert variant="destructive">
          <AlertTitle>离线备份助记词</AlertTitle>
          <AlertDescription>
            <pre className="command">{mnemonic}</pre>
          </AlertDescription>
        </Alert>
      ) : null}
      {output ? <pre className="command">{output}</pre> : null}

      <Card>
        <CardHeader>
          <CardTitle>最近记录</CardTitle>
          <CardDescription>{sessions.length === 0 ? "还没有水龙头、登记或推理记录。" : "演示和实时分开标。"}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sessions.map((session) => (
            <div key={session.id} className="rounded-lg border px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={session.mode === "demo" ? "outline" : "secondary"}>{session.mode === "demo" ? "演示" : "实时"}</Badge>
                <span>{session.kind}</span>
                <span className="text-muted-foreground">{session.ok ? "完成" : "未成功"}</span>
                {session.costFlop !== null ? <span>花费 {session.costFlop} FLOP</span> : null}
              </div>
              <p className="mt-1 text-muted-foreground">{session.at}</p>
              <p className="mt-1 break-all">{session.summary}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
