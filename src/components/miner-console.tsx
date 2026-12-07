"use client";

import { useEffect, useState } from "react";
import { CopyBlock } from "@/components/copy-block";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Host = {
  id: string;
  name: string;
  publicHost: string;
  gpuNotes: string;
  useTlsSidecar: boolean;
  installDir: string;
  address: string | null;
  hasLocalSigner: boolean;
  ssh: { host: string; user: string; port: number; identityFile: string } | null;
  lastReport: unknown | null;
};

type Plan = {
  pinSource: string;
  signerCopy: string;
  plan: {
    envFile: string;
    warnings: string[];
    steps: { id: string; title: string; detail: string; command: string }[];
    operations: { start: string; stop: string; upgrade: string; status: string; anonymousProbe: string };
  };
};

async function readJson(response: Response) {
  return (await response.json()) as Record<string, unknown>;
}

export function MinerConsole() {
  const [hosts, setHosts] = useState<Host[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mnemonic, setMnemonic] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState("");
  const [form, setForm] = useState({
    name: "",
    publicHost: "",
    gpuNotes: "",
    useTls: true,
    sshHost: "",
    sshUser: "ubuntu",
    sshPort: "22",
    identityFile: "",
  });

  async function refresh(prefer?: string) {
    const data = await readJson(await fetch("/api/miner/hosts", { cache: "no-store" }));
    const list = (data.hosts as Host[]) ?? [];
    setHosts(list);
    const next =
      prefer && list.some((item) => item.id === prefer)
        ? prefer
        : selected && list.some((item) => item.id === selected)
          ? selected
          : (list[0]?.id ?? null);
    setSelected(next);
    if (next) await loadPlan(next);
    else setPlan(null);
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void refresh().catch((caught: Error) => setError(caught.message)), 0);
    return () => window.clearTimeout(timer);
    // Initial load only; refresh is recreated each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const host = hosts.find((item) => item.id === selected) ?? null;

  async function loadPlan(id: string) {
    setPlan(null);
    const response = await fetch(`/api/miner/hosts/${id}/commands`, { cache: "no-store" });
    const data = await readJson(response);
    if (!response.ok) {
      setError(String(data.error || "无法生成命令"));
      return;
    }
    setPlan(data as unknown as Plan);
  }

  async function addHost(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMnemonic(null);
    try {
      const ssh = form.sshHost
        ? { host: form.sshHost, user: form.sshUser, port: Number(form.sshPort), identityFile: form.identityFile }
        : null;
      const response = await fetch("/api/miner/hosts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          publicHost: form.publicHost,
          gpuNotes: form.gpuNotes,
          useTlsSidecar: form.useTls,
          ssh,
        }),
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(String(data.error || "保存失败"));
      const created = data.host as Host;
      await refresh();
      setSelected(created.id);
      await loadPlan(created.id);
      setMessage("主机记录只保存在本机。部署命令还没有在任何机器上执行。");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存失败");
    } finally {
      setBusy(false);
    }
  }

  async function createKey() {
    if (!host) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/miner/hosts/${host.id}/key`, { method: "POST" });
      const data = await readJson(response);
      if (!response.ok) throw new Error(String(data.error || "生成失败"));
      setMnemonic(String(data.mnemonic));
      setMessage(String(data.backup));
      await refresh();
      await loadPlan(host.id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "生成失败");
    } finally {
      setBusy(false);
    }
  }

  async function run(action: string) {
    if (!host) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/miner/hosts/${host.id}/${action === "sponsor" ? "sponsor" : "action"}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await readJson(response);
      if (action === "sponsor") {
        setMessage(`赞助 HTTP ${String(data.status)}。${String(data.note || data.error || "")}\n${JSON.stringify(data.body ?? {}, null, 2)}`);
        if (!response.ok && data.error && !data.body) setError(String(data.error));
        return;
      }
      if (!response.ok && data.error) throw new Error(String(data.error));
      setMessage(
        data.executed
          ? `已通过 SSH 执行 ${action}。\n${String(data.output || "")}`
          : `${String(data.note || "")}\n${String(data.script || "")}`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "动作失败");
    } finally {
      setBusy(false);
    }
  }

  async function saveReport() {
    if (!host) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/miner/hosts/${host.id}/report`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: report,
      });
      const data = await readJson(response);
      if (!response.ok) throw new Error(String(data.error || "无法保存自检结果"));
      setMessage("已保存你粘贴的 self-check JSON。这只是记录，不代表网关已经收录这台矿工。");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "无法保存");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Alert>
        <AlertTitle>矿工是一整台由你操作的 GPU 主机</AlertTitle>
        <AlertDescription>
          需要 Docker、Compose 和 NVIDIA Container Toolkit，建议每张卡 16GB 以上显存。账户、注册和校准都属于操作这台机器的人。只租到 GPU 不会让你成为矿工。devnet 不计奖励。升级时不要 `down -v`，也不要重新生成 signer 或 enclave.seed。
        </AlertDescription>
      </Alert>

      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>主机</CardTitle>
            <CardDescription>{hosts.length === 0 ? "还没有记录。" : `${hosts.length} 台在本机名单里。`}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {hosts.length === 0 ? <p className="text-sm text-muted-foreground">添加一台你自己的机器后，这里会给出官方发布包命令。</p> : null}
            {hosts.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`w-full rounded-lg border px-3 py-2 text-left text-sm ${item.id === selected ? "border-primary bg-accent" : ""}`}
                onClick={() => {
                  setSelected(item.id);
                  setMnemonic(null);
                  void loadPlan(item.id);
                }}
              >
                <span className="block font-medium">{item.name}</span>
                <span className="block text-xs text-muted-foreground">{item.publicHost}</span>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>添加 GPU 主机</CardTitle>
            <CardDescription>SSH 私钥只填本机路径。不要把种子或私钥内容粘进来。</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void addHost(event)}>
              <div className="space-y-1">
                <Label htmlFor="name">名称</Label>
                <Input id="name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="publicHost">会话 DNS 名</Label>
                <Input id="publicHost" placeholder="miner.example.com" value={form.publicHost} onChange={(event) => setForm({ ...form, publicHost: event.target.value })} required />
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="gpu">GPU 备注</Label>
                <Input id="gpu" placeholder="例如：自有主机，1× RTX 4090 24GB" value={form.gpuNotes} onChange={(event) => setForm({ ...form, gpuNotes: event.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sshHost">SSH 主机（可选）</Label>
                <Input id="sshHost" value={form.sshHost} onChange={(event) => setForm({ ...form, sshHost: event.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sshUser">SSH 用户</Label>
                <Input id="sshUser" value={form.sshUser} onChange={(event) => setForm({ ...form, sshUser: event.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="sshPort">端口</Label>
                <Input id="sshPort" value={form.sshPort} onChange={(event) => setForm({ ...form, sshPort: event.target.value })} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="identity">私钥路径</Label>
                <Input id="identity" placeholder="/home/you/.ssh/id_ed25519" value={form.identityFile} onChange={(event) => setForm({ ...form, identityFile: event.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm sm:col-span-2">
                <input type="checkbox" checked={form.useTls} onChange={(event) => setForm({ ...form, useTls: event.target.checked })} />
                使用发布包里的 Caddy tls sidecar（没有公网 80/443 时取消，改走你自己的隧道）
              </label>
              <Button type="submit" disabled={busy}>
                保存主机记录
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertTitle>没有完成</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {message ? <Alert><AlertTitle>结果</AlertTitle><AlertDescription className="whitespace-pre-wrap break-all">{message}</AlertDescription></Alert> : null}
      {mnemonic ? (
        <Alert variant="destructive">
          <AlertTitle>离线备份这组助记词</AlertTitle>
          <AlertDescription>
            <p className="mb-2">它不会再次显示。截图、聊天记录和工单都不适合保存它。</p>
            <pre className="command">{mnemonic}</pre>
          </AlertDescription>
        </Alert>
      ) : null}

      {host && plan ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>{host.name}</CardTitle>
              <CardDescription>
                {host.address ? `矿工地址 ${host.address}` : "还没有本机矿工账户。"} 钉扎来源：{plan.pinSource}。GPU 备注：{host.gpuNotes || "无"}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button type="button" disabled={busy || host.hasLocalSigner} onClick={() => void createKey()}>
                在本机生成矿工账户
              </Button>
              <Button type="button" variant="outline" disabled={busy || !host.hasLocalSigner} onClick={() => void run("sponsor")}>
                向官方水龙头申请赞助
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void run("status")}>
                状态
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void run("start")}>
                启动
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void run("stop")}>
                停止（保留卷）
              </Button>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void run("upgrade")}>
                升级（不轮换密钥）
              </Button>
            </CardContent>
          </Card>
          {plan.plan.warnings.map((warning) => (
            <p key={warning} className="text-sm text-muted-foreground">{warning}</p>
          ))}
          <CopyBlock title="把 signer 装到主机" detail="命令里没有助记词。" text={plan.signerCopy} />
          {plan.plan.steps.map((step) => (
            <CopyBlock key={step.id} title={step.title} detail={step.detail} text={step.command} />
          ))}
          <CopyBlock title="miner.env" detail="密钥两行是空的，由主机上的 openssl 填写。" text={plan.plan.envFile} />
          <CopyBlock title="匿名会话探测" detail="期望 HTTP 401。这只说明路径通了，不说明已校准或已被网关收录。" text={plan.plan.operations.anonymousProbe} />
          <Card>
            <CardHeader>
              <CardTitle>贴上 self-check --json</CardTitle>
              <CardDescription>没有 SSH 时，把主机上的只读自检结果贴在这里。控制台会打码常见密钥字段。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <Textarea value={report} onChange={(event) => setReport(event.target.value)} rows={6} placeholder='{"checks":[]}' />
              <Button type="button" variant="outline" disabled={busy} onClick={() => void saveReport()}>
                保存自检记录
              </Button>
              {host.lastReport ? <pre className="command">{JSON.stringify(host.lastReport, null, 2)}</pre> : <p className="text-sm text-muted-foreground">还没有自检记录。</p>}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
