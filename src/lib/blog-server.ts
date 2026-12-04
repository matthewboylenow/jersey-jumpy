import { randomBytes } from "crypto";
import { and, desc, eq, inArray, lte, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { blogPosts, inflatables } from "@/lib/db/schema";
import type { BlogPost, NewBlogPost } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import { POST_STATUSES, POST_TYPES, isBlogEnabled } from "@/lib/blog";
import { findDirectives } from "@/lib/blog-directives";
import type { InlineInflatable } from "@/components/blog/BlogMarkdown";

// Server-only blog queries and input validation.

export async function isBlogPublic(): Promise<boolean> {
  return isBlogEnabled(await getSettings());
}

// Evaluated by the database so scheduled posts appear the moment they're due.
const isLive = and(
  eq(blogPosts.status, "published"),
  lte(blogPosts.publishAt, sql`now()`)
);

export async function getLivePosts(options: { limit?: number; excludeId?: number } = {}) {
  const db = getDb();
  const query = db
    .select()
    .from(blogPosts)
    .where(
      options.excludeId ? and(isLive, ne(blogPosts.id, options.excludeId)) : isLive
    )
    .orderBy(desc(blogPosts.publishAt));
  return options.limit ? query.limit(options.limit) : query;
}

export async function getLivePostBySlug(slug: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(blogPosts)
    .where(and(eq(blogPosts.slug, slug), isLive))
    .limit(1);
  return rows[0] ?? null;
}

export async function getPostByPreviewToken(token: string) {
  const db = getDb();
  const rows = await db
    .select()
    .from(blogPosts)
    .where(eq(blogPosts.previewToken, token))
    .limit(1);
  return rows[0] ?? null;
}

export async function getInflatableById(id: number | null) {
  if (!id) return null;
  const db = getDb();
  const rows = await db
    .select()
    .from(inflatables)
    .where(eq(inflatables.id, id))
    .limit(1);
  return rows[0] ?? null;
}

/** Inflatables a post body embeds with ::inflatable{slug="…"}, keyed by slug. */
export async function getInlineInflatables(
  content: string
): Promise<Record<string, InlineInflatable>> {
  const slugs = [
    ...new Set(
      findDirectives(content)
        .filter((d) => d.name === "inflatable" && d.attrs.slug)
        .map((d) => d.attrs.slug)
    ),
  ];
  if (slugs.length === 0) return {};
  const db = getDb();
  const rows = await db
    .select({
      slug: inflatables.slug,
      name: inflatables.name,
      subtitle: inflatables.subtitle,
      mainImageUrl: inflatables.mainImageUrl,
      price: inflatables.price,
      spaceRequired: inflatables.spaceRequired,
    })
    .from(inflatables)
    .where(and(inArray(inflatables.slug, slugs), eq(inflatables.isActive, true)));
  return Object.fromEntries(rows.map((r) => [r.slug, r]));
}

export function generatePreviewToken(): string {
  return randomBytes(24).toString("base64url");
}

// --- Admin input validation (also the contract a future MCP connector uses) ---

// next/image only serves images from the site's Vercel Blob store (see
// next.config.ts), so cover and gallery images must live there.
const blobImageUrl = z
  .url({ protocol: /^https$/ })
  .refine((url) => new URL(url).hostname.endsWith(".public.blob.vercel-storage.com"), {
    message: "Image must be uploaded to the site's image storage",
  });

// Empty strings are stored as null. The transform sits inside .optional() so
// a field left out of a partial update stays out (and isn't cleared).
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v ? v : null))
    .optional();

export const blogPostInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(255),
  slug: z
    .string()
    .trim()
    .max(255)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug can only use lowercase letters, numbers and dashes")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  postType: z.enum(POST_TYPES.map((t) => t.value) as [string, ...string[]]),
  summary: optionalText(600),
  content: z.string().max(100_000).optional(),
  seasonalTip: optionalText(2000),
  coverImageUrl: blobImageUrl.nullable().optional(),
  coverImageAlt: optionalText(255),
  gallery: z
    .array(
      z.object({
        url: blobImageUrl,
        alt: z.string().trim().min(1, "Every photo needs alt text").max(255),
        caption: z.string().trim().max(300).optional(),
      })
    )
    .max(40)
    .optional(),
  faqs: z
    .array(
      z.object({
        question: z.string().trim().min(1).max(300),
        answer: z.string().trim().min(1).max(2000),
      })
    )
    .max(20)
    .optional(),
  featuredInflatableId: z.number().int().positive().nullable().optional(),
  authorName: optionalText(255),
  metaTitle: optionalText(255),
  metaDescription: optionalText(500),
  status: z.enum(POST_STATUSES),
  publishAt: z.iso.datetime({ offset: true }).nullable().optional(),
});

// No .default()s above: zod applies defaults even to fields missing from a
// partial update, which would wipe them. Column defaults cover creates.
export const blogPostUpdateSchema = blogPostInputSchema.partial();

export type BlogPostInput = z.infer<typeof blogPostInputSchema>;

/**
 * Turn validated (possibly partial) input into column values. `existing` is
 * the current row on update, so publishing keeps an already-set schedule.
 */
export function toBlogPostValues(
  input: Partial<BlogPostInput>,
  existing?: Pick<BlogPost, "publishAt"> | null
): Partial<NewBlogPost> {
  const { publishAt, slug, ...rest } = input;
  const values: Partial<NewBlogPost> = { ...rest };
  if (slug) values.slug = slug;
  if (publishAt !== undefined) {
    values.publishAt = publishAt ? new Date(publishAt) : null;
  }

  // Publishing without a date means "publish now".
  const effectivePublishAt =
    values.publishAt !== undefined ? values.publishAt : existing?.publishAt ?? null;
  if (input.status === "published" && !effectivePublishAt) {
    values.publishAt = new Date();
  }
  return values;
}

export async function isSlugTaken(slug: string, excludeId?: number) {
  const db = getDb();
  const rows = await db
    .select({ id: blogPosts.id })
    .from(blogPosts)
    .where(
      excludeId
        ? and(eq(blogPosts.slug, slug), ne(blogPosts.id, excludeId))
        : eq(blogPosts.slug, slug)
    )
    .limit(1);
  return rows.length > 0;
}
