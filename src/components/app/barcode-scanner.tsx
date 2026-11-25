import { useEffect, useRef, useState } from "react";
import { CameraOff } from "lucide-react";

type Controls = { stop: () => void };

/**
 * Live camera barcode reader (1D codes + QR). The ZXing library is loaded lazily in the
 * browser only. Calls onDetected once per distinct code; the parent decides when to unmount.
 */
export function BarcodeScanner({ onDetected }: { onDetected: (code: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onDetectedRef = useRef(onDetected);
  onDetectedRef.current = onDetected;
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let controls: Controls | null = null;
    let cancelled = false;
    let last = "";

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setError("المتصفح ده مش بيدعم الكاميرا. اكتب الكود بإيدك.");
          return;
        }
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled || !videoRef.current) return;
        const reader = new BrowserMultiFormatReader();
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          videoRef.current,
          (result) => {
            if (!result) return;
            const text = result.getText().trim();
            if (!text || text === last) return;
            last = text;
            navigator.vibrate?.(60);
            onDetectedRef.current(text);
          },
        );
        if (cancelled) controls.stop();
      } catch (e) {
        const name = e && typeof e === "object" && "name" in e ? String((e as { name: unknown }).name) : "";
        setError(
          name === "NotAllowedError"
            ? "مسموحش للكاميرا. اسمح بالكاميرا من إعدادات المتصفح، أو اكتب الكود بإيدك."
            : name === "NotFoundError"
              ? "مفيش كاميرا على الجهاز ده. اكتب الكود بإيدك أو استخدم قارئ باركود."
              : "ماقدرناش نشغّل الكاميرا. اكتب الكود بإيدك.",
        );
      }
    })();

    return () => {
      cancelled = true;
      controls?.stop();
    };
  }, []);

  if (error) {
    return (
      <div className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-lg border border-dashed bg-muted p-4 text-center text-sm text-muted-foreground">
        <CameraOff className="size-6" />
        {error}
      </div>
    );
  }

  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-ink">
      <video ref={videoRef} className="size-full object-cover" muted playsInline />
      <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-md border-2 border-warning scan-mask">
        <div className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 animate-pulse bg-destructive" />
      </div>
      <p className="absolute inset-x-0 bottom-2 text-center text-xs text-ink-foreground">وجّه الكاميرا على الباركود</p>
    </div>
  );
}
