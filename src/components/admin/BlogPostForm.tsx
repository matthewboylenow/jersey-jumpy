"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { ArrowLeft, ImagePlus, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MediaUpload } from "@/components/admin/MediaUpload";
import { BlogGalleryEditor } from "@/components/admin/BlogGalleryEditor";
import { BlogPreviewLink } from "@/components/admin/BlogPreviewLink";
import { BlogMarkdown, type InlineInflatable } from "@/components/blog/BlogMarkdown";
import { ACCEPTED_IMAGE_TYPES } from "@/lib/blob";
import {
  POST_TYPES,
  dateToZonedInput,
  formatPostDateTime,
  getPostDescription,
  getPostState,
  slugify,
  truncate,
  zonedInputToDate,
} from "@/lib/blog";
import type { BlogFaq, BlogImage, BlogPost } from "@/lib/db/schema";

interface FormValues {
  title: string;
  slug: string;
  postType: string;
  featuredInflatableId: string; // "" for none
  authorName: string;
  summary: string;
  content: string;
  seasonalTip: string;
  coverImageUrl: string;
  coverImageAlt: string;
  gallery: BlogImage[];
  faqs: BlogFaq[];
  metaTitle: string;
  metaDescription: string;
  status: "draft" | "published";
  publishAtLocal: string; // datetime-local value in New Jersey time
}

interface BlogPostFormProps {
  post: BlogPost | null;
  inflatables: (InlineInflatable & { id: number })[];
}

const LAYOUT_SNIPPETS: { label: string; code: string }[] = [
  { label: "Photo with caption (size: small, medium, wide, full)", code: '::image{src="PHOTO_URL" alt="What is in the photo" caption="Optional caption" size="wide"}' },
  { label: "Photo beside the text (align: left or right)", code: '::image{src="PHOTO_URL" alt="…" align="right"}' },
  { label: "Photo gallery (columns 2-4; aspect: original, square, landscape, portrait)", code: ':::gallery{columns=3 aspect="original"}\n![Alt text](PHOTO_URL "Caption")\n![Alt text](PHOTO_URL)\n:::' },
  { label: "Photo and text side by side (side: left or right)", code: ':::split{src="PHOTO_URL" alt="…" side="left"}\n### Heading\nText that sits next to the photo.\n:::' },
  { label: "Callout box (type: tip, info, warning, note)", code: ':::callout{type="tip" title="Book early"}\nCommunion weekends fill up by March.\n:::' },
  { label: "Inflatable card", code: '::inflatable{slug="fire-n-ice"}' },
  { label: "Video (uploaded file, YouTube or Vimeo link)", code: '::video{src="VIDEO_URL" caption="Optional caption"}' },
  { label: "Button", code: '::button[Check your date]{href="/contact"}' },
];

function Counter({ value, max }: { value: string; max: number }) {
  const over = value.length > max;
  return (
    <span className={over ? "text-red-600" : "text-slate-400"}>
      {value.length}/{max}
    </span>
  );
}

