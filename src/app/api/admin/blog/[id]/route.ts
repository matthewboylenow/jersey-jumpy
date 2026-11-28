import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { blogPosts } from "@/lib/db/schema";
import { blogPostUpdateSchema, isSlugTaken, toBlogPostValues } from "@/lib/blog-server";

async function getPost(id: number) {
  const db = getDb();
  const rows = await db.select().from(blogPosts).where(eq(blogPosts.id, id)).limit(1);
  return rows[0] ?? null;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const post = await getPost(parseInt(id));
  if (!post) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json(post);
}

// Accepts any subset of fields, so callers can update just what changed.
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const postId = parseInt(id);
  const existing = await getPost(postId);
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = blogPostUpdateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: z.prettifyError(parsed.error) },
      { status: 400 }
    );
  }

  if (parsed.data.slug && (await isSlugTaken(parsed.data.slug, postId))) {
    return NextResponse.json(
      { error: `Another post already uses the URL "${parsed.data.slug}"` },
      { status: 409 }
    );
  }

  const db = getDb();
  await db
    .update(blogPosts)
    .set({ ...toBlogPostValues(parsed.data, existing), updatedAt: new Date() })
    .where(eq(blogPosts.id, postId));

  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const db = getDb();
  await db.delete(blogPosts).where(eq(blogPosts.id, parseInt(id)));

  return NextResponse.json({ success: true });
}
