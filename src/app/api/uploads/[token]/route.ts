import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import {
  MAX_UPLOAD_BYTES,
  UPLOAD_TYPES,
  getActiveUploadSession,
  recordMedia,
  uploadPrefix,
} from "@/lib/blog-media";

// Issues short-lived Blob client tokens for an upload link, so large phone
// photos and videos go straight from the browser to storage (no 4.5 MB
// serverless body limit).
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const body = (await request.json()) as HandleUploadBody;

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const session = await getActiveUploadSession(token);
        if (!session) throw new Error("This upload link has expired");
        if (!pathname.startsWith(uploadPrefix(session.id))) {
          throw new Error("Invalid upload path");
        }
        return {
          allowedContentTypes: UPLOAD_TYPES,
          maximumSizeInBytes: MAX_UPLOAD_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ sessionId: session.id }),
        };
      },
      // Called by Vercel Blob once deployed. The browser also reports each
      // upload (see ./complete), and recordMedia() is idempotent.
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        const { sessionId } = JSON.parse(tokenPayload ?? "{}") as { sessionId?: number };
        if (!sessionId || !blob.pathname.startsWith(uploadPrefix(sessionId))) return;
        await recordMedia({
          url: blob.url,
          pathname: blob.pathname,
          contentType: blob.contentType,
          source: "upload-link",
          uploadSessionId: sessionId,
        });
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Upload failed" },
      { status: 400 }
    );
  }
}
