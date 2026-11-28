"use server";

import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { MCP_SCOPE, createAuthorizationCode } from "@/lib/oauth";
import { checkAuthorizeRequest, errorRedirect, type AuthorizeParams } from "./validate";

function paramsFrom(formData: FormData): AuthorizeParams {
  const get = (k: string) => {
    const v = formData.get(k);
    return typeof v === "string" && v ? v : undefined;
  };
  return {
    response_type: get("response_type"),
    client_id: get("client_id"),
    redirect_uri: get("redirect_uri"),
    code_challenge: get("code_challenge"),
    code_challenge_method: get("code_challenge_method"),
    state: get("state"),
    scope: get("scope"),
    resource: get("resource"),
  };
}

export async function approveAuthorization(formData: FormData) {
  const session = await auth();
  if (!session?.user?.id) throw new Error("Not signed in");

  // Re-check everything: the hidden fields came back from the browser.
  const check = await checkAuthorizeRequest(paramsFrom(formData));
  if (check.kind === "fatal") throw new Error(check.message);
  if (check.kind === "redirect") redirect(check.url);

  const { params } = check;
  const code = await createAuthorizationCode({
    clientId: params.client_id,
    userId: Number(session.user.id),
    redirectUri: params.redirect_uri,
    codeChallenge: params.code_challenge,
    scope: MCP_SCOPE,
    resource: params.resource ?? null,
  });

  const url = new URL(params.redirect_uri);
  url.searchParams.set("code", code);
  if (params.state) url.searchParams.set("state", params.state);
  redirect(url.toString());
}

export async function denyAuthorization(formData: FormData) {
  const check = await checkAuthorizeRequest(paramsFrom(formData));
  if (check.kind !== "ok") throw new Error("Invalid request");
  redirect(errorRedirect(check.params.redirect_uri, "access_denied", "The admin declined the connection", check.params.state));
}
