import { Metadata } from "next";
import Image from "next/image";
import { getActiveUploadSession, uploadPrefix } from "@/lib/blog-media";
import { UploadDropzone } from "@/components/upload/UploadDropzone";

export const revalidate = 0;

export const metadata: Metadata = {
  title: "Upload Photos",
  robots: { index: false, follow: false, nocache: true },
};

interface PageProps {
  params: Promise<{ token: string }>;
}

// Shareable page for sending party photos and videos for the blog.
export default async function UploadPage({ params }: PageProps) {
  const { token } = await params;
  const session = await getActiveUploadSession(token);

  return (
    <div className="min-h-screen bg-gradient-to-br from-lavender-light/60 via-white to-peach-light/50 px-4 py-10">
      <div className="max-w-2xl mx-auto">
        <div className="flex justify-center mb-8">
          <Image src="/logo.svg" alt="Jersey Jumpy" width={180} height={52} className="h-12 w-auto" priority />
        </div>

        <div className="rounded-3xl bg-white shadow-card p-6 md:p-8">
          {session ? (
            <>
              <h1 className="font-display font-extrabold text-3xl text-text-primary mb-2">
                {session.label || "Send us your party photos"}
              </h1>
              <p className="text-text-secondary mb-6">
                Add photos or videos from your phone or computer. They go
                straight to the Jersey Jumpy blog&apos;s photo library. Nothing is
                posted publicly until a post is written and approved.
              </p>
              <UploadDropzone
                token={token}
                prefix={uploadPrefix(session.id)}
                expiresAt={session.expiresAt.toISOString()}
              />
            </>
          ) : (
            <>
              <h1 className="font-display font-extrabold text-2xl text-text-primary mb-2">
                This upload link has expired
              </h1>
              <p className="text-text-secondary">
                Ask for a new link and try again.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
