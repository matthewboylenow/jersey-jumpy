import { NextRequest, NextResponse } from "next/server";
import { CORS_HEADERS, getOrigin, protectedResourceMetadata } from "@/lib/oauth";

// RFC 9728 metadata for the MCP endpoint, pointing clients at our
// authorization server. Answers both /.well-known/oauth-protected-resource
// and /.well-known/oauth-protected-resource/api/mcp.
export function GET(request: NextRequest) {
  return NextResponse.json(protectedResourceMetadata(getOrigin(request)), {
    headers: CORS_HEADERS,
  });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
