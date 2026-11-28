import { NextRequest, NextResponse } from "next/server";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { auth } from "@/lib/auth";
import {
  ACCEPTED_IMAGE_TYPES,
  ACCEPTED_VIDEO_TYPES,
  MAX_IMAGE_SIZE,
  MAX_VIDEO_SIZE,
} from "@/lib/upload-rules";

// Issues client-upload tokens for the admin (see lib/upload-client.ts). The
// file itself goes from the browser straight to Vercel Blob, so uploads
// aren't limited to the 4.5 MB serverless request size.
export async function POST(request: NextRequest) {
  const body = (await request.json()) as HandleUploadBody;

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const session = await auth();
        if (!session?.user) throw new Error("Unauthorized");

        const isVideo = clientPayload === "video";
        const folder = isVideo ? "videos/" : "inflatables/";
        if (!pathname.startsWith(folder) || pathname.includes("..") || pathname.split("/").length !== 2) {
          throw new Error("Invalid upload path");
        }

        return {
          allowedContentTypes: isVideo ? ACCEPTED_VIDEO_TYPES : ACCEPTED_IMAGE_TYPES,
          maximumSizeInBytes: isVideo ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE,
          // generateFilename() already makes the name unique.
          addRandomSuffix: false,
        };
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: message === "Unauthorized" ? 401 : 400 });
  }
}
