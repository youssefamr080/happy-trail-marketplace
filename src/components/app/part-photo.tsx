import { useEffect, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ImageOff, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { downloadAttachment } from "@/lib/queries";
import { generatePartPhoto } from "@/lib/part-photos.functions";
import { errorMessage } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Authenticated blob URL for a part photo (never creates a durable signed link). */
export function usePartPhotoUrl(path: string | null | undefined) {
  const { data: blob } = useQuery({
    queryKey: ["attachment-blob", path],
    queryFn: () => downloadAttachment(path),
    enabled: !!path,
    staleTime: 10 * 60 * 1000,
  });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(blob);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [blob]);
  return url;
}

/** Square part photo with a neutral placeholder when there's no image yet. */
export function PartPhoto({
  path,
  alt,
  className,
  iconClassName,
}: {
  path: string | null | undefined;
  alt: string;
  className?: string;
  iconClassName?: string;
}) {
  const url = usePartPhotoUrl(path);
  return (
    <div className={cn("grid shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted", className)}>
      {url ? (
        <img src={url} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : (
        <ImageOff className={cn("size-5 text-muted-foreground", iconClassName)} aria-hidden />
      )}
    </div>
  );
}

/** Hook to generate (or regenerate) one part's AI photo and refresh lists. */
export function useGeneratePartPhoto() {
  const run = useServerFn(generatePartPhoto);
  const qc = useQueryClient();
  return async (partId: string) => {
    await run({ data: { partId } });
    await qc.invalidateQueries({ queryKey: ["parts"] });
    await qc.invalidateQueries({ queryKey: ["purchase_orders"] });
  };
}

export function GeneratePhotoButton({
  partId,
  hasPhoto,
  trigger,
}: {
  partId: string;
  hasPhoto: boolean;
  trigger?: (busy: boolean) => ReactNode;
}) {
  const generate = useGeneratePartPhoto();
  const [busy, setBusy] = useState(false);

  async function onClick() {
    if (hasPhoto && !confirm("الصورة الحالية هتتبدل بصورة جديدة متولّدة بالذكاء الاصطناعي. تكمل؟")) return;
    setBusy(true);
    try {
      await generate(partId);
      toast.success("تم توليد صورة القطعة");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button type="button" size="sm" variant="secondary" onClick={onClick} disabled={busy}>
      {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
      {trigger ? trigger(busy) : busy ? "جاري التوليد..." : hasPhoto ? "صورة جديدة بالذكاء الاصطناعي" : "توليد صورة بالذكاء الاصطناعي"}
    </Button>
  );
}
