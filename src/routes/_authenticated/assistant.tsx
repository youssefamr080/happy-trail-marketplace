import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import { AssistantMark } from "@/components/app/assistant-mark";

export const Route = createFileRoute("/_authenticated/assistant")({
  head: () => ({
    meta: [
      { title: "المساعد الذكي — E-store" },
      { name: "description", content: "اسأل عن المخزن والشهادات بالكلام: القطع الناقصة، الشهادات المنتهية، والطلبات المفتوحة." },
      { property: "og:title", content: "المساعد الذكي — E-store" },
      { property: "og:description", content: "اسأل عن المخزن والشهادات بالكلام: القطع الناقصة، الشهادات المنتهية، والطلبات المفتوحة." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AssistantPage,
});

type ChatMessage = { id: string; role: "user" | "assistant"; content: string; error?: boolean };
type Status = "ready" | "submitted" | "streaming" | "error";

const STORAGE_KEY = "estore.assistant.v1";
const ERROR_MARK = "\u0000ERR:";
const STARTERS = [
  "إيه القطع اللي قربت تخلص؟",
  "مين شهادته منتهية أو قربت تنتهي؟",
  "إيه طلبات الشراء المفتوحة؟",
  "إيه أكتر قطع اتصرفت آخر شهر؟",
];

function loadMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as ChatMessage[]) : [];
    return Array.isArray(parsed) ? parsed.filter((m) => m && typeof m.content === "string") : [];
  } catch {
    return [];
  }
}

function AssistantPage() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [status, setStatus] = useState<Status>("ready");
  const [input, setInput] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    setMessages(loadMessages());
    setHydrated(true);
    textareaRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!hydrated || status === "streaming" || status === "submitted") return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-60)));
  }, [messages, status, hydrated]);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function send(text: string) {
    const content = text.trim();
    if (!content || status === "submitted" || status === "streaming") return;
    const userMsg: ChatMessage = { id: crypto.randomUUID(), role: "user", content };
    const history = [...messages.filter((m) => !m.error), userMsg];
    const assistantId = crypto.randomUUID();
    setMessages([...messages, userMsg]);
    setInput("");
    setStatus("submitted");

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({
          messages: history
            .filter((m) => m.role === "user")
            .slice(-15)
            .map(({ content: c }) => ({ role: "user" as const, content: c })),
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) throw new Error(res.status === 401 ? "لازم تسجل دخول تاني" : "المساعد مش متاح دلوقتي");

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let acc = "";
      setMessages((m) => [...m, { id: assistantId, role: "assistant", content: "" }]);
      setStatus("streaming");
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        acc += decoder.decode(value, { stream: true });
        const errAt = acc.indexOf(ERROR_MARK);
        const shown = errAt >= 0 ? acc.slice(0, errAt) : acc;
        setMessages((m) => m.map((x) => (x.id === assistantId ? { ...x, content: shown } : x)));
        if (errAt >= 0) throw new Error(acc.slice(errAt + ERROR_MARK.length));
      }
      if (!acc.trim()) throw new Error("المساعد ماردّش، جرّب تاني");
      setStatus("ready");
    } catch (err) {
      if (controller.signal.aborted) {
        setStatus("ready");
      } else {
        const msg = err instanceof Error ? err.message : "حصل خطأ";
        setMessages((m) => {
          const existing = m.find((x) => x.id === assistantId);
          if (existing && existing.content.trim()) return m;
          return [...m.filter((x) => x.id !== assistantId), { id: assistantId, role: "assistant", content: msg, error: true }];
        });
        setStatus("error");
        toast.error(msg);
      }
    } finally {
      abortRef.current = null;
      textareaRef.current?.focus();
    }
  }

  function onSubmit(message: PromptInputMessage) {
    void send(message.text);
  }

  function reset() {
    abortRef.current?.abort();
    setMessages([]);
    setStatus("ready");
    localStorage.removeItem(STORAGE_KEY);
    textareaRef.current?.focus();
  }

  const busy = status === "submitted" || status === "streaming";

  return (
    <div className="flex h-[calc(100dvh-13rem)] min-h-[28rem] flex-col lg:h-[calc(100dvh-5rem)]">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <AssistantMark />
          <div>
            <h1 className="text-xl font-bold leading-tight sm:text-2xl">مساعد E-store</h1>
            <p className="text-xs text-muted-foreground sm:text-sm">اسأله عن المخزن والشهادات، وبيرد من بياناتك الحالية</p>
          </div>
        </div>
        {messages.length > 0 && (
          <Button variant="outline" size="sm" onClick={reset}>
            <RotateCcw /> محادثة جديدة
          </Button>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card shadow-card">
        <Conversation className="min-h-0">
          <ConversationContent className="gap-5">
            {messages.length === 0 && (
              <div className="flex flex-col items-center gap-4 py-10 text-center">
                <AssistantMark className="size-14 text-2xl" />
                <div>
                  <p className="font-semibold">أهلاً! أنا مساعد المخزن</p>
                  <p className="mt-1 text-sm text-muted-foreground">اكتب سؤالك بالعامي، أو اختار سؤال من دول:</p>
                </div>
                <Suggestions className="justify-center">
                  {STARTERS.map((s) => (
                    <Suggestion key={s} suggestion={s} onClick={(v) => void send(v)} />
                  ))}
                </Suggestions>
              </div>
            )}
            {messages.map((m) => (
              <Message key={m.id} from={m.role}>
                <MessageContent
                  className={
                    m.role === "user"
                      ? "group-[.is-user]:bg-primary group-[.is-user]:text-primary-foreground"
                      : m.error
                        ? "text-destructive"
                        : "bg-transparent text-foreground"
                  }
                >
                  {m.role === "assistant" ? (
                    <MessageResponse isAnimating={status === "streaming" && m.id === messages[messages.length - 1]?.id}>
                      {m.content}
                    </MessageResponse>
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )}
                </MessageContent>
              </Message>
            ))}
            {status === "submitted" && (
              <Message from="assistant">
                <MessageContent className="bg-transparent">
                  <Shimmer>بيدوّر في بيانات المخزن...</Shimmer>
                </MessageContent>
              </Message>
            )}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>

        <div className="border-t p-3">
          <PromptInput onSubmit={onSubmit}>
            <PromptInputTextarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
              placeholder="مثلاً: إيه القطع المستوردة اللي تحت حد الطلب؟"
              dir="rtl"
            />
            <PromptInputFooter className="justify-end">
              <PromptInputSubmit
                status={status}
                disabled={!busy && !input.trim()}
                onStop={() => abortRef.current?.abort()}
                aria-label={busy ? "إيقاف" : "إرسال"}
              />
            </PromptInputFooter>
          </PromptInput>
        </div>
      </div>
    </div>
  );
}
