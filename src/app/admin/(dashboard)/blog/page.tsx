import Image from "next/image";
import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { CalendarClock, Eye, EyeOff, FileText, Pencil, Plus, Radio } from "lucide-react";
import { getDb } from "@/lib/db";
import { blogPosts, inflatables } from "@/lib/db/schema";
import { getSettings } from "@/lib/settings";
import {
  POST_TYPE_LABELS,
  formatPostDateTime,
  getPostState,
  isBlogEnabled,
} from "@/lib/blog";
import { Button } from "@/components/ui/button";
import { GenericActions } from "@/components/admin/GenericActions";

export const revalidate = 0;

const STATE_STYLES = {
  draft: { label: "Draft", icon: FileText, className: "bg-slate-100 text-slate-600" },
  scheduled: { label: "Scheduled", icon: CalendarClock, className: "bg-amber-100 text-amber-700" },
  live: { label: "Live", icon: Radio, className: "bg-mint/20 text-mint-dark" },
};

export default async function BlogAdminPage() {
  const db = getDb();
  const [posts, inflatableNames, settings] = await Promise.all([
    // Undated drafts first, then newest publish date first.
    db
      .select()
      .from(blogPosts)
      .orderBy(sql`${blogPosts.publishAt} is not null`, desc(blogPosts.publishAt), desc(blogPosts.createdAt)),
    db.select({ id: inflatables.id, name: inflatables.name }).from(inflatables),
    getSettings(),
  ]);
  const nameById = new Map(inflatableNames.map((i) => [i.id, i.name]));
  const enabled = isBlogEnabled(settings);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Blog</h1>
          <p className="text-slate-600 mt-1">
            Jumpy of the Month features, season recaps and party tips
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/blog/new">
            <Plus className="w-4 h-4 mr-2" />
            New Post
          </Link>
        </Button>
      </div>

      <div
        className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-sm ${
          enabled ? "border-mint-dark/30 bg-mint/10 text-slate-700" : "border-amber-200 bg-amber-50 text-amber-800"
        }`}
      >
        {enabled ? <Eye className="w-4 h-4 mt-0.5 shrink-0" /> : <EyeOff className="w-4 h-4 mt-0.5 shrink-0" />}
        <p>
          {enabled ? (
            <>The blog is <strong>public</strong>. Live posts appear at /blog, in the menu and in the sitemap.</>
          ) : (
            <>
              The blog is <strong>hidden from the public</strong>. Preview links still
              work, and you can see /blog while logged in. Turn it on in{" "}
              <Link href="/admin/settings" className="underline">Settings</Link> when it&apos;s ready.
            </>
          )}
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        {posts.length === 0 ? (
          <div className="px-6 py-12 text-center text-slate-500">
            No posts yet. Start with the December season recap.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {posts.map((post) => {
              const state = getPostState(post);
              const style = STATE_STYLES[state];
              return (
                <div key={post.id} className="flex items-center gap-4 p-4 hover:bg-slate-50">
                  <div className="relative w-20 h-14 shrink-0 rounded-md overflow-hidden bg-slate-100">
                    {post.coverImageUrl ? (
                      <Image src={post.coverImageUrl} alt="" fill className="object-cover" sizes="80px" />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-2xl">🎈</div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <Link href={`/admin/blog/${post.id}`} className="font-medium text-slate-900 hover:text-cta-primary line-clamp-1">
                      {post.title}
                    </Link>
                    <p className="text-sm text-slate-500 line-clamp-1">
                      {POST_TYPE_LABELS[post.postType] ?? post.postType}
                      {post.featuredInflatableId && nameById.get(post.featuredInflatableId)
                        ? ` · ${nameById.get(post.featuredInflatableId)}`
                        : ""}
                      {post.publishAt ? ` · ${formatPostDateTime(post.publishAt)}` : " · No date yet"}
                    </p>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full shrink-0 ${style.className}`}>
                    <style.icon className="w-3 h-3" />
                    {style.label}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="sm" asChild>
                      <a href={`/blog/preview/${post.previewToken}`} target="_blank" rel="noopener noreferrer" aria-label="Open preview">
                        <Eye className="w-4 h-4" />
                      </a>
                    </Button>
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/admin/blog/${post.id}`} aria-label="Edit">
                        <Pencil className="w-4 h-4" />
                      </Link>
                    </Button>
                    <GenericActions id={post.id} isActive entityType="blog" showToggle={false} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
