import type { ComponentType, ReactNode } from "react";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkDirective from "remark-directive";
import { AlertTriangle, ArrowRight, Info, Lightbulb, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { optimizedImage, slugify } from "@/lib/blog";
import { remarkBlogDirectives, type DirectiveImage } from "@/lib/blog-directives";
import type { Inflatable } from "@/lib/db/schema";

// Renders post bodies: standard markdown plus the layout directives in
// lib/blog-directives.ts. Raw HTML is dropped (skipHtml), so content pasted
// in from anywhere can't inject markup.

export type InlineInflatable = Pick<
  Inflatable,
  "slug" | "name" | "subtitle" | "mainImageUrl" | "price" | "spaceRequired"
>;

interface BlogMarkdownProps {
  content: string;
  /** Inflatables referenced by ::inflatable{slug=…}, keyed by slug. */
  inflatables?: Record<string, InlineInflatable>;
  /** In the admin editor: show placeholders instead of hiding problems. */
  isEditorPreview?: boolean;
}

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node) {
    return textOf((node.props as { children?: ReactNode }).children);
  }
  return "";
}

function readData<T>(props: Record<string, unknown>): T {
  try {
    return JSON.parse(String(props["data-jj"] ?? "{}")) as T;
  } catch {
    return {} as T;
  }
}

// Width of a photo relative to the text column.
const SIZE_CLASSES: Record<string, string> = {
  small: "max-w-xs mx-auto",
  medium: "max-w-xl mx-auto",
  wide: "w-full",
  full: "lg:-mx-24 xl:-mx-40",
};

const SIZE_HINTS: Record<string, string> = {
  small: "320px",
  medium: "(max-width: 640px) 100vw, 576px",
  wide: "(max-width: 800px) 100vw, 768px",
  full: "(max-width: 1280px) 100vw, 1088px",
  float: "(max-width: 768px) 100vw, 384px",
};

function Photo({
  src,
  alt,
  className,
  sizes,
}: {
  src: string;
  alt: string;
  className?: string;
  sizes: string;
}) {
  const { src: optimized, srcSet } = optimizedImage(src);
  return (
    // Plain img so photos keep their natural shape without known dimensions;
    // optimizedImage() still serves resized versions from the site's storage.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={optimized}
      srcSet={srcSet}
      sizes={srcSet ? sizes : undefined}
      alt={alt}
      loading="lazy"
      decoding="async"
      className={className}
    />
  );
}

function Caption({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <figcaption className="text-center text-sm text-text-muted mt-2 px-1">{children}</figcaption>;
}

function ImageBlock(props: Record<string, unknown>) {
  const d = readData<{ src?: string; alt?: string; caption?: string; size?: string; align?: string }>(props);
  if (!d.src) return null;
  const floated = d.align === "left" || d.align === "right";
  const size = d.size && SIZE_CLASSES[d.size] ? d.size : "wide";

  return (
    <figure
      className={cn(
        "my-8",
        floated
          ? cn(
              "md:mt-1 md:mb-4",
              d.size === "small" ? "md:w-2/5" : "md:w-1/2",
              d.align === "left" ? "md:float-left md:mr-8" : "md:float-right md:ml-8"
            )
          : cn("clear-both", SIZE_CLASSES[size])
      )}
    >
      <Photo
        src={d.src}
        alt={d.alt ?? ""}
        sizes={floated ? SIZE_HINTS.float : SIZE_HINTS[size]}
        // Tall phone photos are capped to the screen height and centered so a
        // 9:16 shot doesn't fill several screens at full text width.
        className={cn(
          "rounded-2xl shadow-card",
          floated ? "w-full" : "block w-auto max-w-full max-h-[80vh] mx-auto"
        )}
      />
      <Caption>{d.caption}</Caption>
    </figure>
  );
}

const GALLERY_COLUMNS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-2 md:grid-cols-3",
  4: "grid-cols-2 md:grid-cols-4",
};
const MASONRY_COLUMNS: Record<number, string> = {
  1: "columns-1",
  2: "columns-1 sm:columns-2",
  3: "columns-1 sm:columns-2 md:columns-3",
  4: "columns-2 md:columns-4",
};
const ASPECTS: Record<string, string> = {
  square: "aspect-square",
  landscape: "aspect-[4/3]",
  portrait: "aspect-[3/4]",
  wide: "aspect-[16/9]",
};

