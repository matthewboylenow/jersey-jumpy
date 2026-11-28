import { cn } from "@/lib/utils";
import { POST_TYPE_LABELS, formatPostMonth } from "@/lib/blog";

const TYPE_COLORS: Record<string, string> = {
  "jumpy-of-the-month": "bg-cta-primary text-white",
  "season-recap": "bg-coral-dark text-white",
  "party-tips": "bg-sky-dark text-white",
};

interface PostTypeBadgeProps {
  postType: string;
  publishAt?: Date | string | null;
  className?: string;
}

// "Jumpy of the Month · December 2026", "Season Recap", ...
export function PostTypeBadge({ postType, publishAt, className }: PostTypeBadgeProps) {
  const label = POST_TYPE_LABELS[postType] ?? "Blog";
  const month = postType === "jumpy-of-the-month" && publishAt ? formatPostMonth(publishAt) : null;

  return (
    <span
      className={cn(
        "inline-flex items-center px-3 py-1 rounded-full text-xs font-bold",
        TYPE_COLORS[postType] ?? "bg-lavender text-text-primary",
        className
      )}
    >
      {label}
      {month && <span className="font-medium opacity-90">&nbsp;·&nbsp;{month}</span>}
    </span>
  );
}
