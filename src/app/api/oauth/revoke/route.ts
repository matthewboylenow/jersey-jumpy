import { NextRequest, NextResponse } from "next/server";
import { CORS_HEADERS, revokeToken } from "@/lib/oauth";

// RFC 7009 token revocation. Always answers 200, per the spec.
export async function POST(request: NextRequest) {
  const type = request.headers.get("content-type") ?? "";
  const params = type.includes("application/json")
    ? ((await request.json()) as Record<string, string>)
    : Object.fromEntries(new URLSearchParams(await request.text()));
  if (params.token) await revokeToken(String(params.token));
  return new NextResponse(null, { status: 200, headers: CORS_HEADERS });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
