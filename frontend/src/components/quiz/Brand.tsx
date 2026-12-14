import { Sun } from "lucide-react";
import { mediaUrl } from "@/lib/api";
import { useSettings, useSiteTitle } from "@/lib/live";
import { cn } from "@/lib/utils";

/** Site-title wordmark (editable by admins); shows the admin-uploaded authorized logo when there is one. */
export function BrandLogo({ size = "md", dark = false, className }: { size?: "sm" | "md" | "lg" | "xl"; dark?: boolean; className?: string }) {
  const { data } = useSettings();
  const title = useSiteTitle();
  const sizes = {
    sm: { img: "h-9 w-9", text: "text-base sm:text-lg", icon: "h-5 w-5", box: "h-9 w-9" },
    md: { img: "h-11 w-11", text: "text-2xl", icon: "h-6 w-6", box: "h-11 w-11" },
    lg: { img: "h-16 w-16", text: "text-3xl sm:text-4xl", icon: "h-9 w-9", box: "h-16 w-16" },
    xl: { img: "h-24 w-24", text: "text-4xl sm:text-6xl", icon: "h-12 w-12", box: "h-24 w-24" },
  }[size];
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)} data-testid="brand-logo">
      {data?.logo_media_id ? (
        <img src={mediaUrl(data.logo_media_id)} alt="Logo" className={cn(sizes.img, "shrink-0 rounded-2xl object-cover shadow-sm")} />
      ) : (
        <span className={cn(sizes.box, "grid shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-amber-300 via-orange-400 to-rose-400 text-white shadow-md")}>
          <Sun className={sizes.icon} strokeWidth={2.5} />
        </span>
      )}
      <span
        className={cn("font-heading font-black tracking-tight leading-tight min-w-0", sizes.text, size === "sm" ? "truncate max-w-[55vw] sm:max-w-md" : "", dark ? "text-white" : "text-slate-900")}
        data-testid="brand-title"
      >
        {title}
      </span>
    </div>
  );
}