function GalleryBlock(props: Record<string, unknown>) {
  const d = readData<{ images?: DirectiveImage[]; columns?: string; aspect?: string }>(props);
  const images = d.images ?? [];
  if (images.length === 0) return null;
  const columns = Math.min(4, Math.max(1, Number(d.columns) || Math.min(3, images.length)));
  const aspect = d.aspect && ASPECTS[d.aspect] ? d.aspect : "original";
  const sizes = columns >= 3 ? "(max-width: 640px) 100vw, 320px" : "(max-width: 640px) 100vw, 384px";

  if (aspect === "original") {
    // Masonry: every photo keeps its own shape, nothing is cropped.
    return (
      <div className={cn("clear-both my-10 gap-4 [&>figure]:mb-4", MASONRY_COLUMNS[columns])}>
        {images.map((img, i) => (
          <figure key={`${img.src}-${i}`} className="break-inside-avoid">
            <a href={img.src} target="_blank" rel="noopener noreferrer" className="block">
              <Photo src={img.src} alt={img.alt} sizes={sizes} className="w-full rounded-2xl shadow-card" />
            </a>
            <Caption>{img.caption}</Caption>
          </figure>
        ))}
      </div>
    );
  }

  return (
    <div className={cn("clear-both my-10 grid gap-4", GALLERY_COLUMNS[columns])}>
      {images.map((img, i) => (
        <figure key={`${img.src}-${i}`}>
          <a
            href={img.src}
            target="_blank"
            rel="noopener noreferrer"
            className={cn("block overflow-hidden rounded-2xl shadow-card bg-lavender-light/40", ASPECTS[aspect])}
          >
            <Photo src={img.src} alt={img.alt} sizes={sizes} className="w-full h-full object-cover" />
          </a>
          <Caption>{img.caption}</Caption>
        </figure>
      ))}
    </div>
  );
}

function SplitBlock(props: Record<string, unknown> & { children?: ReactNode }) {
  const d = readData<{ src?: string; alt?: string; caption?: string; side?: string }>(props);
  return (
    <div className="clear-both my-10 grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 items-center">
      {d.src && (
        <figure className={cn(d.side === "right" && "md:order-last")}>
          <Photo src={d.src} alt={d.alt ?? ""} sizes={SIZE_HINTS.float} className="w-full rounded-2xl shadow-card" />
          <Caption>{d.caption}</Caption>
        </figure>
      )}
      <div className="[&>*:last-child]:mb-0">{props.children}</div>
    </div>
  );
}

const CALLOUTS: Record<string, { icon: ComponentType<{ className?: string }>; box: string; icon_: string }> = {
  tip: { icon: Lightbulb, box: "border-butter-dark/60 bg-butter-light", icon_: "text-amber-500" },
  info: { icon: Info, box: "border-sky/60 bg-sky-light/40", icon_: "text-sky-dark" },
  warning: { icon: AlertTriangle, box: "border-coral/60 bg-coral-light/30", icon_: "text-coral-dark" },
  note: { icon: Sparkles, box: "border-lavender bg-lavender-light/40", icon_: "text-cta-primary" },
};

function CalloutBlock(props: Record<string, unknown> & { children?: ReactNode }) {
  const d = readData<{ type?: string; title?: string }>(props);
  const style = CALLOUTS[d.type ?? "note"] ?? CALLOUTS.note;
  const Icon = style.icon;
  return (
    <aside className={cn("clear-both my-8 rounded-2xl border-2 p-6 [&>p:last-child]:mb-0", style.box)}>
      {d.title && (
        <p className="flex items-center gap-2 font-display font-bold text-lg text-text-primary mb-2">
          <Icon className={cn("w-5 h-5", style.icon_)} />
          {d.title}
        </p>
      )}
      {props.children}
    </aside>
  );
}

