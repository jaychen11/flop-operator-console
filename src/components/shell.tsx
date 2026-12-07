"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "概览" },
  { href: "/miner", label: "矿工" },
  { href: "/agent", label: "代理" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [demo, setDemo] = useState(false);
  const [network, setNetwork] = useState<"devnet" | "testnet">("devnet");

  useEffect(() => {
    void fetch("/api/settings")
      .then((response) => response.json())
      .then((data: { demoMode?: boolean; network?: "devnet" | "testnet" }) => {
        setDemo(Boolean(data.demoMode));
        if (data.network) setNetwork(data.network);
      })
      .catch(() => undefined);
  }, [pathname]);

  async function save(next: { demoMode?: boolean; network?: "devnet" | "testnet" }) {
    const response = await fetch("/api/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(next),
    });
    const data = (await response.json()) as { demoMode: boolean; network: "devnet" | "testnet" };
    setDemo(data.demoMode);
    setNetwork(data.network);
    router.refresh();
  }

  return (
    <div className="min-h-full">
      <div className="border-b border-primary/20 bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs sm:text-sm">
          <p>非官方本机工具 · 默认只监听 127.0.0.1 · 没有已上线或可交易的主网 FLOP</p>
          <p>密钥只留在这台机器上</p>
        </div>
      </div>
      {demo ? (
        <div className="border-b border-amber-700/30 bg-amber-100 px-4 py-2 text-sm text-amber-950">
          演示模式已打开。标成「演示」的内容没有出网，也不是官方回执。真实请求失败时不会被改写成成功。
        </div>
      ) : null}
      <header className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs tracking-[0.18em] text-muted-foreground uppercase">Operator console</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">FLOP 本机操作台</h1>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            给你自己的 GPU 矿工和代理用。不是 flop.finance，也不是 FLOP Labs 的产品。
          </p>
        </div>
        <nav className="flex flex-wrap gap-2">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "rounded-lg border px-3 py-1.5 text-sm",
                pathname === item.href ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 pb-4">
        <Button type="button" size="sm" variant={network === "devnet" ? "default" : "outline"} onClick={() => void save({ network: "devnet" })}>
          devnet
        </Button>
        <Button type="button" size="sm" variant={network === "testnet" ? "default" : "outline"} onClick={() => void save({ network: "testnet" })}>
          testnet
        </Button>
        <Button type="button" size="sm" variant={demo ? "secondary" : "outline"} onClick={() => void save({ demoMode: !demo })}>
          {demo ? "关闭演示模式" : "打开演示模式"}
        </Button>
        <span className="text-xs text-muted-foreground">
          {network === "testnet" ? "选中 testnet 只用于对照状态。没有官方端点时不会发请求。" : "当前操作走已公布的 devnet 端点。"}
        </span>
      </div>
      <main className="mx-auto max-w-6xl px-4 pb-16">{children}</main>
    </div>
  );
}
