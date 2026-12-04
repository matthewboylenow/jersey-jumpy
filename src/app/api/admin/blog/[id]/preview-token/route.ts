import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { blogPosts } from "@/lib/db/schema";
import { generatePreviewToken } from "@/lib/blog-server";

// Issue a new preview link, which stops the old one from working.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const db = getDb();
  const result = await db
    .update(blogPosts)
    .set({ previewToken: generatePreviewToken(), updatedAt: new Date() })
    .where(eq(blogPosts.id, parseInt(id)))
    .returning({ previewToken: blogPosts.previewToken });

  if (!result[0]) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true, previewToken: result[0].previewToken });
}
