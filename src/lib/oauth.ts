import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { and, eq, gt, isNull, lt, or } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { oauthClients, oauthCodes, oauthTokens } from "@/lib/db/schema";

// Minimal OAuth 2.1 authorization server for the Claude connector (MCP):
// dynamic client registration, authorization code + PKCE (S256) and rotating
// refresh tokens. Approval requires an admin to sign in. Only SHA-256 hashes
// of codes and tokens are stored.

export const MCP_SCOPE = "blog";
const CODE_TTL_MS = 5 * 60 * 1000;
const ACCESS_TTL_S = 60 * 60; // 1 hour
const REFRESH_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days, extended on each refresh

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function newSecret(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Public origin of this deployment (works behind Vercel's proxy). */
export function getOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host");
  if (forwardedHost) {
    const proto = request.headers.get("x-forwarded-proto") ?? "https";
    return `${proto.split(",")[0].trim()}://${forwardedHost.split(",")[0].trim()}`;
  }
  return new URL(request.url).origin;
}

export function mcpResourceUrl(origin: string): string {
  return `${origin}/api/mcp`;
}

export function authorizationServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/api/oauth/token`,
    registration_endpoint: `${origin}/api/oauth/register`,
    revocation_endpoint: `${origin}/api/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [MCP_SCOPE],
  };
}

export function protectedResourceMetadata(origin: string) {
  return {
    resource: mcpResourceUrl(origin),
    authorization_servers: [origin],
    scopes_supported: [MCP_SCOPE],
    bearer_methods_supported: ["header"],
    resource_name: "Jersey Jumpy blog",
  };
}

export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, MCP-Protocol-Version",
};

// --- Clients ---

export function isAllowedRedirectUri(uri: string): boolean {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === "https:") return true;
    // Local MCP tools (e.g. the MCP Inspector) use loopback redirects.
    return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  } catch {
    return false;
  }
}

export async function registerClient(name: string | null, redirectUris: string[]) {
  const db = getDb();
  const [client] = await db
    .insert(oauthClients)
    .values({ id: newSecret(16), name: name?.slice(0, 255) || null, redirectUris })
    .returning();
  return client;
}

export async function getClient(clientId: string) {
  const db = getDb();
  const rows = await db.select().from(oauthClients).where(eq(oauthClients.id, clientId)).limit(1);
  return rows[0] ?? null;
}

// --- Authorization codes ---

export async function createAuthorizationCode(input: {
  clientId: string;
  userId: number;
  redirectUri: string;
  codeChallenge: string;
  scope: string | null;
  resource: string | null;
}): Promise<string> {
  const db = getDb();
  const code = newSecret();
  // Opportunistic cleanup of stale codes.
  await db.delete(oauthCodes).where(lt(oauthCodes.expiresAt, new Date()));
  await db.insert(oauthCodes).values({
    ...input,
    codeHash: hashSecret(code),
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });
  return code;
}

function pkceMatches(verifier: string, challenge: string): boolean {
  const computed = Buffer.from(createHash("sha256").update(verifier).digest("base64url"));
  const expected = Buffer.from(challenge);
  return computed.length === expected.length && timingSafeEqual(computed, expected);
}

export class OAuthError extends Error {
  constructor(public code: string, description: string, public status = 400) {
    super(description);
  }
}

async function issueTokens(clientId: string, userId: number, scope: string | null) {
  const db = getDb();
  const accessToken = newSecret();
  const refreshToken = newSecret();
  await db.insert(oauthTokens).values({
    accessTokenHash: hashSecret(accessToken),
    refreshTokenHash: hashSecret(refreshToken),
    clientId,
    userId,
    scope,
    accessExpiresAt: new Date(Date.now() + ACCESS_TTL_S * 1000),
    refreshExpiresAt: new Date(Date.now() + REFRESH_TTL_MS),
  });
  return {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: ACCESS_TTL_S,
    refresh_token: refreshToken,
    scope: scope ?? MCP_SCOPE,
  };
}

export async function exchangeAuthorizationCode(params: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
}) {
  const db = getDb();
  // Delete-and-return makes each code single-use, even under concurrent requests.
  const [row] = await db
    .delete(oauthCodes)
    .where(eq(oauthCodes.codeHash, hashSecret(params.code)))
    .returning();
  if (!row || row.expiresAt < new Date()) {
    throw new OAuthError("invalid_grant", "Authorization code is invalid or expired");
  }
  if (row.clientId !== params.clientId || row.redirectUri !== params.redirectUri) {
    throw new OAuthError("invalid_grant", "Code was issued to a different client or redirect URI");
  }
  if (!pkceMatches(params.codeVerifier, row.codeChallenge)) {
    throw new OAuthError("invalid_grant", "PKCE verification failed");
  }
  return issueTokens(row.clientId, row.userId, row.scope);
}

export async function refreshAccessToken(params: { refreshToken: string; clientId: string }) {
  const db = getDb();
  // Rotate: the old token pair stops working as the new one is issued.
  const [row] = await db
    .update(oauthTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(oauthTokens.refreshTokenHash, hashSecret(params.refreshToken)),
        isNull(oauthTokens.revokedAt),
        gt(oauthTokens.refreshExpiresAt, new Date())
      )
    )
    .returning();
  if (!row || row.clientId !== params.clientId) {
    throw new OAuthError("invalid_grant", "Refresh token is invalid, expired or revoked");
  }
  return issueTokens(row.clientId, row.userId, row.scope);
}

export async function revokeToken(token: string) {
  const db = getDb();
  const hash = hashSecret(token);
  await db
    .update(oauthTokens)
    .set({ revokedAt: new Date() })
    .where(or(eq(oauthTokens.accessTokenHash, hash), eq(oauthTokens.refreshTokenHash, hash)));
}

export interface VerifiedToken {
  tokenId: number;
  clientId: string;
  userId: number;
  scope: string | null;
}

export async function verifyAccessToken(token: string): Promise<VerifiedToken | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(oauthTokens)
    .where(
      and(
        eq(oauthTokens.accessTokenHash, hashSecret(token)),
        isNull(oauthTokens.revokedAt),
        gt(oauthTokens.accessExpiresAt, new Date())
      )
    )
    .limit(1);
  const row = rows[0];
  if (!row) return null;

  // Track activity for the Settings page, at most every few minutes.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 5 * 60 * 1000) {
    await db.update(oauthTokens).set({ lastUsedAt: new Date() }).where(eq(oauthTokens.id, row.id));
  }
  return { tokenId: row.id, clientId: row.clientId, userId: row.userId, scope: row.scope };
}
