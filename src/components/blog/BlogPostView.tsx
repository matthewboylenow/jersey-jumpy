import Image from "next/image";
import Link from "next/link";
import {
  CalendarDays,
  ChevronRight,
  Clock,
  Eye,
  Lightbulb,
  Phone,
  Sparkles,
} from "lucide-react";
import type { BlogPost, Inflatable } from "@/lib/db/schema";
import {
  formatPostDate,
  formatPostDateTime,
  formatPostMonth,
  getPostState,
  readingTimeMinutes,
} from "@/lib/blog";
import { BlogPostJsonLd } from "@/components/seo/BlogPostJsonLd";
import { FloatingBlobs } from "@/components/decorative/FloatingBlobs";
import { BlogMarkdown, type InlineInflatable } from "./BlogMarkdown";
import { BlogPostCard } from "./BlogPostCard";
import { PostTypeBadge } from "./PostTypeBadge";

interface BlogPostViewProps {
  post: BlogPost;
  inflatable: Inflatable | null;
  morePosts?: BlogPost[];
  /** Inflatables embedded in the body with ::inflatable, keyed by slug. */
  inlineInflatables?: Record<string, InlineInflatable>;
  /** Rendered from a preview link rather than the public URL. */
  isPreview?: boolean;
}

function PreviewBanner({ post }: { post: BlogPost }) {
  const state = getPostState(post);
  const message =
    state === "draft"
      ? "Draft. Not published yet."
      : state === "scheduled"
        ? `Scheduled to go live ${formatPostDateTime(post.publishAt!)}.`
        : "This post is live.";

  return (
    <div className="container mx-auto px-4 mb-8">
      <div className="max-w-3xl mx-auto flex items-start gap-3 rounded-2xl border-2 border-dashed border-cta-primary/40 bg-lavender-light/40 px-5 py-4">
        <Eye className="w-5 h-5 text-cta-primary shrink-0 mt-0.5" />
        <p className="text-sm text-text-secondary">
          <strong className="text-text-primary">Preview link</strong>: only people with
          this link can see this page, and search engines are told to skip it. {message}
        </p>
      </div>
    </div>
  );
}

