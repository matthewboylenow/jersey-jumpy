"use client";

import { useCallback, useRef, useState } from "react";
import { upload } from "@vercel/blob/client";
import { CheckCircle2, CloudUpload, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";
const MAX_BYTES = 200 * 1024 * 1024;

interface UploadDropzoneProps {
  token: string;
  prefix: string;
  expiresAt: string;
}

interface Item {
  id: string;
  name: string;
  preview?: string;
  progress: number;
  status: "uploading" | "done" | "error";
  error?: string;
}

function safeName(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "photo";
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
  return ext ? `${base}.${ext}` : base;
}

// Reads width/height so layouts can tell portrait photos from landscape ones.
function readDimensions(file: File): Promise<{ width?: number; height?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const done = (width?: number, height?: number) => {
      URL.revokeObjectURL(url);
      resolve({ width, height });
    };
    if (file.type.startsWith("image/")) {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight);
      img.onerror = () => done();
      img.src = url;
    } else if (file.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => done(video.videoWidth || undefined, video.videoHeight || undefined);
      video.onerror = () => done();
      video.src = url;
    } else {
      done();
    }
  });
}

export function UploadDropzone({ token, prefix, expiresAt }: UploadDropzoneProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [note, setNote] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const update = (id: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));

  const uploadOne = useCallback(
    async (file: File) => {
      const id = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`;
      const isImage = file.type.startsWith("image/");
      setItems((prev) => [
        ...prev,
        { id, name: file.name, preview: isImage ? URL.createObjectURL(file) : undefined, progress: 0, status: "uploading" },
      ]);

      if (/\.(heic|heif)$/i.test(file.name) || file.type === "image/heic" || file.type === "image/heif") {
        update(id, {
          status: "error",
          error: "iPhone HEIC photos can't be used on the web. On iPhone, share the photo as JPEG (or set Camera > Formats > Most Compatible).",
        });
        return;
      }
      if (!ACCEPT.split(",").includes(file.type)) {
        update(id, { status: "error", error: "Only photos (JPEG, PNG, WebP, GIF) and videos (MP4, MOV, WebM)." });
        return;
      }
      if (file.size > MAX_BYTES) {
        update(id, { status: "error", error: "Files must be under 200 MB." });
        return;
      }

      try {
        const [dims, blob] = await Promise.all([
          readDimensions(file),
          upload(`${prefix}${safeName(file.name)}`, file, {
            access: "public",
            handleUploadUrl: `/api/uploads/${token}`,
            contentType: file.type,
            multipart: file.size > 8 * 1024 * 1024,
            onUploadProgress: ({ percentage }) => update(id, { progress: percentage }),
          }),
        ]);
        const response = await fetch(`/api/uploads/${token}/complete`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            url: blob.url,
            pathname: blob.pathname,
            contentType: file.type,
            size: file.size,
            originalName: file.name.slice(0, 255),
            note: note.trim() || undefined,
            ...dims,
          }),
        });
        if (!response.ok) throw new Error((await response.json()).error || "Upload failed");
        update(id, { status: "done", progress: 100 });
      } catch (err) {
        update(id, { status: "error", error: err instanceof Error ? err.message : "Upload failed" });
      }
    },
    [note, prefix, token]
  );

  const handleFiles = (files: FileList | null) => {
    if (!files) return;
    // A few at a time keeps phones on cellular from stalling.
    const queue = Array.from(files);
    const run = async () => {
      while (queue.length) await uploadOne(queue.shift()!);
    };
    void Promise.all([run(), run(), run()]);
  };

  const done = items.filter((i) => i.status === "done").length;
  const busy = items.some((i) => i.status === "uploading");

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <label htmlFor="note" className="text-sm font-medium text-text-primary">
          What are these? (optional)
        </label>
        <Textarea
          id="note"
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Fire N Ice at a graduation party in Edison, June"
        />
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFiles(e.dataTransfer.files);
        }}
        onClick={() => inputRef.current?.click()}
        className={cn(
          "cursor-pointer rounded-2xl border-2 border-dashed p-10 text-center transition-colors",
          dragOver ? "border-cta-primary bg-lavender-light/40" : "border-lavender hover:bg-lavender-light/20"
        )}
      >
        <CloudUpload className="w-10 h-10 mx-auto text-cta-primary mb-3" />
        <p className="font-display font-bold text-lg text-text-primary">Tap to choose photos or videos</p>
        <p className="text-sm text-text-muted mt-1">or drag them here. You can pick lots at once.</p>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {items.length > 0 && (
        <ul className="space-y-2">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 rounded-xl border border-slate-200 p-2">
              <div className="w-12 h-12 shrink-0 rounded-lg overflow-hidden bg-slate-100 flex items-center justify-center">
                {item.preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.preview} alt="" className="w-full h-full object-cover" />
                ) : (
                  <span className="text-xl">🎬</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-text-primary truncate">{item.name}</p>
                {item.status === "error" ? (
                  <p className="text-xs text-red-600">{item.error}</p>
                ) : (
                  <div className="h-1.5 mt-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-cta-primary transition-all" style={{ width: `${item.progress}%` }} />
                  </div>
                )}
              </div>
              {item.status === "uploading" && <Loader2 className="w-5 h-5 animate-spin text-cta-primary" />}
              {item.status === "done" && <CheckCircle2 className="w-5 h-5 text-mint-dark" />}
              {item.status === "error" && <XCircle className="w-5 h-5 text-red-500" />}
            </li>
          ))}
        </ul>
      )}

      {done > 0 && !busy && (
        <div className="rounded-xl bg-mint/15 border border-mint-dark/30 p-4 text-sm text-text-primary">
          <strong>{done} file{done === 1 ? "" : "s"} uploaded.</strong> You can add more, or
          you&apos;re all set. Thank you!
        </div>
      )}

      <div className="flex items-center justify-between text-xs text-text-muted">
        <span>
          Link works until{" "}
          {new Date(expiresAt).toLocaleString("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" })}
        </span>
        {items.length > 0 && !busy && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setItems([])}>
            Clear list
          </Button>
        )}
      </div>
    </div>
  );
}