export function BlogPostForm({ post, inflatables }: BlogPostFormProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [slugTouched, setSlugTouched] = useState(Boolean(post));
  const [insertingImage, setInsertingImage] = useState(false);
  const contentRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const { register, control, handleSubmit, watch, setValue, getValues } = useForm<FormValues>({
    defaultValues: {
      title: post?.title ?? "",
      slug: post?.slug ?? "",
      postType: post?.postType ?? "jumpy-of-the-month",
      featuredInflatableId: post?.featuredInflatableId ? String(post.featuredInflatableId) : "",
      authorName: post?.authorName ?? "",
      summary: post?.summary ?? "",
      content: post?.content ?? "",
      seasonalTip: post?.seasonalTip ?? "",
      coverImageUrl: post?.coverImageUrl ?? "",
      coverImageAlt: post?.coverImageAlt ?? "",
      gallery: post?.gallery ?? [],
      faqs: post?.faqs ?? [],
      metaTitle: post?.metaTitle ?? "",
      metaDescription: post?.metaDescription ?? "",
      status: post?.status === "published" ? "published" : "draft",
      publishAtLocal: post?.publishAt ? dateToZonedInput(post.publishAt) : "",
    },
  });

  const faqFields = useFieldArray({ control, name: "faqs" });
  const inflatablesBySlug = Object.fromEntries(inflatables.map((i) => [i.slug, i]));
  const values = watch();

  const publishAt = values.publishAtLocal ? zonedInputToDate(values.publishAtLocal) : null;
  const state = getPostState({ status: values.status, publishAt: publishAt ?? (values.status === "published" ? new Date() : null) });
  const stateText =
    state === "draft"
      ? "Draft: only visible through the preview link."
      : state === "scheduled"
        ? `Scheduled: goes live on its own ${formatPostDateTime(publishAt!)}.`
        : publishAt
          ? `Live since ${formatPostDateTime(publishAt)}.`
          : "Goes live as soon as you save.";

  const snippetTitle = values.metaTitle || values.title || "Post title";
  const snippetDescription = truncate(
    getPostDescription({
      metaDescription: values.metaDescription,
      summary: values.summary,
      content: values.content,
    }) || "Add a summary or meta description.",
    160
  );

  // Upload a photo and drop it into the post body where the cursor is.
  const insertImage = async (file: File) => {
    setInsertingImage(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("type", "image");
      const response = await fetch("/api/admin/upload", { method: "POST", body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Upload failed");

      const markdown = `\n\n![Describe the photo](${data.url})\n\n`;
      const textarea = contentRef.current;
      const current = getValues("content");
      const at = textarea ? textarea.selectionStart : current.length;
      setValue("content", current.slice(0, at) + markdown + current.slice(at), { shouldDirty: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setInsertingImage(false);
    }
  };

  const onSubmit = async (data: FormValues) => {
    setSaving(true);
    setError(null);

    const missingAlt = data.gallery.some((img) => !img.alt.trim());
    if (missingAlt) {
      setError("Every gallery photo needs alt text.");
      setSaving(false);
      return;
    }

    const payload = {
      title: data.title,
      slug: data.slug,
      postType: data.postType,
      featuredInflatableId: data.featuredInflatableId ? Number(data.featuredInflatableId) : null,
      authorName: data.authorName,
      summary: data.summary,
      content: data.content,
      seasonalTip: data.seasonalTip,
      coverImageUrl: data.coverImageUrl || null,
      coverImageAlt: data.coverImageAlt,
      gallery: data.gallery.map((img) => ({
        url: img.url,
        alt: img.alt.trim(),
        ...(img.caption?.trim() ? { caption: img.caption.trim() } : {}),
      })),
      faqs: data.faqs.filter((f) => f.question.trim() && f.answer.trim()),
      metaTitle: data.metaTitle,
      metaDescription: data.metaDescription,
      status: data.status,
      publishAt: data.publishAtLocal ? zonedInputToDate(data.publishAtLocal)?.toISOString() ?? null : null,
    };

    try {
      const response = await fetch(post ? `/api/admin/blog/${post.id}` : "/api/admin/blog", {
        method: post ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not save the post");
      }

      if (post) {
        setSavedAt(new Date());
        setTimeout(() => setSavedAt(null), 3000);
        router.refresh();
      } else {
        // Stay in the editor so the preview link is available right away.
        router.push(`/admin/blog/${result.id}`);
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the post");
    } finally {
      setSaving(false);
    }
  };

  const { ref: contentRegisterRef, ...contentRegister } = register("content");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
      {/* Basics */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <h2 className="text-lg font-semibold text-slate-900">Post</h2>

        <div className="space-y-2">
          <Label htmlFor="title">Title *</Label>
          <Input
            id="title"
            {...register("title", {
              required: true,
              onChange: (e) => {
                if (!slugTouched) setValue("slug", slugify(e.target.value));
              },
            })}
            placeholder="e.g. Jumpy of the Month: The Fire N Ice Water Slide"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="slug">URL</Label>
          <div className="flex items-center rounded-md border border-input bg-slate-50 pl-3">
            <span className="text-sm text-slate-500 whitespace-nowrap">jerseyjumpy.com/blog/</span>
            <Input
              id="slug"
              className="border-0 bg-transparent shadow-none focus-visible:ring-0 pl-0.5"
              {...register("slug", {
                // Allow a trailing dash while typing; tidy up fully on blur.
                onChange: (e) => {
                  setSlugTouched(true);
                  setValue(
                    "slug",
                    e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-{2,}/g, "-")
                  );
                },
                onBlur: (e) => setValue("slug", slugify(e.target.value)),
              })}
            />
          </div>
          {post && post.slug !== values.slug && getPostState(post) === "live" && (
            <p className="text-sm text-amber-600">
              This post is live. Changing the URL breaks any links already shared.
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label>Type</Label>
            <Controller
              control={control}
              name="postType"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {POST_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="space-y-2">
            <Label>Featured jumpy</Label>
            <Controller
              control={control}
              name="featuredInflatableId"
              render={({ field }) => (
                <Select
                  value={field.value || "none"}
                  onValueChange={(v) => field.onChange(v === "none" ? "" : v)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {inflatables.map((i) => (
                      <SelectItem key={i.id} value={String(i.id)}>
                        {i.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <p className="text-sm text-slate-500">
              Adds an &quot;at a glance&quot; card with its size, space needed, capacity and price.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="authorName">Author</Label>
          <Input id="authorName" {...register("authorName")} placeholder="Jersey Jumpy" />
        </div>
      </div>

      {/* Content */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <h2 className="text-lg font-semibold text-slate-900">Content</h2>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="summary">The short version</Label>
            <span className="text-sm"><Counter value={values.summary} max={320} /></span>
          </div>
          <Textarea
            id="summary"
            rows={3}
            {...register("summary")}
            placeholder="Two or three sentences that answer the post's main question directly."
          />
          <p className="text-sm text-slate-500">
            Shown in a highlighted box at the top. This is the part Google and AI
            assistants are most likely to quote, so lead with the answer.
          </p>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="content">Body</Label>
            <input
              ref={imageInputRef}
              type="file"
              accept={ACCEPTED_IMAGE_TYPES.join(",")}
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) insertImage(file);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => imageInputRef.current?.click()}
              disabled={insertingImage}
            >
              {insertingImage ? <Loader2 className="animate-spin" /> : <ImagePlus />}
              Insert photo
            </Button>
          </div>
          <Tabs defaultValue="write">
            <TabsList>
              <TabsTrigger value="write">Write</TabsTrigger>
              <TabsTrigger value="preview">Preview</TabsTrigger>
            </TabsList>
            <TabsContent value="write">
              <Textarea
                id="content"
                rows={22}
                className="font-mono text-sm"
                {...contentRegister}
                ref={(el) => {
                  contentRegisterRef(el);
                  contentRef.current = el;
                }}
                placeholder={"## What makes it great\n\nWrite in Markdown. Use ## for section headings, - for bullet lists, **bold**, and [link text](https://jerseyjumpy.com/inflatables)."}
              />
            </TabsContent>
            <TabsContent value="preview">
              <div className="min-h-[300px] rounded-md border border-slate-200 p-6">
                {values.content.trim() ? (
                  <BlogMarkdown content={values.content} inflatables={inflatablesBySlug} isEditorPreview />
                ) : (
                  <p className="text-slate-400">Nothing to preview yet.</p>
                )}
              </div>
            </TabsContent>
          </Tabs>
          <details className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm">
            <summary className="cursor-pointer font-medium text-slate-700">
              Layout options: galleries, photos beside text, callouts, buttons
            </summary>
            <div className="mt-3 space-y-3">
              {LAYOUT_SNIPPETS.map((s) => (
                <div key={s.label}>
                  <p className="text-slate-600 mb-1">{s.label}</p>
                  <pre className="whitespace-pre-wrap break-all rounded bg-white border border-slate-200 p-2 font-mono text-xs text-slate-800">
                    {s.code}
                  </pre>
                </div>
              ))}
              <p className="text-slate-500">
                Put each one on its own line. Lines starting with ::: open and close a block.
              </p>
            </div>
          </details>
          <p className="text-sm text-slate-500">
            Use question-style headings where they fit (&quot;How much space does a
            water slide need?&quot;) and answer right below them.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="seasonalTip">Seasonal tip</Label>
          <Textarea
            id="seasonalTip"
            rows={3}
            {...register("seasonalTip")}
            placeholder="e.g. Communion season books up fast. Reserve April and May dates by February."
          />
          <p className="text-sm text-slate-500">
            Shown in a &quot;Jumpy tip&quot; callout. Tie it to what&apos;s happening in NJ that month.
          </p>
        </div>
      </div>

      {/* Photos */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <h2 className="text-lg font-semibold text-slate-900">Photos</h2>

        <Controller
          control={control}
          name="coverImageUrl"
          render={({ field }) => (
            <MediaUpload
              label="Cover photo"
              type="image"
              value={field.value || undefined}
              onChange={(url) => field.onChange(url ?? "")}
            />
          )}
        />
        <div className="space-y-2">
          <Label htmlFor="coverImageAlt">Cover photo alt text</Label>
          <Input
            id="coverImageAlt"
            {...register("coverImageAlt")}
            placeholder="Describe what's in the photo"
          />
          <p className="text-sm text-slate-500">
            Also used when the post is shared on Facebook. Landscape photos work best.
          </p>
        </div>

        <div className="space-y-2">
          <Label>Party photo gallery</Label>
          <Controller
            control={control}
            name="gallery"
            render={({ field }) => <BlogGalleryEditor value={field.value} onChange={field.onChange} />}
          />
        </div>
      </div>

      {/* FAQs */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">FAQs</h2>
          <p className="text-sm text-slate-500 mt-1">
            Three to five questions parents actually ask. They show at the bottom
            of the post and are marked up so Google and AI assistants can use them.
          </p>
        </div>

        {faqFields.fields.map((field, index) => (
          <div key={field.id} className="rounded-lg border border-slate-200 p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Input
                {...register(`faqs.${index}.question`)}
                placeholder="Question, e.g. How much space does the Fire N Ice need?"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => faqFields.remove(index)}
                aria-label="Remove question"
                className="text-red-600 hover:text-red-700"
              >
                <Trash2 />
              </Button>
            </div>
            <Textarea rows={3} {...register(`faqs.${index}.answer`)} placeholder="Answer" />
          </div>
        ))}

        <Button type="button" variant="outline" onClick={() => faqFields.append({ question: "", answer: "" })}>
          <Plus />
          Add question
        </Button>
      </div>

      {/* SEO */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <h2 className="text-lg font-semibold text-slate-900">Search & sharing</h2>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="metaTitle">Search title</Label>
            <span className="text-sm"><Counter value={values.metaTitle} max={60} /></span>
          </div>
          <Input id="metaTitle" {...register("metaTitle")} placeholder="Defaults to the post title" />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="metaDescription">Search description</Label>
            <span className="text-sm"><Counter value={values.metaDescription} max={160} /></span>
          </div>
          <Textarea
            id="metaDescription"
            rows={2}
            {...register("metaDescription")}
            placeholder="Defaults to the short version"
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <p className="text-xs text-slate-500 mb-2">Google preview</p>
          <p className="text-sm text-slate-600">jerseyjumpy.com › blog › {values.slug || "post-url"}</p>
          <p className="text-lg text-[#1a0dab] leading-snug">
            {truncate(`${snippetTitle} | Jersey Jumpy`, 65)}
          </p>
          <p className="text-sm text-slate-600">{snippetDescription}</p>
        </div>
      </div>

      {/* Publishing */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-6">
        <h2 className="text-lg font-semibold text-slate-900">Publishing</h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2">
            <Label>Status</Label>
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="publishAtLocal">Publish date & time (New Jersey time)</Label>
            <Input id="publishAtLocal" type="datetime-local" {...register("publishAtLocal")} />
          </div>
        </div>

        <p className="text-sm font-medium text-slate-700">{stateText}</p>
        <p className="text-sm text-slate-500">
          To schedule, set the status to Published and pick a future date. The
          post appears on the site by itself at that time.
        </p>

        {post && (
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <Label>Preview link</Label>
            <BlogPreviewLink postId={post.id} token={post.previewToken} />
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 whitespace-pre-line">
          {error}
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-between">
        <Button type="button" variant="outline" asChild>
          <Link href="/admin/blog">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to posts
          </Link>
        </Button>
        <div className="flex items-center gap-3">
          {savedAt && <span className="text-sm text-slate-500">Saved</span>}
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                {post ? "Save changes" : "Create post"}
              </>
            )}
          </Button>
        </div>
      </div>
    </form>
  );
}
