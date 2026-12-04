import { Metadata } from "next";
import { notFound } from "next/navigation";
import { Newspaper } from "lucide-react";
import { auth } from "@/lib/auth";
import { getLivePosts, isBlogPublic } from "@/lib/blog-server";
import { BLOG_URL, SITE_URL, getPostUrl } from "@/lib/blog";
import { BlogPostCard } from "@/components/blog/BlogPostCard";
import { FloatingBlobs } from "@/components/decorative/FloatingBlobs";
import { JsonLd } from "@/components/seo/JsonLd";

export const revalidate = 0;

const DESCRIPTION =
  "Party planning tips, our monthly Jumpy of the Month spotlight and season recaps from Jersey Jumpy, New Jersey's family-owned bounce house rental company.";

export async function generateMetadata(): Promise<Metadata> {
  const enabled = await isBlogPublic();
  return {
    title: "Bounce House Party Tips & Jumpy of the Month",
    description: DESCRIPTION,
    openGraph: {
      title: "Jersey Jumpy Blog",
      description: DESCRIPTION,
      url: BLOG_URL,
    },
    alternates: {
      canonical: BLOG_URL,
      types: { "application/rss+xml": `${BLOG_URL}/feed.xml` },
    },
    // Admins can see the page before launch; keep it out of search until then.
    ...(enabled ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function BlogIndexPage() {
  const [enabled, session] = await Promise.all([isBlogPublic(), auth()]);
  if (!enabled && !session?.user) {
    notFound();
  }

  const posts = await getLivePosts();
  const [latest, ...rest] = posts;

  const blogJsonLd = {
    "@context": "https://schema.org",
    "@type": "Blog",
    "@id": `${BLOG_URL}#blog`,
    name: "Jersey Jumpy Blog",
    description: DESCRIPTION,
    url: BLOG_URL,
    publisher: { "@id": `${SITE_URL}/#business` },
    blogPost: posts.slice(0, 20).map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      url: getPostUrl(post.slug),
      ...(post.publishAt ? { datePublished: new Date(post.publishAt).toISOString() } : {}),
    })),
  };

  return (
    <div className="min-h-screen pt-24 pb-20">
      <JsonLd data={blogJsonLd} />

      {!enabled && (
        <div className="container mx-auto px-4 pt-6">
          <p className="max-w-3xl mx-auto rounded-2xl border-2 border-dashed border-cta-primary/40 bg-lavender-light/40 px-5 py-3 text-sm text-text-secondary">
            <strong className="text-text-primary">Admin view:</strong> the blog is
            hidden from the public. Turn it on in Admin, then Settings, when
            it&apos;s ready to launch.
          </p>
        </div>
      )}

      <section className="relative py-16 overflow-hidden">
        <FloatingBlobs variant="subtle" />
        <div className="container mx-auto px-4 relative z-10">
          <div className="text-center max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/60 backdrop-blur-sm border border-white/50 mb-6">
              <Newspaper className="w-4 h-4 text-cta-primary" />
              <span className="text-sm font-medium text-text-secondary">
                The Jersey Jumpy Blog
              </span>
            </div>
            <h1 className="font-display font-extrabold text-4xl md:text-5xl lg:text-6xl text-text-primary mb-4">
              Party Tips &{" "}
              <span className="bg-gradient-to-r from-lavender via-peach to-coral bg-clip-text text-transparent">
                Jumpy of the Month
              </span>
            </h1>
            <p className="text-text-secondary text-lg md:text-xl">
              Real photos from New Jersey parties, a new featured jumpy every
              month, and tips for planning around communions, graduations,
              block parties and more.
            </p>
          </div>
        </div>
      </section>

      <section className="container mx-auto px-4">
        <div className="max-w-6xl mx-auto">
          {posts.length === 0 ? (
            <p className="text-center text-text-muted py-12">
              No posts yet. Check back soon!
            </p>
          ) : (
            <>
              {latest && (
                <div className="mb-8">
                  <BlogPostCard post={latest} featured />
                </div>
              )}
              {rest.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {rest.map((post) => (
                    <BlogPostCard key={post.id} post={post} />
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
