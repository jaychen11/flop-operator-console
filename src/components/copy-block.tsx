"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyBlock({ title, detail, text }: { title: string; detail?: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-medium">{title}</h3>
          {detail ? <p className="mt-1 text-sm text-muted-foreground">{detail}</p> : null}
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            void navigator.clipboard.writeText(text).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1200);
            });
          }}
        >
          {copied ? "已复制" : "复制"}
        </Button>
      </div>
      <pre className="command">{text}</pre>
    </section>
  );
}
