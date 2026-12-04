import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { blogMedia, blogPosts, inflatables } from "@/lib/db/schema";
import type { BlogMediaItem, BlogPost } from "@/lib/db/schema";
import {
  POST_TYPES,
  formatPostDateTime,
  getPostState,
  getPostUrl,
  slugify,
  zonedInputToDate,
} from "@/lib/blog";
import {
  blogPostInputSchema,
  blogPostUpdateSchema,
  generatePreviewToken,
  isBlogPublic,
  isSlugTaken,
  toBlogPostValues,
} from "@/lib/blog-server";
import { findBrokenImages, lintPost, postImageUrls, type LintReport } from "@/lib/blog-lint";
import {
  createUploadSession,
  getThumbnail,
  importMediaFromUrl,
  listMedia,
} from "@/lib/blog-media";
import { getInflatableCategories } from "@/lib/categories";
import { BLOG_GUIDE, MCP_INSTRUCTIONS } from "./guide";

// The Jersey Jumpy blog as MCP tools, for the Claude connector at /api/mcp.

interface ServerContext {
  origin: string;
}

// --- result helpers ---

function ok(data: unknown, extra: CallToolResult["content"] = []): CallToolResult {
  return {
    content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }, ...extra],
  };
}

function fail(message: string): CallToolResult {
  return { content: [{ type: "text", text: message }], isError: true };
}

function safely<A>(handler: (args: A) => Promise<CallToolResult>) {
  return async (args: A): Promise<CallToolResult> => {
    try {
      return await handler(args);
    } catch (err) {
      return fail(err instanceof Error ? err.message : "Something went wrong");
    }
  };
}

// --- shared lookups ---

async function getPost(id: number) {
  const db = getDb();
  const rows = await db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
  return rows[0] ?? null;
}

async function activeInflatableSlugs(): Promise<Set<string>> {
  const db = getDb();
  const rows = await db.select({ slug: inflatables.slug }).from(inflatables).where(eq(inflatables.isActive, true));
  return new Set(rows.map((r) => r.slug));
}

async function resolveInflatableId(ref: string | number | null | undefined): Promise<number | null | undefined> {
  if (ref === undefined) return undefined;
  if (ref === null || ref === "") return null;
  const db = getDb();
  const rows = await db
    .select({ id: inflatables.id })
    .from(inflatables)
    .where(typeof ref === "number" || /^\d+$/.test(ref) ? eq(inflatables.id, Number(ref)) : eq(inflatables.slug, ref))
    .limit(1);
  if (!rows[0]) throw new Error(`No inflatable matches "${ref}". Use a slug or id from list_inflatables.`);
  return rows[0].id;
}

async function featuredSummary(id: number | null) {
  if (!id) return null;
  const db = getDb();
  const rows = await db
    .select({ id: inflatables.id, slug: inflatables.slug, name: inflatables.name })
    .from(inflatables)
    .where(eq(inflatables.id, id))
    .limit(1);
  return rows[0] ?? null;
}

function describePost(post: BlogPost, origin: string, full: boolean) {
  const state = getPostState(post);
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    post_type: post.postType,
    state,
    publish_at_nj: post.publishAt ? formatPostDateTime(post.publishAt) : null,
    publish_at_iso: post.publishAt ? new Date(post.publishAt).toISOString() : null,
    preview_url: `${origin}/blog/preview/${post.previewToken}`,
    public_url: getPostUrl(post.slug),
    updated_at: post.updatedAt?.toISOString() ?? null,
    ...(full
      ? {
          summary: post.summary,
          content: post.content,
          seasonal_tip: post.seasonalTip,
          cover_image_url: post.coverImageUrl,
          cover_image_alt: post.coverImageAlt,
          gallery: post.gallery ?? [],
          faqs: post.faqs ?? [],
          featured_inflatable_id: post.featuredInflatableId,
          author_name: post.authorName,
          meta_title: post.metaTitle,
          meta_description: post.metaDescription,
        }
      : {}),
  };
}

async function review(post: BlogPost, checkImages: boolean): Promise<LintReport & { broken_images?: string[] }> {
  const report = lintPost(post, await activeInflatableSlugs());
  if (!checkImages) return report;
  const broken = await findBrokenImages(postImageUrls(post));
  if (broken.length) report.errors.push(...broken.map((u) => `Image can't be loaded: ${u}`));
  return { ...report, broken_images: broken };
}

