import { NextRequest, NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { blogPosts } from "@/lib/db/schema";
import { slugify } from "@/lib/blog";
import {
  blogPostInputSchema,
  generatePreviewToken,
  isSlugTaken,
  toBlogPostValues,
} from "@/lib/blog-server";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const posts = await db
    .select()
    .from(blogPosts)
    .orderBy(desc(blogPosts.publishAt), desc(blogPosts.createdAt));

  return NextResponse.json(posts);
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = blogPostInputSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: z.prettifyError(parsed.error) },
      { status: 400 }
    );
  }

  const slug = parsed.data.slug || slugify(parsed.data.title);
  if (!slug) {
    return NextResponse.json({ error: "Could not build a slug from the title" }, { status: 400 });
  }
  if (await isSlugTaken(slug)) {
    return NextResponse.json(
      { error: `Another post already uses the URL "${slug}"` },
      { status: 409 }
    );
  }

  const db = getDb();
  const result = await db
    .insert(blogPosts)
    .values({
      ...toBlogPostValues(parsed.data),
      title: parsed.data.title,
      status: parsed.data.status,
      slug,
      previewToken: generatePreviewToken(),
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .returning({ id: blogPosts.id, slug: blogPosts.slug, previewToken: blogPosts.previewToken });

  return NextResponse.json({ success: true, ...result[0] });
}
