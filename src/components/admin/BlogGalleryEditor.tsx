"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { ArrowDown, ArrowUp, ImagePlus, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ACCEPTED_IMAGE_TYPES } from "@/lib/blob";
import type { BlogImage } from "@/lib/db/schema";

interface BlogGalleryEditorProps {
  value: BlogImage[];
  onChange: (images: BlogImage[]) => void;
}

// Party photos for a post. Every photo needs alt text (accessibility and
// image search); captions are optional and show under the photo.
export function BlogGalleryEditor({ value, onChange }: BlogGalleryEditorProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList) => {
    setError(null);
    setUploading(true);
    const added: BlogImage[] = [];
    try {
      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("type", "image");
        const response = await fetch("/api/admin/upload", { method: "POST", body: formData });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || `Could not upload ${file.name}`);
        added.push({ url: data.url, alt: "", caption: "" });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      if (added.length > 0) onChange([...value, ...added]);
      setUploading(false);
    }
  };

  const update = (index: number, patch: Partial<BlogImage>) => {
    onChange(value.map((img, i) => (i === index ? { ...img, ...patch } : img)));
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const remove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-4">
      {value.map((image, index) => (
        <div
          key={`${image.url}-${index}`}
          className="flex flex-col sm:flex-row gap-4 rounded-lg border border-slate-200 p-3"
        >
          <div className="relative w-full sm:w-40 aspect-[4/3] shrink-0 rounded-md overflow-hidden bg-slate-100">
            <Image src={image.url} alt={image.alt || "Gallery photo"} fill className="object-cover" sizes="160px" />
          </div>
          <div className="flex-1 space-y-2">
            <Input
              value={image.alt}
              onChange={(e) => update(index, { alt: e.target.value })}
              placeholder="Alt text (required): e.g. Kids on the Fire N Ice slide at a Woodbridge block party"
              aria-invalid={!image.alt.trim()}
            />
            <Input
              value={image.caption ?? ""}
              onChange={(e) => update(index, { caption: e.target.value })}
              placeholder="Caption (optional)"
            />
          </div>
          <div className="flex sm:flex-col gap-1 shrink-0">
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Move up">
              <ArrowUp />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => move(index, 1)} disabled={index === value.length - 1} aria-label="Move down">
              <ArrowDown />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" onClick={() => remove(index)} aria-label="Remove photo" className="text-red-600 hover:text-red-700">
              <Trash2 />
            </Button>
          </div>
        </div>
      ))}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) upload(e.target.files);
          e.target.value = "";
        }}
      />
      <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={uploading}>
        {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
        {uploading ? "Uploading..." : "Add photos"}
      </Button>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
