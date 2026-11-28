import { randomBytes } from "crypto";
import { lookup } from "dns/promises";
import { isIP } from "net";
import { and, desc, eq, gt } from "drizzle-orm";
import { put } from "@vercel/blob";
import { getDb } from "@/lib/db";
import { blogMedia, uploadSessions } from "@/lib/db/schema";
import { isBlobUrl } from "@/lib/blog";

// Server-only: photo/video intake for blog posts.

export const UPLOAD_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const UPLOAD_VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];
export const UPLOAD_TYPES = [...UPLOAD_IMAGE_TYPES, ...UPLOAD_VIDEO_TYPES];
export const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // videos straight off a phone
const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

export function uploadPrefix(sessionId: number): string {
  return `blog-uploads/${sessionId}/`;
}

export async function createUploadSession(label: string | null, hours = 72) {
  const db = getDb();
  const token = randomBytes(18).toString("base64url");
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
  const [row] = await db
    .insert(uploadSessions)
    .values({ token, label, expiresAt })
    .returning();
  return row;
}

export async function getActiveUploadSession(token: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(uploadSessions)
    .where(and(eq(uploadSessions.token, token), gt(uploadSessions.expiresAt, new Date())))
    .limit(1);
  return rows[0] ?? null;
}

export interface MediaInput {
  url: string;
  pathname: string;
  contentType?: string | null;
  size?: number | null;
  width?: number | null;
  height?: number | null;
  originalName?: string | null;
  note?: string | null;
  source: "upload-link" | "url-import";
  uploadSessionId?: number | null;
}

/** Idempotent: the same blob reported twice (callback + browser) is one row. */
export async function recordMedia(input: MediaInput) {
  const db = getDb();
  const [row] = await db
    .insert(blogMedia)
    .values(input)
    .onConflictDoUpdate({
      target: blogMedia.url,
      set: {
        ...(input.width ? { width: input.width } : {}),
        ...(input.height ? { height: input.height } : {}),
        ...(input.note ? { note: input.note } : {}),
        ...(input.originalName ? { originalName: input.originalName } : {}),
      },
    })
    .returning();
  return row;
}

export async function listMedia(options: { uploadSessionId?: number; limit?: number } = {}) {
  const db = getDb();
  const query = db
    .select()
    .from(blogMedia)
    .where(options.uploadSessionId ? eq(blogMedia.uploadSessionId, options.uploadSessionId) : undefined)
    .orderBy(desc(blogMedia.createdAt))
    .limit(Math.min(options.limit ?? 50, 200));
  return query;
}

// --- Import from a public URL ---

function isPrivateAddress(address: string): boolean {
  const v4 = address.startsWith("::ffff:") ? address.slice(7) : address;
  if (isIP(v4) === 4) {
    const [a, b] = v4.split(".").map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  const v6 = address.toLowerCase();
  return v6 === "::" || v6 === "::1" || v6.startsWith("fc") || v6.startsWith("fd") || v6.startsWith("fe80");
}

async function assertPublicHttpsUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (url.protocol !== "https:") throw new Error("Only https:// links can be imported");
  if (url.username || url.password) throw new Error("Links with credentials aren't allowed");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error("That link points to a private network address");
  }
  return url;
}

function fileNameFrom(url: URL, contentType: string): string {
  const base = url.pathname.split("/").pop()?.replace(/[^\w.-]+/g, "-").slice(-80) || "image";
  const ext = contentType.split("/")[1]?.replace("quicktime", "mov").replace("jpeg", "jpg");
  return /\.[a-z0-9]{2,5}$/i.test(base) ? base : `${base}.${ext ?? "bin"}`;
}

/**
 * Copy a photo or video from a public https link (e.g. a Google Drive or
 * Dropbox direct link) into the site's storage. Private/internal addresses
 * are refused, every redirect hop is re-checked, and size is capped.
 */
export async function importMediaFromUrl(rawUrl: string, note?: string | null) {
  let url = await assertPublicHttpsUrl(rawUrl);
  let response: Response | null = null;
  for (let hop = 0; hop < 4; hop++) {
    response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(20_000) });
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      url = await assertPublicHttpsUrl(new URL(response.headers.get("location")!, url).toString());
      continue;
    }
    break;
  }
  if (!response || !response.ok || !response.body) {
    throw new Error(`Couldn't download the file (HTTP ${response?.status ?? "error"})`);
  }

  const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!UPLOAD_TYPES.includes(contentType)) {
    throw new Error(
      `That link returned "${contentType || "unknown"}", not a photo or video. Use a direct link to the file (for Google Drive, the file must be shared publicly).`
    );
  }
  const declared = Number(response.headers.get("content-length") ?? 0);
  if (declared > MAX_IMPORT_BYTES) throw new Error("File is larger than 25 MB");

  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_IMPORT_BYTES) {
      await reader.cancel();
      throw new Error("File is larger than 25 MB");
    }
    chunks.push(value);
  }
  const buffer = Buffer.concat(chunks);

  const blob = await put(`blog-uploads/imported/${fileNameFrom(url, contentType)}`, buffer, {
    access: "public",
    contentType,
    addRandomSuffix: true,
  });

  return recordMedia({
    url: blob.url,
    pathname: blob.pathname,
    contentType,
    size: buffer.byteLength,
    originalName: fileNameFrom(url, contentType),
    note: note ?? null,
    source: "url-import",
  });
}

// --- Thumbnails Claude can look at ---

/**
 * A small JPEG of a stored photo (via Next's image optimizer), base64-encoded
 * for an MCP image result. Returns null for videos or if it can't be made.
 */
export async function getThumbnail(
  origin: string,
  imageUrl: string,
  width: 640 | 828 = 640
): Promise<{ data: string; mimeType: string } | null> {
  if (!isBlobUrl(imageUrl)) return null;
  try {
    const response = await fetch(
      `${origin}/_next/image?url=${encodeURIComponent(imageUrl)}&w=${width}&q=70`,
      { headers: { Accept: "image/jpeg,image/png;q=0.9" }, signal: AbortSignal.timeout(20_000) }
    );
    if (!response.ok) return null;
    const mimeType = (response.headers.get("content-type") ?? "image/jpeg").split(";")[0];
    if (!mimeType.startsWith("image/")) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.byteLength > 1_500_000) return null;
    return { data: bytes.toString("base64"), mimeType };
  } catch {
    return null;
  }
}
