// Upload rules shared by the browser (validation before upload) and the
// server (limits on the client-upload tokens it issues). No server imports,
// so client components can use it.

// File size limits. Uploads go straight from the browser to Vercel Blob (client uploads), so
// they aren't capped by the 4.5 MB serverless request limit.
export const MAX_IMAGE_SIZE = 25 * 1024 * 1024; // 25MB
export const MAX_VIDEO_SIZE = 200 * 1024 * 1024; // 200MB

// Accepted MIME types
export const ACCEPTED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export const ACCEPTED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime", // .mov
];

export const ACCEPTED_MEDIA_TYPES = [...ACCEPTED_IMAGE_TYPES, ...ACCEPTED_VIDEO_TYPES];

// Type for validation result
export interface ValidationResult {
  valid: boolean;
  error?: string;
}

// Validate file before upload
export function validateFile(file: File, type: "image" | "video" | "media"): ValidationResult {
  const acceptedTypes =
    type === "image"
      ? ACCEPTED_IMAGE_TYPES
      : type === "video"
      ? ACCEPTED_VIDEO_TYPES
      : ACCEPTED_MEDIA_TYPES;

  const maxSize = type === "video" ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;

  // Check MIME type
  if (!acceptedTypes.includes(file.type)) {
    const allowedExtensions =
      type === "image"
        ? "JPEG, PNG, WebP, GIF"
        : type === "video"
        ? "MP4, WebM, MOV"
        : "JPEG, PNG, WebP, GIF, MP4, WebM, MOV";
    return {
      valid: false,
      error: `Invalid file type. Accepted formats: ${allowedExtensions}`,
    };
  }

  // Check file size
  if (file.size > maxSize) {
    const maxSizeMB = maxSize / (1024 * 1024);
    return {
      valid: false,
      error: `File too large. Maximum size is ${maxSizeMB}MB`,
    };
  }

  return { valid: true };
}

// Check if a file is an image
export function isImageFile(file: File): boolean {
  return ACCEPTED_IMAGE_TYPES.includes(file.type);
}

// Check if a file is a video
export function isVideoFile(file: File): boolean {
  return ACCEPTED_VIDEO_TYPES.includes(file.type);
}

// Helper to get a unique filename
export function generateFilename(originalName: string, type: "image" | "video" = "image"): string {
  const timestamp = Date.now();
  const randomString = Math.random().toString(36).substring(2, 8);
  const extension =
    originalName.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
  const folder = type === "video" ? "videos" : "inflatables";
  return `${folder}/${timestamp}-${randomString}.${extension}`;
}
