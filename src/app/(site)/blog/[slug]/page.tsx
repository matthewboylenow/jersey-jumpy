import { Metadata } from "next";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  getInflatableById,
  getInlineInflatables,
  getLivePostBySlug,
  getLivePosts,
  isBlogPublic,
} from "@/lib/blog-server";
import { getPostDescription, getPostUrl } from "@/lib/blog";
import { BlogPostView } from "@/components/blog/BlogPostView";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const [post, enabled] = await Promise.all([getLivePostBySlug(slug), isBlogPublic()]);

  if (!post) {
    return { title: "Post Not Found" };
  }

  const url = getPostUrl(post.slug);
  const description = getPostDescription(post);
  const images = post.coverImageUrl
    ? [{ url: post.coverImageUrl, alt: post.coverImageAlt || post.title }]
    : undefined;

  return {
    // A custom search title is used exactly as written; otherwise the site
    // template adds " | Jersey Jumpy" to the post title.
    title: post.metaTitle ? { absolute: post.metaTitle } : post.title,
    description,
    openGraph: {
      type: "article",
      title: post.metaTitle || post.title,
      description,
      url,
      images,
      publishedTime: post.publishAt ? new Date(post.publishAt).toISOString() : undefined,
      modifiedTime: post.updatedAt ? new Date(post.updatedAt).toISOString() : undefined,
      authors: [post.authorName || "Jersey Jumpy"],
    },
    twitter: {
      card: "summary_large_image",
      title: post.metaTitle || post.title,
      description,
      images: post.coverImageUrl ? [post.coverImageUrl] : undefined,
    },
    alternates: { canonical: url },
    ...(enabled ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const [enabled, session] = await Promise.all([isBlogPublic(), auth()]);
  if (!enabled && !session?.user) {
    notFound();
  }

  const post = await getLivePostBySlug(slug);
  if (!post) {
    notFound();
  }

  const [inflatable, morePosts, inlineInflatables] = await Promise.all([
    getInflatableById(post.featuredInflatableId),
    getLivePosts({ limit: 3, excludeId: post.id }),
    getInlineInflatables(post.content),
  ]);

  return (
    <BlogPostView
      post={post}
      inflatable={inflatable}
      morePosts={morePosts}
      inlineInflatables={inlineInflatables}
    />
  );
}