function describeMedia(m: BlogMediaItem) {
  const orientation =
    m.width && m.height ? (m.width > m.height * 1.1 ? "landscape" : m.height > m.width * 1.1 ? "portrait" : "square") : null;
  return {
    id: m.id,
    url: m.url,
    type: m.contentType?.startsWith("video/") ? "video" : "image",
    width: m.width,
    height: m.height,
    orientation,
    note: m.note,
    original_name: m.originalName,
    upload_session_id: m.uploadSessionId,
    added: m.createdAt ? formatPostDateTime(m.createdAt) : null,
  };
}

async function thumbnails(origin: string, items: { id: number | string; url: string }[], width: 640 | 828) {
  const blocks: CallToolResult["content"] = [];
  const results = await Promise.all(items.map((i) => getThumbnail(origin, i.url, width)));
  results.forEach((thumb, idx) => {
    if (!thumb) return;
    blocks.push({ type: "text", text: `Photo ${items[idx].id}: ${items[idx].url}` });
    blocks.push({ type: "image", data: thumb.data, mimeType: thumb.mimeType });
  });
  return blocks;
}

/** "2026-12-01 06:00" / "2026-12-01T06:00" = New Jersey time; ISO with Z/offset also accepted. */
function parsePublishAt(value: string): Date {
  const local = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})$/.exec(value.trim());
  const date = local ? zonedInputToDate(`${local[1]}T${local[2]}`) : new Date(value);
  if (!date || Number.isNaN(date.getTime())) {
    throw new Error('publish_at must look like "2026-12-01 06:00" (New Jersey time) or an ISO timestamp with offset.');
  }
  return date;
}

// --- input shapes ---

const postFields = {
  title: z.string().describe("Post title, 45-65 characters ideally."),
  slug: z.string().describe("URL part after /blog/. Lowercase words and dashes. Defaults from the title."),
  post_type: z.enum(POST_TYPES.map((t) => t.value) as [string, ...string[]]).describe("jumpy-of-the-month, season-recap or party-tips."),
  summary: z.string().describe('"The short version": 2-3 sentences that directly answer the post\'s main question. Max 320 characters.'),
  content: z.string().describe("Body in Markdown with layout blocks (see get_blog_guide). Stored exactly as given."),
  seasonal_tip: z.string().describe('One concrete, timely tip, shown in a "Jumpy tip" callout.'),
  cover_image_url: z.string().nullable().describe("Cover photo URL from list_media/import_media_from_url, or null to remove."),
  cover_image_alt: z.string().describe("Alt text for the cover photo."),
  gallery: z
    .array(z.object({ url: z.string(), alt: z.string(), caption: z.string().optional() }))
    .describe('Photos shown after the body under "Photos from real Jersey Jumpy parties". Replaces the whole list.'),
  faqs: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .describe("3-5 FAQs with direct answers (rendered on the page and as FAQ structured data). Replaces the whole list."),
  featured_inflatable: z
    .union([z.string(), z.number()])
    .nullable()
    .describe("Slug or id of the featured unit (adds the at-a-glance card). Required for jumpy-of-the-month."),
  author_name: z.string().describe('Byline, e.g. "Joe". Defaults to "Jersey Jumpy".'),
  meta_title: z.string().describe('Full search result title, used exactly as written (<= 60 characters). If empty, the title plus " | Jersey Jumpy" is used.'),
  meta_description: z.string().describe("Search result description, 120-160 characters. Defaults to the summary."),
};

function optionalShape<T extends Record<string, z.ZodType>>(shape: T) {
  return Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, v.optional()])) as {
    [K in keyof T]: z.ZodOptional<T[K]>;
  };
}

type PostFieldArgs = {
  [K in keyof typeof postFields]?: z.infer<(typeof postFields)[K]>;
};

async function toInput(args: PostFieldArgs) {
  const input: Record<string, unknown> = {};
  const map: [keyof PostFieldArgs, string][] = [
    ["title", "title"],
    ["slug", "slug"],
    ["post_type", "postType"],
    ["summary", "summary"],
    ["content", "content"],
    ["seasonal_tip", "seasonalTip"],
    ["cover_image_url", "coverImageUrl"],
    ["cover_image_alt", "coverImageAlt"],
    ["gallery", "gallery"],
    ["faqs", "faqs"],
    ["author_name", "authorName"],
    ["meta_title", "metaTitle"],
    ["meta_description", "metaDescription"],
  ];
  for (const [from, to] of map) {
    if (args[from] !== undefined) input[to] = args[from];
  }
  if (typeof input.slug === "string") input.slug = slugify(input.slug);
  const featured = await resolveInflatableId(args.featured_inflatable);
  if (featured !== undefined) input.featuredInflatableId = featured;
  return input;
}

