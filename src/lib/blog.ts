import type { BlogPost } from "@/lib/db/schema";
import { directivesToMarkdown } from "@/lib/blog-directives";

// Pure blog helpers, safe to import from client components (no DB access).

export const SITE_URL = "https://jerseyjumpy.com";
export const BLOG_URL = `${SITE_URL}/blog`;

// Publish times are entered and displayed in New Jersey time regardless of
// where the editor's browser is.
export const BLOG_TIME_ZONE = "America/New_York";

export const BLOG_ENABLED_SETTING = "blog_enabled";

export const POST_TYPES: { value: string; label: string }[] = [
  { value: "jumpy-of-the-month", label: "Jumpy of the Month" },
  { value: "season-recap", label: "Season Recap" },
  { value: "party-tips", label: "Party Tips" },
];

export const POST_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  POST_TYPES.map((t) => [t.value, t.label])
);

export const POST_STATUSES = ["draft", "published"] as const;
export type PostStatus = (typeof POST_STATUSES)[number];

export type PostState = "draft" | "scheduled" | "live";

export function isBlogEnabled(settings: Record<string, string>): boolean {
  return settings[BLOG_ENABLED_SETTING] === "true";
}

/**
 * Draft: never public. Scheduled: published with a future publish time.
 * Live: published and the publish time has passed.
 */
export function getPostState(
  post: Pick<BlogPost, "status" | "publishAt">,
  now: Date = new Date()
): PostState {
  if (post.status !== "published") return "draft";
  if (post.publishAt && new Date(post.publishAt) > now) return "scheduled";
  return "live";
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function formatPostDate(date: Date | string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: BLOG_TIME_ZONE,
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(date));
}

export function formatPostDateTime(date: Date | string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: BLOG_TIME_ZONE,
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(date));
}

// "December 2026", used for the "Jumpy of the Month" label.
export function formatPostMonth(date: Date | string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: BLOG_TIME_ZONE,
    year: "numeric",
    month: "long",
  }).format(new Date(date));
}

export function readingTimeMinutes(markdown: string): number {
  const words = markdown.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

// Strip markdown syntax so it can be used in meta descriptions and feeds.
export function markdownToPlainText(markdown: string): string {
  return directivesToMarkdown(markdown)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/^\s*(-{3,}|\|?[\s:|-]+\|[\s:|-]*)$/gm, "")
    .replace(/[*_`~]+/g, "")
    .replace(/\|/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export function getPostDescription(
  post: Pick<BlogPost, "metaDescription" | "summary" | "content">
): string {
  return (
    post.metaDescription?.trim() ||
    post.summary?.trim() ||
    truncate(markdownToPlainText(post.content), 160)
  );
}

export function getPostUrl(slug: string): string {
  return `${BLOG_URL}/${slug}`;
}

// --- Images in post bodies ---

const BLOB_HOST_SUFFIX = ".public.blob.vercel-storage.com";
const OPTIMIZED_WIDTHS = [640, 828, 1080, 1200, 1920];

export function isBlobUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.hostname.endsWith(BLOB_HOST_SUFFIX);
  } catch {
    return false;
  }
}

/**
 * src/srcSet for a body image. Photos in the site's Blob store go through
 * Next's image optimizer (resized, modern formats) without needing their
 * dimensions up front; anything else is used as-is.
 */
export function optimizedImage(url: string): { src: string; srcSet?: string } {
  if (!isBlobUrl(url)) return { src: url };
  const at = (w: number) => `/_next/image?url=${encodeURIComponent(url)}&w=${w}&q=75`;
  return {
    src: at(1080),
    srcSet: OPTIMIZED_WIDTHS.map((w) => `${at(w)} ${w}w`).join(", "),
  };
}

// --- Time zone conversion for the admin's datetime-local input ---

function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);
  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second")
  );
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** "2026-12-01T06:00" in New Jersey time -> the matching UTC instant. */
export function zonedInputToDate(
  value: string,
  timeZone: string = BLOG_TIME_ZONE
): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  // Two passes so times near a DST change resolve to the right offset.
  let utc = wall - timeZoneOffsetMs(new Date(wall), timeZone);
  utc = wall - timeZoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

/** A UTC instant -> "2026-12-01T06:00" in New Jersey time. */
export function dateToZonedInput(
  date: Date | string,
  timeZone: string = BLOG_TIME_ZONE
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(date));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}
