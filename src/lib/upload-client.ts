import { upload } from "@vercel/blob/client";
import { generateFilename, isVideoFile, validateFile } from "@/lib/upload-rules";

/**
 * Upload a file from the admin straight to Vercel Blob (client upload). Our
 * server only issues a short-lived, admin-only token, so files aren't limited
 * by the 4.5 MB serverless request size. Returns the public URL.
 */
export async function uploadMediaFile(
  file: File,
  type: "image" | "video" | "media" = "image",
  onProgress?: (percentage: number) => void
): Promise<string> {
  const validation = validateFile(file, type);
  if (!validation.valid) throw new Error(validation.error);

  const kind = isVideoFile(file) ? "video" : "image";
  const blob = await upload(generateFilename(file.name, kind), file, {
    access: "public",
    handleUploadUrl: "/api/admin/upload/token",
    clientPayload: kind,
    contentType: file.type,
    // Big files go up in parallel chunks with retries.
    multipart: file.size > 8 * 1024 * 1024,
    onUploadProgress: onProgress ? ({ percentage }) => onProgress(Math.round(percentage)) : undefined,
  });
  return blob.url;
}
