import { getClient } from "@/lib/oauth";
import type { OAuthClient } from "@/lib/db/schema";

export interface AuthorizeParams {
  response_type?: string;
  client_id?: string;
  redirect_uri?: string;
  code_challenge?: string;
  code_challenge_method?: string;
  state?: string;
  scope?: string;
  resource?: string;
}

export type AuthorizeCheck =
  | { kind: "ok"; client: OAuthClient; params: Required<Pick<AuthorizeParams, "client_id" | "redirect_uri" | "code_challenge">> & AuthorizeParams }
  | { kind: "fatal"; message: string }
  | { kind: "redirect"; url: string };

export function errorRedirect(redirectUri: string, error: string, description: string, state?: string) {
  const url = new URL(redirectUri);
  url.searchParams.set("error", error);
  url.searchParams.set("error_description", description);
  if (state) url.searchParams.set("state", state);
  return url.toString();
}

/**
 * Checks an authorization request. Problems with the client or redirect URI
 * are shown on our own page (never redirected), per OAuth security advice;
 * anything else is reported back to the client's redirect URI.
 */
export async function checkAuthorizeRequest(p: AuthorizeParams): Promise<AuthorizeCheck> {
  if (!p.client_id) return { kind: "fatal", message: "Missing client_id." };
  const client = await getClient(p.client_id);
  if (!client) return { kind: "fatal", message: "This app isn't registered. Try connecting again." };
  if (!p.redirect_uri || !client.redirectUris.includes(p.redirect_uri)) {
    return { kind: "fatal", message: "The redirect address doesn't match this app's registration." };
  }
  if (p.response_type !== "code") {
    return { kind: "redirect", url: errorRedirect(p.redirect_uri, "unsupported_response_type", "Only response_type=code is supported", p.state) };
  }
  if (!p.code_challenge || p.code_challenge_method !== "S256") {
    return { kind: "redirect", url: errorRedirect(p.redirect_uri, "invalid_request", "PKCE with S256 is required", p.state) };
  }
  return {
    kind: "ok",
    client,
    params: { ...p, client_id: p.client_id, redirect_uri: p.redirect_uri, code_challenge: p.code_challenge },
  };
}
