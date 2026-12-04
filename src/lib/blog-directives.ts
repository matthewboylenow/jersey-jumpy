import type { Paragraph, PhrasingContent, Root, RootContent } from "mdast";
import type { LeafDirective } from "mdast-util-directive";
import { SKIP, visit } from "unist-util-visit";

/**
 * Layout building blocks for post bodies, written as markdown directives:
 *
 *   ::image{src="…" alt="…" caption="…" size="small|medium|wide|full" align="left|right"}
 *   :::gallery{columns=3 aspect="square|landscape|portrait|original"}
 *   ![alt](url "caption")
 *   :::
 *   :::split{src="…" alt="…" caption="…" side="left|right"}
 *   Text that sits beside the photo.
 *   :::
 *   :::callout{type="tip|info|warning|note" title="…"}
 *   :::
 *   ::inflatable{slug="fire-n-ice"}
 *   ::video{src="…" caption="…"}
 *   ::button[Check your date]{href="/contact"}
 *
 * Each becomes a custom element (jj-image, jj-gallery, …) that BlogMarkdown
 * renders. Everything a directive needs travels as one JSON prop (data-jj).
 */

export const BLOG_DIRECTIVES = {
  image: "leaf",
  gallery: "container",
  split: "container",
  callout: "container",
  inflatable: "leaf",
  video: "leaf",
  button: "leaf",
} as const;

export type DirectiveName = keyof typeof BLOG_DIRECTIVES;

export interface DirectiveImage {
  src: string;
  alt: string;
  caption?: string;
}

type AnyDirective = {
  type: "containerDirective" | "leafDirective" | "textDirective";
  name: string;
  attributes?: Record<string, string | null | undefined> | null;
  children: RootContent[];
  data?: { hName?: string; hProperties?: Record<string, unknown> };
};

function textContent(nodes: RootContent[] | PhrasingContent[]): string {
  return nodes
    .map((n) => {
      if ("value" in n && typeof n.value === "string") return n.value;
      if ("children" in n) return textContent(n.children as RootContent[]);
      return "";
    })
    .join("");
}

function attrs(node: AnyDirective): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(node.attributes ?? {})) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

function collectImages(nodes: RootContent[]): DirectiveImage[] {
  const images: DirectiveImage[] = [];
  const root = { type: "root", children: nodes } as Root;
  visit(root, (n) => {
    if (n.type === "image") {
      images.push({ src: n.url, alt: n.alt ?? "", ...(n.title ? { caption: n.title } : {}) });
    } else if (n.type === "leafDirective" && n.name === "image") {
      const a = attrs(n as unknown as AnyDirective);
      if (a.src) images.push({ src: a.src, alt: a.alt ?? "", ...(a.caption ? { caption: a.caption } : {}) });
    }
  });
  return images;
}

function setElement(node: AnyDirective, payload: Record<string, unknown>) {
  node.data = node.data ?? {};
  node.data.hName = `jj-${node.name}`;
  node.data.hProperties = { "data-jj": JSON.stringify(payload) };
}

function imageBlock(src: string, alt: string, caption?: string | null): LeafDirective {
  const node = {
    type: "leafDirective",
    name: "image",
    attributes: { src, alt, ...(caption ? { caption } : {}) },
    children: [],
  } as LeafDirective;
  setElement(node as unknown as AnyDirective, { src, alt, ...(caption ? { caption } : {}) });
  return node;
}

