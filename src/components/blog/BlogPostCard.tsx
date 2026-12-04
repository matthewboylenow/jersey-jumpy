import Image from "next/image";
import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import type { BlogPost } from "@/lib/db/schema";
import { formatPostDate, getPostDescription, truncate } from "@/lib/blog";
import { PostTypeBadge } from "./PostTypeBadge";

interface BlogPostCardProps {
  post: BlogPost;
  featured?: boolean;
  headingAs?: "h2" | "h3";
}

export function BlogPostCard({ post, featured = false, headingAs = "h2" }: BlogPostCardProps) {
  const Heading = headingAs;

  return (
    <Link
      href={`/blog/${post.slug}`}
      className={cn(
        "glass-card overflow-hidden group hover:shadow-hover transition-shadow flex flex-col h-full",
        featured && "md:flex-row"
      )}
    >
      <div
        className={cn(
          "relative overflow-hidden bg-gradient-to-br from-lavender-light/50 to-peach-light/50 shrink-0",
          featured ? "aspect-[16/10] md:aspect-auto md:w-1/2 md:min-h-[320px]" : "aspect-[16/10]"
        )}
      >
        {post.coverImageUrl ? (
          <Image
            src={post.coverImageUrl}
            alt={post.coverImageAlt || post.title}
            fill
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            sizes={featured ? "(max-width: 768px) 100vw, 50vw" : "(max-width: 768px) 100vw, 33vw"}
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-6xl">🎈</div>
        )}
      </div>
      <div className={cn("p-6 flex flex-col flex-1", featured && "md:p-10 md:justify-center")}>
        <div className="mb-3">
          <PostTypeBadge postType={post.postType} publishAt={post.publishAt} />
        </div>
        <Heading
          className={cn(
            "font-display font-bold text-text-primary group-hover:text-cta-primary transition-colors mb-3",
            featured ? "text-2xl md:text-3xl" : "text-xl"
          )}
        >
          {post.title}
        </Heading>
        <p className="text-text-secondary leading-relaxed mb-4 flex-1">
          {truncate(getPostDescription(post), featured ? 260 : 150)}
        </p>
        {post.publishAt && (
          <p className="flex items-center gap-2 text-sm text-text-muted">
            <CalendarDays className="w-4 h-4" />
            <time dateTime={new Date(post.publishAt).toISOString()}>
              {formatPostDate(post.publishAt)}
            </time>
          </p>
        )}
      </div>
    </Link>
  );
}
