import type { BlogFaq, BlogImage } from "@/lib/db/schema";
import { BLOG_DIRECTIVES, directivesToMarkdown, findDirectives } from "@/lib/blog-directives";
import { isBlobUrl, markdownToPlainText, readingTimeMinutes } from "@/lib/blog";

// Checks a post against the blog's SEO/answer-engine and layout rules.
// Errors block publishing; warnings are advice.

export interface LintablePost {
  title: string;
  postType: string;
  summary: string | null;
  content: string;
  seasonalTip?: string | null;
  coverImageUrl: string | null;
  coverImageAlt: string | null;
  gallery: BlogImage[] | null;
  faqs: BlogFaq[] | null;
  featuredInflatableId: number | null;
  metaTitle: string | null;
  metaDescription: string | null;
}

export interface LintReport {
  errors: string[];
  warnings: string[];
  stats: {
    words: number;
    readingMinutes: number;
    bodyImages: number;
    galleryImages: number;
    faqs: number;
    outline: string[];
  };
}

const REQUIRED_ATTRS: Record<string, string[]> = {
  image: ["src"],
  split: ["src"],
  video: ["src"],
  button: ["href"],
  inflatable: ["slug"],
};

export function lintPost(post: LintablePost, knownInflatableSlugs: Set<string>): LintReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const content = post.content ?? "";
  const lines = content.split("\n");

  // Headings outline (outside fenced code).
  const outline: string[] = [];
  let lastLevel = 1;
  lines.forEach((line, i) => {
    const m = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (!m) return;
    const level = m[1].length;
    outline.push(`${"  ".repeat(Math.max(0, level - 2))}${"#".repeat(level)} ${m[2]}`);
    if (level === 1) warnings.push(`Line ${i + 1}: "# ${m[2]}" is an h1; the post title is the only h1, so use "##".`);
    if (level > lastLevel + 1 && lastLevel >= 1) {
      warnings.push(`Line ${i + 1}: heading jumps from h${lastLevel} to h${level}; don't skip levels.`);
    }
    lastLevel = Math.max(level, 2);
  });

  // Layout blocks: known names, required attributes, balanced containers.
  const directives = findDirectives(content);
  for (const d of directives) {
    if (!(d.name in BLOG_DIRECTIVES)) {
      errors.push(`Line ${d.line}: unknown layout block "${d.name}". Use: ${Object.keys(BLOG_DIRECTIVES).join(", ")}.`);
      continue;
    }
    for (const attr of REQUIRED_ATTRS[d.name] ?? []) {
      if (!d.attrs[attr]) errors.push(`Line ${d.line}: ::${d.name} needs ${attr}="…".`);
    }
    if ((d.name === "image" || d.name === "split") && d.attrs.src && !d.attrs.alt) {
      errors.push(`Line ${d.line}: ::${d.name} photo needs alt="…".`);
    }
    if (d.name === "inflatable" && d.attrs.slug && !knownInflatableSlugs.has(d.attrs.slug)) {
      errors.push(`Line ${d.line}: no active inflatable with slug "${d.attrs.slug}" (see list_inflatables).`);
    }
  }
  const opens = lines.filter((l) => /^\s*:::+\w/.test(l)).length;
  const closes = lines.filter((l) => /^\s*:::+\s*$/.test(l)).length;
  if (opens !== closes) {
    errors.push(`Layout blocks aren't balanced: ${opens} ":::name" openings vs ${closes} ":::" closings.`);
  }

  // Photos in the body (Markdown and ::image/::split/gallery entries).
  const flat = directivesToMarkdown(content);
  const bodyImages = [...flat.matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)];
  bodyImages.forEach((m, i) => {
    if (!m[1].trim()) errors.push(`Body photo ${i + 1} (${m[2]}) has no alt text.`);
    if (!/^https:\/\//.test(m[2])) errors.push(`Body photo ${i + 1} must be an https URL.`);
    else if (!isBlobUrl(m[2])) {
      warnings.push(`Body photo ${i + 1} isn't in the site's storage, so it won't be optimized and could disappear. Import it with import_media_from_url.`);
    }
  });
  if (/^\s*<\/?[a-z][^>]*>/im.test(content)) {
    warnings.push("Raw HTML in the body is ignored. Use Markdown or layout blocks instead.");
  }

  // Basics.
  const plain = markdownToPlainText(content);
  const words = plain ? plain.split(/\s+/).length : 0;
  if (!post.title.trim()) errors.push("Title is empty.");
  else if (post.title.length > 70) warnings.push(`Title is ${post.title.length} characters; aim for 45-65.`);
  if (words < 50) errors.push(`Body has only ${words} words.`);
  else if (words < (post.postType === "party-tips" ? 400 : 600)) {
    warnings.push(`Body is ${words} words; aim for ${post.postType === "party-tips" ? "400+" : "600-1,200"}.`);
  }
  if (!outline.some((h) => h.startsWith("## "))) warnings.push('No "##" section headings.');
  if (!/\]\((?:https:\/\/jerseyjumpy\.com)?\/(?:inflatables|contact|party-packages|faqs)/.test(content) &&
      !directives.some((d) => d.name === "inflatable" || (d.name === "button" && d.attrs.href?.startsWith("/")))) {
    warnings.push("No internal links (e.g. /inflatables/<slug>, /contact, /party-packages).");
  }

  // Answer-engine fields.
  const summary = post.summary?.trim() ?? "";
  if (!summary) warnings.push('No summary ("The short version"). Add 2-3 sentences that answer the post\'s main question.');
  else if (summary.length > 320) warnings.push(`Summary is ${summary.length} characters; keep it under 320.`);
  const faqs = post.faqs ?? [];
  if (faqs.length < 3) warnings.push(`${faqs.length} FAQs; 3-5 help Google and AI assistants.`);
  if (post.postType === "jumpy-of-the-month" && !post.featuredInflatableId) {
    errors.push("Jumpy of the Month posts need featured_inflatable.");
  }

  // SEO + sharing.
  if (post.metaTitle && post.metaTitle.length > 60) warnings.push(`meta_title is ${post.metaTitle.length} characters; keep it to 60.`);
  const description = post.metaDescription?.trim() || summary;
  if (description && (description.length < 70 || description.length > 160)) {
    warnings.push(`Search description is ${description.length} characters (${post.metaDescription ? "meta_description" : "from summary"}); aim for 120-160.`);
  }
  if (!post.coverImageUrl) warnings.push("No cover photo (used at the top and when shared on Facebook).");
  else if (!post.coverImageAlt?.trim()) errors.push("Cover photo needs cover_image_alt.");

  (post.gallery ?? []).forEach((img, i) => {
    if (!img.alt?.trim()) errors.push(`Gallery photo ${i + 1} has no alt text.`);
  });

  return {
    errors,
    warnings,
    stats: {
      words,
      readingMinutes: readingTimeMinutes(content),
      bodyImages: bodyImages.length,
      galleryImages: (post.gallery ?? []).length,
      faqs: faqs.length,
      outline,
    },
  };
}

/** Every image URL a post uses, for reachability checks. */
export function postImageUrls(post: LintablePost): string[] {
  const flat = directivesToMarkdown(post.content ?? "");
  const urls = [...flat.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g)].map((m) => m[1]);
  if (post.coverImageUrl) urls.push(post.coverImageUrl);
  for (const img of post.gallery ?? []) urls.push(img.url);
  return [...new Set(urls)];
}

/** HEAD-checks image URLs so typos and deleted files are caught before publishing. */
export async function findBrokenImages(urls: string[]): Promise<string[]> {
  const results = await Promise.all(
    urls.slice(0, 40).map(async (url) => {
      try {
        const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(6000) });
        const type = res.headers.get("content-type") ?? "";
        return res.ok && (type.startsWith("image/") || type.startsWith("video/")) ? null : url;
      } catch {
        return url;
      }
    })
  );
  return results.filter((u): u is string => Boolean(u));
}
