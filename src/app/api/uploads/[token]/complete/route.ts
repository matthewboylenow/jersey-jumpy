import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { isBlobUrl } from "@/lib/blog";
import { getActiveUploadSession, recordMedia, uploadPrefix } from "@/lib/blog-media";

const bodySchema = z.object({
  url: z.url(),
  pathname: z.string().min(1).max(500),
  contentType: z.string().max(100).optional(),
  size: z.number().int().nonnegative().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  originalName: z.string().max(255).optional(),
  note: z.string().trim().max(1000).optional(),
});

// The upload page reports each finished file here (with its dimensions and
// the uploader's note) so it shows up in the media library right away.
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const session = await getActiveUploadSession(token);
  if (!session) {
    return NextResponse.json({ error: "This upload link has expired" }, { status: 404 });
  }

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  }
  const data = parsed.data;

  // Only accept files this link actually uploaded.
  if (
    !isBlobUrl(data.url) ||
    !data.pathname.startsWith(uploadPrefix(session.id)) ||
    new URL(data.url).pathname !== `/${data.pathname}`
  ) {
    return NextResponse.json({ error: "Unknown upload" }, { status: 400 });
  }

  const media = await recordMedia({
    ...data,
    note: data.note || null,
    source: "upload-link",
    uploadSessionId: session.id,
  });
  return NextResponse.json({ success: true, id: media.id });
}
