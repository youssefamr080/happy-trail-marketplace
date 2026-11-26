import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MessageResponse } from "@/components/ai-elements/message";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { AssistantMark } from "@/components/app/assistant-mark";
import { Panel } from "@/components/app/ui-bits";
import { getDailyBrief } from "@/lib/ai.functions";
import { errorMessage, todayISO } from "@/lib/format";

type Brief = { text: string; generatedAt: string; truncated?: string[] };
const key = (userId: string) => `estore.brief.${userId}.${todayISO()}`;

/** AI summary of today's most urgent issues; generated once a day per user in this browser, refreshable. */
export function DailyBrief({ userId }: { userId: string }) {
  const run = useServerFn(getDailyBrief);
  const [brief, setBrief] = useState<Brief | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await run();
      if (res.error) {
        setError(res.error);
        return;
      }
      const b = { text: res.text, generatedAt: res.generatedAt, truncated: res.truncated };
      setBrief(b);
      localStorage.setItem(key(userId), JSON.stringify(b));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const cached = localStorage.getItem(key(userId));
    if (cached) {
      try {
        setBrief(JSON.parse(cached) as Brief);
        return;
      } catch {
        /* regenerate below */
      }
    }
    void generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per user/day
  }, [userId]);

  return (
    <Panel className="mb-6 overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-2.5">
          <AssistantMark className="size-8 text-sm" />
          <div>
            <h2 className="text-sm font-bold">ملخص النهارده بالذكاء الاصطناعي</h2>
            {brief && (
              <p className="text-xs text-muted-foreground">
                اتعمل الساعة {new Date(brief.generatedAt).toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}
              </p>
            )}
          </div>
        </div>
        <Button size="sm" variant="ghost" onClick={generate} disabled={busy} aria-label="تحديث الملخص">
          {busy ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          <span className="hidden sm:inline">تحديث</span>
        </Button>
      </div>
      <div className="px-4 py-3 text-sm leading-relaxed">
        {busy && !brief && <Shimmer>بيراجع المخزن والشهادات...</Shimmer>}
        {error && <p className="text-destructive">{error}</p>}
        {brief && <MessageResponse>{brief.text}</MessageResponse>}
        {brief?.truncated && brief.truncated.length > 0 && (
          <p className="mt-2 rounded-md bg-warning-soft px-3 py-1.5 text-xs text-warning-foreground">
            تنبيه: الملخص اعتمد على بيانات جزئية لتجاوز الحد: {brief.truncated.join("، ")}.
          </p>
        )}
      </div>
    </Panel>
  );
}