export function remarkBlogDirectives() {
  return (tree: Root) => {
    // 1. Directives -> custom elements.
    visit(tree, (node, index, parent) => {
      if (
        node.type !== "containerDirective" &&
        node.type !== "leafDirective" &&
        node.type !== "textDirective"
      ) {
        return;
      }
      const d = node as unknown as AnyDirective;

      // Inline ":word" isn't a feature here, so turn it back into the text
      // the author typed (e.g. "Ages 2:4" or "Note:tip").
      if (d.type === "textDirective") {
        if (parent && typeof index === "number") {
          const label = textContent(d.children);
          parent.children.splice(index, 1, {
            type: "text",
            value: `:${d.name}${label ? `[${label}]` : ""}`,
          } as never);
        }
        return;
      }

      const a = attrs(d);
      const label = textContent(d.children).trim();

      switch (d.name) {
        case "image":
          setElement(d, { ...a, alt: a.alt ?? label });
          d.children = [];
          return SKIP;
        case "gallery": {
          // Photos in a gallery may be on one line or several; collect them all.
          // The container's own "[label]" line is skipped.
          const body = d.children.filter(
            (c) => !(c.type === "paragraph" && (c.data as { directiveLabel?: boolean } | undefined)?.directiveLabel)
          );
          setElement(d, { ...a, images: collectImages(body) });
          d.children = [];
          return SKIP;
        }
        case "split":
        case "callout":
          setElement(d, a);
          return; // keep the markdown inside
        case "inflatable":
        case "video":
          setElement(d, a);
          d.children = [];
          return SKIP;
        case "button":
          setElement(d, { ...a, label: a.label ?? label });
          d.children = [];
          return SKIP;
        default:
          // Unknown directive: show its contents as a plain block.
          d.data = { hName: "div" };
          return;
      }
    });

    // 2. Photos written inside a paragraph become their own blocks, so a
    //    captioned <figure> never ends up nested in a <p>.
    visit(tree, "paragraph", (node: Paragraph, index, parent) => {
      if (!parent || typeof index !== "number") return;
      if (!node.children.some((c) => c.type === "image")) return;

      const out: RootContent[] = [];
      let buffer: PhrasingContent[] = [];
      const flush = () => {
        if (buffer.some((c) => c.type !== "text" || c.value.trim())) {
          out.push({ type: "paragraph", children: buffer });
        }
        buffer = [];
      };
      for (const child of node.children) {
        if (child.type === "image") {
          flush();
          out.push(imageBlock(child.url, child.alt ?? "", child.title));
        } else {
          buffer.push(child);
        }
      }
      flush();

      parent.children.splice(index, 1, ...out);
      return [SKIP, index + out.length];
    });
  };
}

// --- Plain-markdown fallback (AI content endpoint, meta descriptions, lint) ---

function parseAttrs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([a-zA-Z][\w-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s}]+))/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) out[m[1]] = m[2] ?? m[3] ?? m[4] ?? "";
  return out;
}

/**
 * Rewrites layout directives as ordinary markdown (images, links, text) for
 * places that show the post outside the site's own renderer.
 */
export function directivesToMarkdown(
  markdown: string,
  inflatableUrl: (slug: string) => string = (slug) => `https://jerseyjumpy.com/inflatables/${slug}`
): string {
  return markdown
    .split("\n")
    .map((line) => {
      const leaf = /^\s*::(\w+)(?:\[([^\]]*)\])?(?:\{(.*)\})?\s*$/.exec(line);
      if (leaf) {
        const [, name, label, raw] = leaf;
        const a = parseAttrs(raw ?? "");
        switch (name) {
          case "image":
            return a.src ? `![${a.alt ?? label ?? ""}](${a.src}${a.caption ? ` "${a.caption.replace(/"/g, "'")}"` : ""})` : "";
          case "inflatable":
            return a.slug ? `[See the ${a.slug.replace(/-/g, " ")}](${inflatableUrl(a.slug)})` : "";
          case "video":
            return a.src ? `[Watch the video${a.caption ? `: ${a.caption}` : ""}](${a.src})` : "";
          case "button":
            return a.href ? `[${a.label ?? label ?? a.href}](${absolute(a.href)})` : "";
          default:
            return "";
        }
      }
      const open = /^\s*:::+(\w+)(?:\[([^\]]*)\])?(?:\{(.*)\})?\s*$/.exec(line);
      if (open) {
        const [, name, label, raw] = open;
        const a = parseAttrs(raw ?? "");
        if (name === "split" && a.src) {
          return `![${a.alt ?? ""}](${a.src}${a.caption ? ` "${a.caption.replace(/"/g, "'")}"` : ""})`;
        }
        if (name === "callout") {
          const title = a.title ?? label;
          return title ? `**${title}**` : "";
        }
        return "";
      }
      if (/^\s*:::+\s*$/.test(line)) return "";
      return line;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function absolute(href: string): string {
  return href.startsWith("/") && !href.startsWith("//") ? `https://jerseyjumpy.com${href}` : href;
}

/** Every directive name used in a body, e.g. for linting. */
export function findDirectives(markdown: string): { name: string; attrs: Record<string, string>; line: number }[] {
  const found: { name: string; attrs: Record<string, string>; line: number }[] = [];
  markdown.split("\n").forEach((line, i) => {
    const m = /^\s*:{2,}(\w+)(?:\[[^\]]*\])?(?:\{(.*)\})?\s*$/.exec(line);
    if (m) found.push({ name: m[1], attrs: parseAttrs(m[2] ?? ""), line: i + 1 });
  });
  return found;
}