function zodMessage(error: z.ZodError) {
  return `Invalid input:\n${z.prettifyError(error)}`;
}

// --- server ---

export function createBlogMcpServer({ origin }: ServerContext): McpServer {
  const server = new McpServer(
    { name: "jersey-jumpy-blog", title: "Jersey Jumpy Blog", version: "1.0.0" },
    { instructions: MCP_INSTRUCTIONS }
  );

  server.registerTool(
    "get_blog_guide",
    {
      title: "Blog guide",
      description: "How to write and lay out Jersey Jumpy posts: workflow, voice, templates, SEO/AEO checklist, layout block syntax (galleries, photos beside text, callouts, buttons) and an NJ seasonal calendar. Read before writing.",
      annotations: { readOnlyHint: true },
    },
    async () => ok(BLOG_GUIDE)
  );

  server.registerTool(
    "list_inflatables",
    {
      title: "List inflatables",
      description: "Active inflatables with slug, size, space needed, capacity, price and URLs. Use these facts verbatim; never guess them.",
      inputSchema: { category: z.string().optional().describe("Filter: 13x13-bouncers, castle-bouncers, combo-bouncers, wet-dry-slides, obstacle-courses.") },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ category }: { category?: string }) => {
      const db = getDb();
      const rows = await db.select().from(inflatables).where(eq(inflatables.isActive, true)).orderBy(asc(inflatables.name));
      const list = rows
        .filter((r) => !category || getInflatableCategories(r).includes(category))
        .map((r) => ({
          id: r.id,
          slug: r.slug,
          name: r.name,
          subtitle: r.subtitle,
          categories: getInflatableCategories(r),
          price_from: r.price,
          size: [r.width, r.length, r.height].filter(Boolean).join(" x ") || null,
          space_required: r.spaceRequired,
          capacity: {
            ages_2_4: r.capacityAges2to4,
            ages_4_7: r.capacityAges4to7,
            ages_7_10: r.capacityAges7to10,
            ages_10_plus: r.capacityAges10Plus,
          },
          wet_capable: r.canUseWater,
          has_pool: r.hasPool,
          has_slide: r.hasSlide,
          url: `https://jerseyjumpy.com/inflatables/${r.slug}`,
          image_url: r.mainImageUrl,
        }));
      return ok(list);
    })
  );

  server.registerTool(
    "get_inflatable",
    {
      title: "Get inflatable",
      description: "Full details for one inflatable, including its description, setup and power notes, adult rules and photo/video URLs.",
      inputSchema: { slug: z.string() },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ slug }: { slug: string }) => {
      const db = getDb();
      const rows = await db.select().from(inflatables).where(eq(inflatables.slug, slug)).limit(1);
      const r = rows[0];
      if (!r) return fail(`No inflatable with slug "${slug}".`);
      return ok({
        ...r,
        categories: getInflatableCategories(r),
        url: `https://jerseyjumpy.com/inflatables/${r.slug}`,
      });
    })
  );

  server.registerTool(
    "list_posts",
    {
      title: "List posts",
      description: "Blog posts with their state (draft, scheduled, live), publish time in New Jersey time and preview links. Also reports whether the blog is switched on for the public.",
      inputSchema: { state: z.enum(["all", "draft", "scheduled", "live"]).optional() },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ state }: { state?: "all" | "draft" | "scheduled" | "live" }) => {
      const db = getDb();
      const rows = await db.select().from(blogPosts).orderBy(desc(blogPosts.publishAt), desc(blogPosts.createdAt));
      const posts = rows
        .map((p) => describePost(p, origin, false))
        .filter((p) => !state || state === "all" || p.state === state);
      return ok({
        blog_public: await isBlogPublic(),
        note: "While blog_public is false, even live posts are only visible through preview links (an admin turns the blog on in Settings).",
        posts,
      });
    })
  );

  server.registerTool(
    "get_post",
    {
      title: "Get post",
      description: "One post with every field exactly as stored (body Markdown verbatim), its preview link and a validation report.",
      inputSchema: { id: z.number().int().optional(), slug: z.string().optional() },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ id, slug }: { id?: number; slug?: string }) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(blogPosts)
        .where(id ? eq(blogPosts.id, id) : eq(blogPosts.slug, slug ?? ""))
        .limit(1);
      const post = rows[0];
      if (!post) return fail("Post not found.");
      return ok({
        ...describePost(post, origin, true),
        featured_inflatable: await featuredSummary(post.featuredInflatableId),
        validation: await review(post, false),
      });
    })
  );

  server.registerTool(
    "create_post",
    {
      title: "Create post (draft)",
      description: "Create a new blog post as a draft. Returns its id, preview_url and a validation report. Nothing is public until schedule_post.",
      inputSchema: { ...optionalShape(postFields), title: postFields.title, post_type: postFields.post_type },
    },
    safely(async (args: PostFieldArgs) => {
      if (!args.title || !args.post_type) return fail("title and post_type are required.");
      const parsed = blogPostInputSchema.safeParse({ ...(await toInput(args)), status: "draft" });
      if (!parsed.success) return fail(zodMessage(parsed.error));
      const slug = parsed.data.slug || slugify(parsed.data.title);
      if (await isSlugTaken(slug)) return fail(`Another post already uses the URL "${slug}". Pass a different slug.`);

      const db = getDb();
      const [post] = await db
        .insert(blogPosts)
        .values({
          ...toBlogPostValues(parsed.data),
          title: parsed.data.title,
          status: "draft",
          slug,
          previewToken: generatePreviewToken(),
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();
      return ok({ created: describePost(post, origin, false), validation: await review(post, true) });
    })
  );

  server.registerTool(
    "update_post",
    {
      title: "Update post",
      description: "Change any fields of a post; fields you leave out stay as they are. gallery and faqs replace their whole lists. Use edit_post_text for small wording changes. Doesn't change publish status (use schedule_post).",
      inputSchema: { id: z.number().int(), ...optionalShape(postFields) },
      annotations: { idempotentHint: true },
    },
    safely(async ({ id, ...args }: PostFieldArgs & { id: number }) => {
      const existing = await getPost(id);
      if (!existing) return fail("Post not found.");
      const parsed = blogPostUpdateSchema.safeParse(await toInput(args));
      if (!parsed.success) return fail(zodMessage(parsed.error));
      if (parsed.data.slug && (await isSlugTaken(parsed.data.slug, id))) {
        return fail(`Another post already uses the URL "${parsed.data.slug}".`);
      }
      const warning =
        parsed.data.slug && parsed.data.slug !== existing.slug && getPostState(existing) === "live"
          ? "This post is live: changing its URL breaks links already shared."
          : undefined;

      const db = getDb();
      const [post] = await db
        .update(blogPosts)
        .set({ ...toBlogPostValues(parsed.data, existing), updatedAt: new Date() })
        .where(eq(blogPosts.id, id))
        .returning();
      return ok({ updated: describePost(post, origin, false), warning, validation: await review(post, true) });
    })
  );

  server.registerTool(
    "edit_post_text",
    {
      title: "Edit exact text",
      description: "Word-perfect edit: replace old_text with new_text in one field. old_text must match exactly (including punctuation and line breaks) and appear exactly once unless replace_all is true. Use get_post first to copy the current text.",
      inputSchema: {
        id: z.number().int(),
        field: z.enum(["content", "summary", "seasonal_tip", "title", "meta_title", "meta_description", "cover_image_alt"]),
        old_text: z.string().min(1),
        new_text: z.string(),
        replace_all: z.boolean().optional(),
      },
    },
    safely(
      async ({ id, field, old_text, new_text, replace_all }: {
        id: number;
        field: "content" | "summary" | "seasonal_tip" | "title" | "meta_title" | "meta_description" | "cover_image_alt";
        old_text: string;
        new_text: string;
        replace_all?: boolean;
      }) => {
        const existing = await getPost(id);
        if (!existing) return fail("Post not found.");
        const column = ({
          content: "content",
          summary: "summary",
          seasonal_tip: "seasonalTip",
          title: "title",
          meta_title: "metaTitle",
          meta_description: "metaDescription",
          cover_image_alt: "coverImageAlt",
        } as const)[field];
        const current = (existing[column] as string | null) ?? "";
        const count = current.split(old_text).length - 1;
        if (count === 0) return fail(`old_text wasn't found in ${field}. Call get_post and copy the text exactly.`);
        if (count > 1 && !replace_all) {
          return fail(`old_text appears ${count} times in ${field}. Include more surrounding text, or set replace_all.`);
        }
        const next = replace_all ? current.split(old_text).join(new_text) : current.replace(old_text, () => new_text);

        const parsed = blogPostUpdateSchema.safeParse({ [column]: next });
        if (!parsed.success) return fail(zodMessage(parsed.error));
        const db = getDb();
        const [post] = await db
          .update(blogPosts)
          .set({ ...toBlogPostValues(parsed.data, existing), updatedAt: new Date() })
          .where(eq(blogPosts.id, id))
          .returning();

        const at = next.indexOf(new_text);
        return ok({
          replaced: replace_all ? count : 1,
          excerpt: at >= 0 ? next.slice(Math.max(0, at - 80), at + new_text.length + 80) : null,
          preview_url: `${origin}/blog/preview/${post.previewToken}`,
          validation: await review(post, false),
        });
      }
    )
  );

  server.registerTool(
    "validate_post",
    {
      title: "Validate post",
      description: "Check a post against the SEO, answer-engine and layout rules, and confirm every image loads. Errors block publishing; warnings are advice. Includes word count and the heading outline.",
      inputSchema: { id: z.number().int() },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ id }: { id: number }) => {
      const post = await getPost(id);
      if (!post) return fail("Post not found.");
      return ok(await review(post, true));
    })
  );

  server.registerTool(
    "schedule_post",
    {
      title: "Publish or schedule post",
      description: 'Publish now, schedule for later, or move back to draft. Only do this after the user approves the preview. publish_at is New Jersey time like "2026-12-01 06:00". Refuses if validate_post finds errors.',
      inputSchema: {
        id: z.number().int(),
        action: z.enum(["publish_now", "schedule", "unpublish"]),
        publish_at: z.string().optional().describe('For "schedule": New Jersey time, "YYYY-MM-DD HH:mm".'),
      },
    },
    safely(async ({ id, action, publish_at }: { id: number; action: "publish_now" | "schedule" | "unpublish"; publish_at?: string }) => {
      const post = await getPost(id);
      if (!post) return fail("Post not found.");
      const db = getDb();

      if (action === "unpublish") {
        const [updated] = await db
          .update(blogPosts)
          .set({ status: "draft", updatedAt: new Date() })
          .where(eq(blogPosts.id, id))
          .returning();
        return ok({ post: describePost(updated, origin, false), message: "Moved back to draft." });
      }

      let when = new Date();
      if (action === "schedule") {
        if (!publish_at) return fail("publish_at is required to schedule.");
        when = parsePublishAt(publish_at);
        if (when <= new Date()) return fail("publish_at is in the past. Use publish_now, or pick a future time.");
      }

      const report = await review(post, true);
      if (report.errors.length) {
        return fail(`Not published. Fix these first:\n- ${report.errors.join("\n- ")}`);
      }

      const [updated] = await db
        .update(blogPosts)
        .set({ status: "published", publishAt: when, updatedAt: new Date() })
        .where(eq(blogPosts.id, id))
        .returning();
      const isPublic = await isBlogPublic();
      return ok({
        post: describePost(updated, origin, false),
        message:
          action === "schedule"
            ? `Scheduled: goes live on its own ${formatPostDateTime(when)}.`
            : "Published.",
        note: isPublic ? undefined : "The blog is still switched off for the public, so the post is only visible through its preview link until an admin turns the blog on in Settings.",
        warnings: report.warnings,
      });
    })
  );

  server.registerTool(
    "new_preview_link",
    {
      title: "New preview link",
      description: "Replace a post's preview link (the old link stops working). Use if a link was shared with the wrong person.",
      inputSchema: { id: z.number().int() },
    },
    safely(async ({ id }: { id: number }) => {
      const db = getDb();
      const [post] = await db
        .update(blogPosts)
        .set({ previewToken: generatePreviewToken(), updatedAt: new Date() })
        .where(eq(blogPosts.id, id))
        .returning();
      if (!post) return fail("Post not found.");
      return ok({ preview_url: `${origin}/blog/preview/${post.previewToken}` });
    })
  );

  server.registerTool(
    "delete_post",
    {
      title: "Delete draft",
      description: "Permanently delete a draft. Scheduled or live posts can't be deleted here (unpublish them first, or use the admin).",
      inputSchema: { id: z.number().int() },
      annotations: { destructiveHint: true },
    },
    safely(async ({ id }: { id: number }) => {
      const post = await getPost(id);
      if (!post) return fail("Post not found.");
      if (getPostState(post) !== "draft") return fail("Only drafts can be deleted with this tool.");
      const db = getDb();
      await db.delete(blogPosts).where(eq(blogPosts.id, id));
      return ok(`Deleted draft "${post.title}".`);
    })
  );

  server.registerTool(
    "create_upload_link",
    {
      title: "Create photo upload link",
      description: "Make a page where the user (or Joe) can upload photos and videos from a phone or computer, with an optional note. Give them the url. Afterwards call list_media with the upload_session_id.",
      inputSchema: {
        label: z.string().optional().describe('Heading on the page, e.g. "Photos for the December recap".'),
        hours: z.number().int().min(1).max(336).optional().describe("How long the link works (default 72)."),
      },
    },
    safely(async ({ label, hours }: { label?: string; hours?: number }) => {
      const session = await createUploadSession(label?.slice(0, 255) ?? null, hours ?? 72);
      return ok({
        url: `${origin}/upload/${session.token}`,
        upload_session_id: session.id,
        expires_at_nj: formatPostDateTime(session.expiresAt),
        accepts: "JPEG, PNG, WebP, GIF photos and MP4/MOV/WebM videos up to 200 MB each",
      });
    })
  );

  server.registerTool(
    "list_media",
    {
      title: "List photos and videos",
      description: "Photos/videos in the blog library (newest first) with URL, size, orientation and the uploader's note. Set include_thumbnails to see up to 8 photos.",
      inputSchema: {
        upload_session_id: z.number().int().optional(),
        limit: z.number().int().min(1).max(200).optional(),
        include_thumbnails: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ upload_session_id, limit, include_thumbnails }: { upload_session_id?: number; limit?: number; include_thumbnails?: boolean }) => {
      const rows = await listMedia({ uploadSessionId: upload_session_id, limit: limit ?? 50 });
      const items = rows.map(describeMedia);
      const images = include_thumbnails
        ? await thumbnails(origin, items.filter((i) => i.type === "image").slice(0, 8).map((i) => ({ id: i.id, url: i.url })), 640)
        : [];
      return ok({ count: items.length, items }, images);
    })
  );

  server.registerTool(
    "view_media",
    {
      title: "View photos",
      description: "Look at up to 8 photos (by media id or URL) so you can write accurate alt text and captions and choose layouts.",
      inputSchema: {
        media_ids: z.array(z.number().int()).max(8).optional(),
        urls: z.array(z.string()).max(8).optional(),
        size: z.enum(["small", "large"]).optional().describe("small (640px, default) or large (828px)."),
      },
      annotations: { readOnlyHint: true },
    },
    safely(async ({ media_ids, urls, size }: { media_ids?: number[]; urls?: string[]; size?: "small" | "large" }) => {
      const items: { id: number | string; url: string }[] = [];
      if (media_ids?.length) {
        const db = getDb();
        const rows = await db.select().from(blogMedia).where(inArray(blogMedia.id, media_ids));
        items.push(...rows.map((r) => ({ id: r.id, url: r.url })));
      }
      for (const url of urls ?? []) items.push({ id: url, url });
      if (items.length === 0) return fail("Pass media_ids or urls.");
      const blocks = await thumbnails(origin, items.slice(0, 8), size === "large" ? 828 : 640);
      if (blocks.length === 0) return fail("Couldn't load those photos (videos and images outside the site's storage can't be previewed).");
      return { content: blocks };
    })
  );

  server.registerTool(
    "import_media_from_url",
    {
      title: "Import photo from link",
      description: "Copy a photo or video from a public https link (e.g. a Dropbox or public Google Drive direct link) into the blog library. Returns its new URL to use in posts.",
      inputSchema: { url: z.string(), note: z.string().optional() },
    },
    safely(async ({ url, note }: { url: string; note?: string }) => {
      const media = await importMediaFromUrl(url, note);
      return ok(describeMedia(media));
    })
  );

  return server;
}
