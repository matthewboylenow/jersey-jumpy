import { del, list } from "@vercel/blob";

// Server-side Blob helpers. Upload limits and validation live in
// upload-rules.ts so client components don't pull in the server SDK.
export * from "./upload-rules";

export async function deleteImage(url: string): Promise<void> {
  await del(url);
}

export async function listImages(prefix?: string) {
  const { blobs } = await list({ prefix });
  return blobs;
}
