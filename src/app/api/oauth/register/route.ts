import { NextRequest, NextResponse } from "next/server";
import { CORS_HEADERS, isAllowedRedirectUri, registerClient } from "@/lib/oauth";

// RFC 7591 dynamic client registration. Registering grants nothing by itself:
// every connection still needs an admin to sign in and approve it.
export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return error("invalid_client_metadata", "Body must be JSON");
  }

  const redirectUris = Array.isArray(body.redirect_uris)
    ? body.redirect_uris.filter((u): u is string => typeof u === "string")
    : [];
  if (redirectUris.length === 0 || redirectUris.length > 10 || !redirectUris.every(isAllowedRedirectUri)) {
    return error("invalid_redirect_uri", "Provide 1-10 https redirect URIs (http only for localhost)");
  }
  const authMethod = body.token_endpoint_auth_method ?? "none";
  if (authMethod !== "none") {
    return error("invalid_client_metadata", "Only public clients (token_endpoint_auth_method=none) are supported");
  }

  const name = typeof body.client_name === "string" ? body.client_name : null;
  const client = await registerClient(name, redirectUris);

  return NextResponse.json(
    {
      client_id: client.id,
      client_id_issued_at: Math.floor((client.createdAt ?? new Date()).getTime() / 1000),
      client_name: client.name ?? undefined,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201, headers: CORS_HEADERS }
  );
}

function error(code: string, description: string) {
  return NextResponse.json(
    { error: code, error_description: description },
    { status: 400, headers: CORS_HEADERS }
  );
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
