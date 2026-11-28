import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInflatableById, getInlineInflatables, getPostByPreviewToken } from "@/lib/blog-server";
import { BlogPostView } from "@/components/blog/BlogPostView";

// Shareable preview of any post (draft, scheduled or live) for whoever has the
// link, e.g. so Joe can review a post before it goes up. Works even while the
// blog is hidden, and is never indexed.

export const revalidate = 0;

interface PageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { token } = await params;
  const post = await getPostByPreviewToken(token);
  return {
    title: post ? `Preview: ${post.title}` : "Preview Not Found",
    robots: { index: false, follow: false, nocache: true },
  };
}

export default async function BlogPreviewPage({ params }: PageProps) {
  const { token } = await params;
  const post = await getPostByPreviewToken(token);
  if (!post) {
    notFound();
  }

  const [inflatable, inlineInflatables] = await Promise.all([
    getInflatableById(post.featuredInflatableId),
    getInlineInflatables(post.content),
  ]);

  return (
    <BlogPostView
      post={post}
      inflatable={inflatable}
      inlineInflatables={inlineInflatables}
      isPreview
    />
  );
}
