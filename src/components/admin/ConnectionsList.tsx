"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Plug } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface ConnectionRow {
  id: number;
  clientName: string | null;
  userEmail: string | null;
  connectedAt: string | null;
  lastUsedAt: string | null;
}

function formatDate(value: string | null) {
  if (!value) return "never";
  return new Date(value).toLocaleString("en-US", {
    timeZone: "America/New_York",
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function ConnectionsList({ connections }: { connections: ConnectionRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);

  const disconnect = async (id: number) => {
    if (!confirm("Disconnect this app? It will need to be approved again to reconnect.")) return;
    setBusy(id);
    try {
      await fetch(`/api/admin/connections/${id}`, { method: "DELETE" });
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  if (connections.length === 0) {
    return <p className="text-sm text-slate-500">Nothing is connected right now.</p>;
  }

  return (
    <ul className="divide-y divide-slate-100">
      {connections.map((c) => (
        <li key={c.id} className="flex items-center gap-4 py-3">
          <Plug className="w-5 h-5 text-slate-400 shrink-0" />
          <div className="flex-1 min-w-0 text-sm">
            <p className="font-medium text-slate-900">{c.clientName || "Unnamed app"}</p>
            <p className="text-slate-500">
              Approved by {c.userEmail ?? "an admin"} · access renewed {formatDate(c.connectedAt)} · last
              used {formatDate(c.lastUsedAt)}
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => disconnect(c.id)} disabled={busy === c.id}>
            {busy === c.id ? <Loader2 className="animate-spin" /> : "Disconnect"}
          </Button>
        </li>
      ))}
    </ul>
  );
}
