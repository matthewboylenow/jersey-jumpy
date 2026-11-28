"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface BlogPreviewLinkProps {
  postId: number;
  token: string;
}

// The shareable preview link for a post, e.g. to send to Joe for review.
export function BlogPreviewLink({ postId, token: initialToken }: BlogPreviewLinkProps) {
  const [token, setToken] = useState(initialToken);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [regenerating, setRegenerating] = useState(false);

  useEffect(() => setOrigin(window.location.origin), []);

  const url = `${origin}/blog/preview/${token}`;

  const copy = async () => {
    await navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const regenerate = async () => {
    if (!confirm("Make a new preview link? The current link will stop working.")) return;
    setRegenerating(true);
    try {
      const response = await fetch(`/api/admin/blog/${postId}/preview-token`, { method: "POST" });
      const data = await response.json();
      if (response.ok) setToken(data.previewToken);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input value={origin ? url : ""} readOnly className="font-mono text-xs" onFocus={(e) => e.target.select()} />
        <Button type="button" variant="outline" onClick={copy} aria-label="Copy preview link">
          {copied ? <Check /> : <Copy />}
          {copied ? "Copied" : "Copy"}
        </Button>
        <Button type="button" variant="outline" asChild>
          <a href={`/blog/preview/${token}`} target="_blank" rel="noopener noreferrer">
            <ExternalLink />
            Open
          </a>
        </Button>
      </div>
      <p className="text-sm text-slate-500">
        Anyone with this link can view the post, even as a draft or while the
        blog is hidden. Search engines are told to ignore it.{" "}
        <button
          type="button"
          onClick={regenerate}
          disabled={regenerating}
          className="inline-flex items-center gap-1 text-cta-primary hover:underline disabled:opacity-50"
        >
          {regenerating ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          Make a new link
        </button>
      </p>
    </div>
  );
}