function AtAGlance({ inflatable }: { inflatable: Inflatable }) {
  const size = [inflatable.width, inflatable.length, inflatable.height]
    .filter(Boolean)
    .join(" x ");
  const capacity = [
    inflatable.capacityAges2to4 && `Ages 2-4: ${inflatable.capacityAges2to4}`,
    inflatable.capacityAges4to7 && `Ages 4-7: ${inflatable.capacityAges4to7}`,
    inflatable.capacityAges7to10 && `Ages 7-10: ${inflatable.capacityAges7to10}`,
    inflatable.capacityAges10Plus && `Ages 10+: ${inflatable.capacityAges10Plus}`,
  ].filter(Boolean);

  const facts: { label: string; value: string }[] = [];
  if (inflatable.price) facts.push({ label: "Starting price", value: `$${inflatable.price}` });
  if (size) facts.push({ label: "Size", value: size });
  if (inflatable.spaceRequired) facts.push({ label: "Space needed", value: inflatable.spaceRequired });
  if (capacity.length > 0) facts.push({ label: "Capacity", value: capacity.join(" · ") });
  facts.push({
    label: "Water",
    value: inflatable.canUseWater
      ? inflatable.hasPool
        ? "Wet or dry, with a splash pool"
        : "Wet or dry"
      : "Dry use only",
  });
  if (inflatable.powerRequirement) facts.push({ label: "Power", value: inflatable.powerRequirement });

  return (
    <aside
      aria-labelledby="at-a-glance"
      className="glass-card overflow-hidden my-10 grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
    >
      <div className="relative aspect-[4/3] sm:aspect-auto bg-gradient-to-br from-lavender-light/50 to-peach-light/50">
        {inflatable.mainImageUrl ? (
          <Image
            src={inflatable.mainImageUrl}
            alt={inflatable.name}
            fill
            className="object-contain p-4"
            sizes="(max-width: 640px) 100vw, 300px"
          />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-7xl">🎪</div>
        )}
      </div>
      <div className="p-6">
        <p className="text-xs font-bold uppercase tracking-wider text-cta-primary mb-1">
          At a glance
        </p>
        <h2 id="at-a-glance" className="font-display font-bold text-2xl text-text-primary mb-4">
          {inflatable.name}
        </h2>
        <dl className="space-y-2 mb-6">
          {facts.map((fact) => (
            <div key={fact.label} className="grid grid-cols-[7.5rem_1fr] gap-2 text-sm">
              <dt className="text-text-muted">{fact.label}</dt>
              <dd className="text-text-primary font-medium">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/inflatables/${inflatable.slug}`}
            className="px-5 py-2.5 rounded-full bg-cta-primary text-white font-display font-bold text-sm hover:bg-cta-primary-hover transition-colors"
          >
            See full details
          </Link>
          <Link
            href="/contact"
            className="px-5 py-2.5 rounded-full border-2 border-cta-primary/20 text-cta-primary font-display font-bold text-sm hover:bg-lavender-light/30 transition-colors"
          >
            Check my date
          </Link>
        </div>
      </div>
    </aside>
  );
}

export function BlogPostView({
  post,
  inflatable,
  morePosts = [],
  inlineInflatables,
  isPreview = false,
}: BlogPostViewProps) {
  const gallery = post.gallery ?? [];
  const faqs = post.faqs ?? [];
  const minutes = readingTimeMinutes(post.content);
  const tipLabel =
    post.postType === "jumpy-of-the-month" && post.publishAt
      ? `Jumpy tip for ${formatPostMonth(post.publishAt).split(" ")[0]}`
      : "Jumpy tip";

  return (
    <div className="min-h-screen pt-28 pb-20">
      {!isPreview && <BlogPostJsonLd post={post} inflatable={inflatable} />}
      {isPreview && <PreviewBanner post={post} />}

      <article>
        {/* Header */}
        <header className="relative overflow-hidden">
          <FloatingBlobs variant="subtle" />
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-3xl mx-auto">
              <nav aria-label="Breadcrumb" className="mb-6">
                <ol className="flex flex-wrap items-center gap-1 text-sm text-text-muted">
                  <li className="flex items-center gap-1">
                    <Link href="/" className="hover:text-cta-primary">Home</Link>
                    <ChevronRight className="w-4 h-4" aria-hidden />
                  </li>
                  <li className="flex items-center gap-1">
                    {/* The blog index may still be hidden when a preview is shared. */}
                    {isPreview ? (
                      <span>Blog</span>
                    ) : (
                      <Link href="/blog" className="hover:text-cta-primary">Blog</Link>
                    )}
                    <ChevronRight className="w-4 h-4" aria-hidden />
                  </li>
                  <li aria-current="page" className="text-text-secondary line-clamp-1">
                    {post.title}
                  </li>
                </ol>
              </nav>

              <PostTypeBadge postType={post.postType} publishAt={post.publishAt} className="mb-4" />

              <h1 className="font-display font-extrabold text-4xl md:text-5xl text-text-primary leading-tight mb-5">
                {post.title}
              </h1>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-muted mb-8">
                {post.publishAt ? (
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4" />
                    <time dateTime={new Date(post.publishAt).toISOString()}>
                      {formatPostDate(post.publishAt)}
                    </time>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <CalendarDays className="w-4 h-4" />
                    Not scheduled yet
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  {minutes} min read
                </span>
                <span>By {post.authorName || "Jersey Jumpy"}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Cover photo */}
        {post.coverImageUrl && (
          <div className="container mx-auto px-4 mb-10">
            <div className="relative max-w-5xl mx-auto aspect-[16/9] rounded-3xl overflow-hidden shadow-card bg-gradient-to-br from-lavender-light/50 to-peach-light/50">
              <Image
                src={post.coverImageUrl}
                alt={post.coverImageAlt || post.title}
                fill
                priority
                className="object-cover"
                sizes="(max-width: 1024px) 100vw, 1024px"
              />
            </div>
          </div>
        )}

        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto">
            {/* Direct answer up top: what readers and answer engines quote. */}
            {post.summary && (
              <section
                aria-label="Summary"
                className="rounded-2xl bg-gradient-to-r from-lavender-light/60 to-peach-light/40 p-6 md:p-7 mb-10"
              >
                <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cta-primary mb-2">
                  <Sparkles className="w-4 h-4" />
                  The short version
                </p>
                <p className="text-text-primary text-lg md:text-xl leading-relaxed font-medium">
                  {post.summary}
                </p>
              </section>
            )}

            {inflatable && <AtAGlance inflatable={inflatable} />}

            <div>
              <BlogMarkdown content={post.content} inflatables={inlineInflatables} />
            </div>

            {post.seasonalTip && (
              <aside className="my-10 rounded-2xl border-2 border-butter-dark/60 bg-butter-light p-6 md:p-7">
                <p className="flex items-center gap-2 font-display font-bold text-lg text-text-primary mb-2">
                  <Lightbulb className="w-5 h-5 text-amber-500" />
                  {tipLabel}
                </p>
                <p className="text-text-secondary text-lg leading-relaxed whitespace-pre-line">
                  {post.seasonalTip}
                </p>
              </aside>
            )}

            {gallery.length > 0 && (
              <section aria-labelledby="photos" className="my-12">
                <h2 id="photos" className="font-display font-bold text-2xl md:text-3xl text-text-primary mb-6">
                  Photos from real Jersey Jumpy parties
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {gallery.map((image, index) => (
                    <figure key={`${image.url}-${index}`}>
                      <a
                        href={image.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block relative aspect-[4/3] rounded-2xl overflow-hidden shadow-card bg-lavender-light/40 group"
                      >
                        <Image
                          src={image.url}
                          alt={image.alt}
                          fill
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                          sizes="(max-width: 640px) 100vw, 384px"
                        />
                      </a>
                      {image.caption && (
                        <figcaption className="text-sm text-text-muted mt-2 px-1">
                          {image.caption}
                        </figcaption>
                      )}
                    </figure>
                  ))}
                </div>
              </section>
            )}

            {faqs.length > 0 && (
              <section aria-labelledby="faqs" className="my-12">
                <h2 id="faqs" className="font-display font-bold text-2xl md:text-3xl text-text-primary mb-6">
                  Frequently asked questions
                </h2>
                <div className="space-y-4">
                  {/* Answers stay in the HTML (not loaded on click) so crawlers can read them. */}
                  {faqs.map((faq, index) => (
                    <details key={index} className="glass-card p-5 group" open={index === 0}>
                      <summary className="font-display font-bold text-lg text-text-primary cursor-pointer list-none flex items-center justify-between gap-4">
                        <h3>{faq.question}</h3>
                        <ChevronRight className="w-5 h-5 text-cta-primary shrink-0 transition-transform group-open:rotate-90" />
                      </summary>
                      <p className="text-text-secondary leading-relaxed mt-3 whitespace-pre-line">
                        {faq.answer}
                      </p>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </article>

      {/* Call to action */}
      <section className="container mx-auto px-4 my-16">
        <div className="glass-card max-w-3xl mx-auto p-8 md:p-10 text-center">
          <h2 className="font-display font-bold text-2xl md:text-3xl text-text-primary mb-3">
            Planning a party in New Jersey?
          </h2>
          <p className="text-text-secondary mb-6 max-w-xl mx-auto">
            Tell us your date and town and we&apos;ll help you pick the right jumpy.
            Delivery, setup and pickup are included.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a
              href="tel:866-597-6625"
              className="flex items-center gap-2 px-7 py-3.5 rounded-full bg-gradient-to-r from-cta-primary to-cta-primary-hover text-white font-display font-bold shadow-lg shadow-cta-primary/30 hover:shadow-xl transition-shadow"
            >
              <Phone className="w-5 h-5" />
              866-597-6625
            </a>
            <Link
              href="/contact"
              className="px-7 py-3.5 rounded-full font-display font-bold border-2 border-cta-primary/20 text-cta-primary hover:bg-lavender-light/30 transition-colors"
            >
              Request a quote
            </Link>
          </div>
        </div>
      </section>

      {morePosts.length > 0 && (
        <section aria-labelledby="more-posts" className="container mx-auto px-4">
          <div className="max-w-5xl mx-auto">
            <h2 id="more-posts" className="font-display font-bold text-2xl md:text-3xl text-text-primary mb-6">
              More from the blog
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {morePosts.map((p) => (
                <BlogPostCard key={p.id} post={p} headingAs="h3" />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
