import { NextRequest, NextResponse } from "next/server";
import {
  CORS_HEADERS,
  OAuthError,
  exchangeAuthorizationCode,
  refreshAccessToken,
} from "@/lib/oauth";

async function readParams(request: NextRequest): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const json = (await request.json()) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, String(v ?? "")]));
  }
  return Object.fromEntries(new URLSearchParams(await request.text()));
}

const NO_STORE = { ...CORS_HEADERS, "Cache-Control": "no-store", Pragma: "no-cache" };

export async function POST(request: NextRequest) {
  try {
    const p = await readParams(request);
    if (!p.client_id) throw new OAuthError("invalid_client", "client_id is required", 401);

    let tokens;
    if (p.grant_type === "authorization_code") {
      if (!p.code || !p.redirect_uri || !p.code_verifier) {
        throw new OAuthError("invalid_request", "code, redirect_uri and code_verifier are required");
      }
      tokens = await exchangeAuthorizationCode({
        code: p.code,
        clientId: p.client_id,
        redirectUri: p.redirect_uri,
        codeVerifier: p.code_verifier,
      });
    } else if (p.grant_type === "refresh_token") {
      if (!p.refresh_token) throw new OAuthError("invalid_request", "refresh_token is required");
      tokens = await refreshAccessToken({ refreshToken: p.refresh_token, clientId: p.client_id });
    } else {
      throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token");
    }

    return NextResponse.json(tokens, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof OAuthError) {
      return NextResponse.json(
        { error: err.code, error_description: err.message },
        { status: err.status, headers: NO_STORE }
      );
    }
    console.error("OAuth token error:", err);
    return NextResponse.json({ error: "server_error" }, { status: 500, headers: NO_STORE });
  }
}

export function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}
