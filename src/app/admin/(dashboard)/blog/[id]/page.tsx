import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { blogPosts, inflatables } from "@/lib/db/schema";
import { BlogPostForm } from "@/components/admin/BlogPostForm";

export const revalidate = 0;

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function EditBlogPostPage({ params }: PageProps) {
  const { id } = await params;
  const isNew = id === "new";
  const db = getDb();

  const [post, inflatableOptions] = await Promise.all([
    isNew
      ? Promise.resolve(null)
      : db
          .select()
          .from(blogPosts)
          .where(eq(blogPosts.id, parseInt(id)))
          .limit(1)
          .then((rows) => rows[0] ?? null),
    db
      .select({
        id: inflatables.id,
        name: inflatables.name,
        slug: inflatables.slug,
        subtitle: inflatables.subtitle,
        mainImageUrl: inflatables.mainImageUrl,
        price: inflatables.price,
        spaceRequired: inflatables.spaceRequired,
      })
      .from(inflatables)
      .where(eq(inflatables.isActive, true))
      .orderBy(asc(inflatables.name)),
  ]);

  if (!isNew && !post) {
    notFound();
  }

  return (
    <div className="max-w-4xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">
          {isNew ? "New Post" : "Edit Post"}
        </h1>
        <p className="text-slate-600 mt-1">
          {isNew
            ? "Write a Jumpy of the Month feature, season recap or party tips post"
            : post!.title}
        </p>
      </div>

      <BlogPostForm post={post} inflatables={inflatableOptions} />
    </div>
  );
}
