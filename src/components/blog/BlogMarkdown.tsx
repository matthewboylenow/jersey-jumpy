import type { ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { slugify } from "@/lib/blog";

// Renders post bodies. Raw HTML in the markdown is dropped (skipHtml), so
// content pasted in from anywhere can't inject markup or show stray tags.

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return "";
}

const components: Components = {
  // The page title is the only h1, so headings in the body start at h2.
  h1: ({ children }) => (
    <h2 id={slugify(textOf(children))} className="font-display font-bold text-2xl md:text-3xl text-text-primary mt-10 mb-4 scroll-mt-28">
      {children}
    </h2>
  ),
  h2: ({ children }) => (
    <h2 id={slugify(textOf(children))} className="font-display font-bold text-2xl md:text-3xl text-text-primary mt-10 mb-4 scroll-mt-28">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 id={slugify(textOf(children))} className="font-display font-bold text-xl md:text-2xl text-text-primary mt-8 mb-3 scroll-mt-28">
      {children}
    </h3>
  ),
  h4: ({ children }) => (
    <h4 className="font-display font-bold text-lg text-text-primary mt-6 mb-2">{children}</h4>
  ),
  p: ({ node, children }) => {
    // A photo on its own line renders as a <figure>, which can't sit inside a <p>.
    const only = node?.children.length === 1 ? node.children[0] : null;
    if (only?.type === "element" && only.tagName === "img") {
      return <>{children}</>;
    }
    return <p className="text-text-secondary text-lg leading-relaxed mb-5">{children}</p>;
  },
  a: ({ href, children }) => {
    const external = href?.startsWith("http") && !href.startsWith("https://jerseyjumpy.com");
    return (
      <a
        href={href}
        className="text-cta-primary font-medium underline decoration-cta-primary/30 underline-offset-4 hover:decoration-cta-primary"
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
      </a>
    );
  },
  ul: ({ children }) => (
    <ul className="list-disc pl-6 mb-5 space-y-2 text-text-secondary text-lg marker:text-cta-primary">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="list-decimal pl-6 mb-5 space-y-2 text-text-secondary text-lg marker:text-cta-primary marker:font-bold">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="leading-relaxed pl-1">{children}</li>,
  strong: ({ children }) => (
    <strong className="font-semibold text-text-primary">{children}</strong>
  ),
  blockquote: ({ children }) => (
    <blockquote className="border-l-4 border-lavender pl-5 my-6 italic text-text-secondary [&>p]:mb-2">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-10 border-lavender-light" />,
  img: ({ src, alt, title }) => (
    <figure className="my-8">
      {/* Body images can come from anywhere, so use a plain img rather than next/image. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={typeof src === "string" ? src : undefined}
        alt={alt ?? ""}
        loading="lazy"
        decoding="async"
        className="w-full rounded-2xl shadow-card"
      />
      {(title || alt) && (
        <figcaption className="text-center text-sm text-text-muted mt-3">
          {title || alt}
        </figcaption>
      )}
    </figure>
  ),
  table: ({ children }) => (
    <div className="my-6 overflow-x-auto rounded-xl border border-lavender-light">
      <table className="w-full text-left text-text-secondary">{children}</table>
    </div>
  ),
  thead: ({ children }) => <thead className="bg-lavender-light/40">{children}</thead>,
  th: ({ children }) => (
    <th className="px-4 py-3 font-semibold text-text-primary">{children}</th>
  ),
  td: ({ children }) => (
    <td className="px-4 py-3 border-t border-lavender-light/60">{children}</td>
  ),
  code: ({ children }) => (
    <code className="px-1.5 py-0.5 rounded bg-lavender-light/50 text-sm">{children}</code>
  ),
};

export function BlogMarkdown({ content }: { content: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={components} skipHtml>
      {content}
    </Markdown>
  );
}