function videoEmbed(src: string): string | null {
  try {
    const u = new URL(src);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") return `https://www.youtube-nocookie.com/embed/${u.pathname.slice(1)}`;
    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = u.searchParams.get("v") ?? u.pathname.match(/\/(?:shorts|embed)\/([\w-]+)/)?.[1];
      return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
    }
    if (host === "vimeo.com") {
      const id = u.pathname.match(/\/(\d+)/)?.[1];
      return id ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

function VideoBlock(props: Record<string, unknown>) {
  const d = readData<{ src?: string; caption?: string; poster?: string; title?: string }>(props);
  if (!d.src) return null;
  const embed = videoEmbed(d.src);
  return (
    <figure className="clear-both my-10">
      <div className="rounded-2xl overflow-hidden shadow-card bg-slate-900">
        {embed ? (
          <iframe
            src={embed}
            title={d.title || d.caption || "Video"}
            className="w-full aspect-video"
            allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        ) : (
          <video src={d.src} poster={d.poster} controls playsInline preload="metadata" className="w-full max-h-[80vh]" />
        )}
      </div>
      <Caption>{d.caption}</Caption>
    </figure>
  );
}

function ButtonBlock(props: Record<string, unknown>) {
  const d = readData<{ href?: string; label?: string; variant?: string }>(props);
  if (!d.href) return null;
  return (
    <p className="clear-both my-8 text-center">
      <a
        href={d.href}
        className={cn(
          "inline-flex items-center gap-2 px-7 py-3.5 rounded-full font-display font-bold transition-colors",
          d.variant === "secondary"
            ? "border-2 border-cta-primary/20 text-cta-primary hover:bg-lavender-light/30"
            : "bg-cta-primary text-white hover:bg-cta-primary-hover shadow-lg shadow-cta-primary/30"
        )}
      >
        {d.label || "Learn more"}
        <ArrowRight className="w-4 h-4" />
      </a>
    </p>
  );
}

function InflatableBlock({
  data,
  inflatables,
  isEditorPreview,
}: {
  data: Record<string, unknown>;
  inflatables?: Record<string, InlineInflatable>;
  isEditorPreview?: boolean;
}) {
  const d = readData<{ slug?: string }>(data);
  const item = d.slug ? inflatables?.[d.slug] : undefined;
  if (!item) {
    return isEditorPreview ? (
      <p className="clear-both my-6 rounded-xl border-2 border-dashed border-slate-300 p-4 text-sm text-slate-500">
        Inflatable card: {d.slug || "(no slug)"} {d.slug && "(shown on the live post)"}
      </p>
    ) : null;
  }
  return (
    <a
      href={`/inflatables/${item.slug}`}
      className="clear-both my-8 glass-card flex items-center gap-5 p-4 pr-6 group hover:shadow-hover transition-shadow"
    >
      <div className="w-28 h-24 shrink-0 rounded-xl bg-gradient-to-br from-lavender-light/50 to-peach-light/50 overflow-hidden flex items-center justify-center">
        {item.mainImageUrl ? (
          <Photo src={item.mainImageUrl} alt={item.name} sizes="112px" className="w-full h-full object-contain p-1" />
        ) : (
          <span className="text-4xl">🎪</span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <span className="block font-display font-bold text-lg text-text-primary group-hover:text-cta-primary transition-colors">
          {item.name}
        </span>
        <span className="block text-sm text-text-muted">
          {[item.subtitle, item.price ? `from $${item.price}` : null, item.spaceRequired ? `needs ${item.spaceRequired}` : null]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>
      <ArrowRight className="w-5 h-5 text-cta-primary shrink-0" />
    </a>
  );
}

function buildComponents(props: BlogMarkdownProps): Components {
  const components: Record<string, ComponentType<Record<string, unknown> & { children?: ReactNode }>> = {
    // The page title is the only h1, so headings in the body start at h2.
    h1: ({ children }) => (
      <h2 id={slugify(textOf(children))} className="clear-both font-display font-bold text-2xl md:text-3xl text-text-primary mt-10 mb-4 scroll-mt-28">
        {children}
      </h2>
    ),
    h2: ({ children }) => (
      <h2 id={slugify(textOf(children))} className="clear-both font-display font-bold text-2xl md:text-3xl text-text-primary mt-10 mb-4 scroll-mt-28">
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
    p: ({ children }) => (
      <p className="text-text-secondary text-lg leading-relaxed mb-5">{children}</p>
    ),
    a: ({ href, children }) => {
      const url = typeof href === "string" ? href : undefined;
      const external = url?.startsWith("http") && !url.startsWith("https://jerseyjumpy.com");
      return (
        <a
          href={url}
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
    strong: ({ children }) => <strong className="font-semibold text-text-primary">{children}</strong>,
    blockquote: ({ children }) => (
      <blockquote className="clear-both border-l-4 border-lavender pl-5 my-6 italic text-text-secondary [&>p]:mb-2">
        {children}
      </blockquote>
    ),
    hr: () => <hr className="clear-both my-10 border-lavender-light" />,
    // Photos on their own line become jj-image blocks; this only handles the
    // rare image that has to stay inline (e.g. inside a link).
    img: ({ src, alt }) => (
      <Photo src={typeof src === "string" ? src : ""} alt={typeof alt === "string" ? alt : ""} sizes={SIZE_HINTS.medium} className="inline-block max-w-full rounded-xl" />
    ),
    table: ({ children }) => (
      <div className="clear-both my-6 overflow-x-auto rounded-xl border border-lavender-light">
        <table className="w-full text-left text-text-secondary">{children}</table>
      </div>
    ),
    thead: ({ children }) => <thead className="bg-lavender-light/40">{children}</thead>,
    th: ({ children }) => <th className="px-4 py-3 font-semibold text-text-primary">{children}</th>,
    td: ({ children }) => <td className="px-4 py-3 border-t border-lavender-light/60">{children}</td>,
    code: ({ children }) => (
      <code className="px-1.5 py-0.5 rounded bg-lavender-light/50 text-sm">{children}</code>
    ),

    "jj-image": ImageBlock,
    "jj-gallery": GalleryBlock,
    "jj-split": SplitBlock,
    "jj-callout": CalloutBlock,
    "jj-video": VideoBlock,
    "jj-button": ButtonBlock,
    "jj-inflatable": (data) => (
      <InflatableBlock data={data} inflatables={props.inflatables} isEditorPreview={props.isEditorPreview} />
    ),
  };
  return components as Components;
}

export function BlogMarkdown(props: BlogMarkdownProps) {
  return (
    <div className="flow-root">
      <Markdown
        remarkPlugins={[remarkGfm, remarkDirective, remarkBlogDirectives]}
        components={buildComponents(props)}
        skipHtml
      >
        {props.content}
      </Markdown>
    </div>
  );
}
