import { NextRequest, NextResponse } from "next/server";
import { CORS_HEADERS, authorizationServerMetadata, getOrigin } from "@/lib/oauth";

// RFC 8414 metadata. The catch-all also answers path-suffixed lookups
// (e.g. /.well-known/oauth-authorization-server/api/mcp) that some clients try.
export function GET(request: NextRequest) {
  return NextResponse.json(authorizationServerMetadata(getOrigin(request)), {
    headers: CORS_HEADERS,
  });
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
