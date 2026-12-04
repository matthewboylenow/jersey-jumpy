import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { MCP_SCOPE, CORS_HEADERS, getOrigin, verifyAccessToken } from "@/lib/oauth";
import { createBlogMcpServer } from "@/lib/mcp/server";

// Remote MCP endpoint for the Claude connector ("Add custom connector" with
// https://www.jerseyjumpy.com/api/mcp). Stateless: each request gets a fresh
// server, so it runs fine on serverless.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // photo imports and thumbnails can take a moment

function unauthorized(origin: string, description: string) {
  return new Response(JSON.stringify({ error: "invalid_token", error_description: description }), {
    status: 401,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      // Points clients at our OAuth metadata (RFC 9728) so they can sign in.
      "WWW-Authenticate": `Bearer error="invalid_token", resource_metadata="${origin}/.well-known/oauth-protected-resource/api/mcp"`,
      "Access-Control-Expose-Headers": "WWW-Authenticate, Mcp-Session-Id",
    },
  });
}

async function handle(request: Request): Promise<Response> {
  const origin = getOrigin(request);
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return unauthorized(origin, "Sign in required");

  const verified = await verifyAccessToken(token);
  if (!verified) return unauthorized(origin, "Token is invalid or expired");

  const server = createBlogMcpServer({ origin });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);

  try {
    const response = await transport.handleRequest(request, {
      authInfo: { token, clientId: verified.clientId, scopes: [verified.scope ?? MCP_SCOPE] },
    });
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
    return new Response(response.body, { status: response.status, headers });
  } finally {
    // JSON responses are fully built by now; release the per-request server.
    void server.close();
  }
}

export { handle as GET, handle as POST, handle as DELETE };

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
