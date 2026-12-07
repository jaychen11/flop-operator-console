"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="space-y-3 rounded-xl border bg-card p-6">
      <h2 className="text-lg font-medium">这一页没有渲染出来</h2>
      <p className="text-sm text-muted-foreground">{error.message}</p>
      <Button type="button" onClick={() => reset()}>
        再试一次
      </Button>
    </div>
  );
}
