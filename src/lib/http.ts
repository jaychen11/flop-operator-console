import { NextResponse } from "next/server";

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function assertId(id: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new Error("id 不合法");
  }
  return id;
}

export function fail(error: unknown, status = 400) {
  const message = error instanceof Error ? error.message : "请求失败";
  return NextResponse.json({ ok: false, error: message }, { status });
}
