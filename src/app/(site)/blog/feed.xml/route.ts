import { NextResponse } from "next/server";
import { getLivePosts, isBlogPublic } from "@/lib/blog-server";
import { BLOG_URL, SITE_URL, getPostDescription, getPostUrl } from "@/lib/blog";

export const revalidate = 0;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function imageType(url: string): string {
  const ext = url.split("?")[0].split(".").pop()?.toLowerCase();
  if (ext === "png" || ext === "webp" || ext === "gif") return `image/${ext}`;
  return "image/jpeg";
}

export async function GET() {
  if (!(await isBlogPublic())) {
    return new NextResponse("Not found", { status: 404 });
  }

  const posts = await getLivePosts({ limit: 50 });

  const items = posts
    .map((post) => {
      const url = getPostUrl(post.slug);
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <description>${escapeXml(getPostDescription(post))}</description>
      ${post.publishAt ? `<pubDate>${new Date(post.publishAt).toUTCString()}</pubDate>` : ""}
      ${post.coverImageUrl ? `<enclosure url="${escapeXml(post.coverImageUrl)}" type="${imageType(post.coverImageUrl)}" length="0" />` : ""}
    </item>`;
    })
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Jersey Jumpy Blog</title>
    <link>${BLOG_URL}</link>
    <atom:link href="${BLOG_URL}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Party tips, Jumpy of the Month and season recaps from Jersey Jumpy, New Jersey bounce house rentals.</description>
    <language>en-us</language>
    <image>
      <url>${SITE_URL}/favicon.png</url>
      <title>Jersey Jumpy Blog</title>
      <link>${BLOG_URL}</link>
    </image>
${items}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=600",
    },
  });
}
