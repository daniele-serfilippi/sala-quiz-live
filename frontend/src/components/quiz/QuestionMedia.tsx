import { mediaUrl } from "@/lib/api";
import type { MediaRef } from "@/lib/types";
import { cn } from "@/lib/utils";

export function QuestionMedia({ media, className }: { media: MediaRef | null | undefined; className?: string }) {
  if (!media) return null;
  if (media.kind === "video") {
    return (
      <video
        src={mediaUrl(media.id)}
        controls
        playsInline
        className={cn("rounded-3xl max-h-full max-w-full w-auto mx-auto bg-black", className)}
        data-testid="question-media-video"
      />
    );
  }
  return (
    <img
      src={mediaUrl(media.id)}
      alt="Immagine della domanda"
      className={cn("rounded-3xl object-contain max-h-full max-w-full w-auto mx-auto", className)}
      data-testid="question-media-image"
    />
  );
}
