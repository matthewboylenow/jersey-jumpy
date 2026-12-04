import { Metadata } from "next";
import Image from "next/image";
import { redirect } from "next/navigation";
import { Check, ShieldCheck, X } from "lucide-react";
import { auth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { approveAuthorization, denyAuthorization } from "./actions";
import { checkAuthorizeRequest, type AuthorizeParams } from "./validate";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Connect to Jersey Jumpy",
  robots: { index: false, follow: false },
};

const PARAM_KEYS = [
  "response_type",
  "client_id",
  "redirect_uri",
  "code_challenge",
  "code_challenge_method",
  "state",
  "scope",
  "resource",
] as const;

export default async function AuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const params: AuthorizeParams = {};
  for (const key of PARAM_KEYS) {
    const v = raw[key];
    if (typeof v === "string") params[key] = v;
  }

  const check = await checkAuthorizeRequest(params);
  if (check.kind === "redirect") redirect(check.url);

  const session = await auth();
  if (check.kind === "ok" && !session?.user) {
    const here = `/oauth/authorize?${new URLSearchParams(params as Record<string, string>).toString()}`;
    redirect(`/admin/login?next=${encodeURIComponent(here)}`);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Image src="/logo.svg" alt="Jersey Jumpy" width={180} height={52} className="h-12 w-auto mx-auto" priority />
        </div>
        <div className="bg-white rounded-2xl shadow-xl p-8">
          {check.kind === "fatal" ? (
            <>
              <h1 className="text-xl font-bold text-slate-900 mb-2">Can&apos;t connect</h1>
              <p className="text-slate-600">{check.message}</p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-xl bg-violet-100 flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6 text-violet-700" />
                </div>
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    Connect {check.client.name || "this app"}?
                  </h1>
                  <p className="text-sm text-slate-500">
                    Signed in as {session?.user?.email}
                  </p>
                </div>
              </div>

              <p className="text-slate-700 mb-3">It will be able to:</p>
              <ul className="space-y-2 mb-4 text-sm text-slate-700">
                {[
                  "Write, edit, schedule and publish blog posts",
                  "Create photo upload links and add photos to the blog library",
                  "Read your inflatables list (to feature and link them)",
                ].map((item) => (
                  <li key={item} className="flex gap-2">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    {item}
                  </li>
                ))}
                <li className="flex gap-2 text-slate-500">
                  <X className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  It can&apos;t change inflatables, settings, users or inquiries.
                </li>
              </ul>
              <p className="text-xs text-slate-500 mb-6 break-all">
                You&apos;ll be sent back to {new URL(check.params.redirect_uri).host}. You can
                disconnect any time in Admin, then Settings.
              </p>

              <div className="flex gap-3">
                <form action={denyAuthorization} className="flex-1">
                  {PARAM_KEYS.map((k) => params[k] && <input key={k} type="hidden" name={k} value={params[k]} />)}
                  <Button type="submit" variant="outline" className="w-full">
                    Cancel
                  </Button>
                </form>
                <form action={approveAuthorization} className="flex-1">
                  {PARAM_KEYS.map((k) => params[k] && <input key={k} type="hidden" name={k} value={params[k]} />)}
                  <Button type="submit" className="w-full">
                    Allow
                  </Button>
                </form>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
