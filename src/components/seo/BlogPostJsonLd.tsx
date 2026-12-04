import { JsonLd } from "./JsonLd";
import type { BlogPost, Inflatable } from "@/lib/db/schema";
import {
  BLOG_URL,
  POST_TYPE_LABELS,
  SITE_URL,
  getPostDescription,
  getPostUrl,
} from "@/lib/blog";

const BUSINESS_ID = `${SITE_URL}/#business`;

interface BlogPostJsonLdProps {
  post: BlogPost;
  inflatable?: Inflatable | null;
}

export function BlogPostJsonLd({ post, inflatable }: BlogPostJsonLdProps) {
  const url = getPostUrl(post.slug);
  const images = [
    post.coverImageUrl,
    ...(post.gallery ?? []).map((img) => img.url),
  ].filter(Boolean);

  const posting: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${url}#article`,
    headline: post.title,
    description: getPostDescription(post),
    url,
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    articleSection: POST_TYPE_LABELS[post.postType] ?? "Blog",
    inLanguage: "en-US",
    author: post.authorName
      ? { "@type": "Person", name: post.authorName, worksFor: { "@id": BUSINESS_ID } }
      : { "@type": "LocalBusiness", "@id": BUSINESS_ID, name: "Jersey Jumpy", url: SITE_URL },
    // Same entity as the LocalBusiness schema in the root layout.
    publisher: {
      "@type": "LocalBusiness",
      "@id": BUSINESS_ID,
      name: "Jersey Jumpy",
      url: SITE_URL,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/favicon.png` },
    },
    isPartOf: { "@type": "Blog", "@id": `${BLOG_URL}#blog`, name: "Jersey Jumpy Blog", url: BLOG_URL },
    // Most readers are planning a party in New Jersey.
    spatialCoverage: { "@type": "State", name: "New Jersey" },
  };
  if (post.publishAt) posting.datePublished = new Date(post.publishAt).toISOString();
  if (post.updatedAt) posting.dateModified = new Date(post.updatedAt).toISOString();
  if (images.length > 0) posting.image = images;
  if (inflatable) {
    posting.about = {
      "@type": "Product",
      name: `${inflatable.name} Rental`,
      url: `${SITE_URL}/inflatables/${inflatable.slug}`,
      ...(inflatable.mainImageUrl ? { image: inflatable.mainImageUrl } : {}),
      brand: { "@type": "Brand", name: "Jersey Jumpy" },
    };
  }

  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "Blog", item: BLOG_URL },
      { "@type": "ListItem", position: 3, name: post.title, item: url },
    ],
  };

  const faqs = post.faqs ?? [];
  const faqPage =
    faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "@id": `${url}#faq`,
          mainEntity: faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: { "@type": "Answer", text: faq.answer },
          })),
        }
      : null;

  return (
    <>
      <JsonLd data={posting} />
      <JsonLd data={breadcrumbs} />
      {faqPage && <JsonLd data={faqPage} />}
    </>
  );
}
