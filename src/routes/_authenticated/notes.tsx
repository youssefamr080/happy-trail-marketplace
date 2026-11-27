import { useState, type FormEvent } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Calendar, CheckCircle2, Circle, Pencil, Plus, Search, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, Field, PageHeader, Panel } from "@/components/app/ui-bits";
import { notesQuery } from "@/lib/queries";
import { addDaysISO, formatArabicDayAndDate, noteReminderStatus, sortNotes } from "@/lib/notes";
import { errorMessage, fmtNum, todayISO } from "@/lib/format";
import { cn } from "@/lib/utils";

type NoteRow = Tables<"notes">;
type NoteFilter = "all" | "due" | "dated" | "undated" | "done";

export const Route = createFileRoute("/_authenticated/notes")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "النوتة والتذكيرات — E-store" },
      { name: "description", content: "نوتة سريعة لحفظ الملاحظات والتذكيرات باليوم والتاريخ أو بدون تاريخ." },
      { property: "og:title", content: "النوتة والتذكيرات — E-store" },
      { property: "og:description", content: "نوتة سريعة لحفظ الملاحظات والتذكيرات باليوم والتاريخ أو بدون تاريخ." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  loader: ({ context: { queryClient } }) => queryClient.ensureQueryData(notesQuery),
  component: NotesPage,
});

function NotesPage() {
  const { data: notes } = useSuspenseQuery(notesQuery);
  const qc = useQueryClient();
  const today = todayISO();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [withDate, setWithDate] = useState(false);
  const [reminderDate, setReminderDate] = useState(today);
  const [busy, setBusy] = useState(false);

  const [filter, setFilter] = useState<NoteFilter>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<NoteRow | null>(null);

  const sorted = sortNotes(notes, today);
  const dueCount = notes.filter((n) => {
    const st = noteReminderStatus(n.reminder_date, n.is_done, today);
    return st === "overdue" || st === "today";
  }).length;

  const searchNorm = q.trim().toLowerCase();
  const visible = sorted.filter((n) => {
    const st = noteReminderStatus(n.reminder_date, n.is_done, today);
    if (filter === "due" && st !== "overdue" && st !== "today") return false;
    if (filter === "dated" && (!n.reminder_date || n.is_done)) return false;
    if (filter === "undated" && (Boolean(n.reminder_date) || n.is_done)) return false;
    if (filter === "done" && !n.is_done) return false;
    if (filter === "all" && n.is_done && !searchNorm) return true;
    if (!searchNorm) return true;
    return (
      n.title.toLowerCase().includes(searchNorm) ||
      (n.content ?? "").toLowerCase().includes(searchNorm) ||
      (n.reminder_date ?? "").includes(searchNorm)
    );
  });

  async function addNote(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      toast.error("اكتب عنوان الملاحظة أو التذكير");
      return;
    }
    setBusy(true);
    const { error } = await supabase.from("notes").insert({
      title: trimmed,
      content: content.trim() || null,
      reminder_date: withDate && reminderDate ? reminderDate : null,
    });
    setBusy(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(withDate ? "تمت إضافة التذكير" : "تمت إضافة الملاحظة");
    setTitle("");
    setContent("");
    setWithDate(false);
    setReminderDate(today);
    qc.invalidateQueries({ queryKey: ["notes"] });
  }

  async function toggleDone(note: NoteRow) {
    const { error } = await supabase.from("notes").update({ is_done: !note.is_done }).eq("id", note.id);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    qc.invalidateQueries({ queryKey: ["notes"] });
  }

  async function removeNote(id: string) {
    if (!confirm("متأكد إنك عايز تمسح الملاحظة دي؟")) return;
    const { error } = await supabase.from("notes").delete().eq("id", id);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم مسح الملاحظة");
    qc.invalidateQueries({ queryKey: ["notes"] });
  }

  return (
    <div>
      <PageHeader
        title="النوتة والتذكيرات"
        subtitle={`${fmtNum(notes.filter((n) => !n.is_done).length)} مفتوحة${dueCount > 0 ? ` · ${fmtNum(dueCount)} مستحقة اليوم أو متأخرة` : ""}`}
      />

      <Panel className="mb-6 p-4">
        <form onSubmit={addNote} className="grid gap-3">
          <Field label="عنوان الملاحظة أو التذكير" htmlFor="note-title">
            <Input
              id="note-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: مراجعة طلبية فلاتر الهواء / تجديد شهادة..."
              className="h-10"
            />
          </Field>
          <Field label="تفاصيل إضافية (اختياري)" htmlFor="note-body">
            <Textarea
              id="note-body"
              rows={2}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="اكتب أي تفاصيل هنا..."
            />
          </Field>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={withDate}
                onChange={(e) => setWithDate(e.target.checked)}
                className="size-4 accent-primary"
              />
              <Calendar className="size-4 text-muted-foreground" />
              <span>تحديد يوم وتاريخ للتذكير</span>
            </label>
            {withDate && (
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  type="date"
                  value={reminderDate}
                  onChange={(e) => setReminderDate(e.target.value)}
                  className="h-9 w-44"
                  aria-label="تاريخ التذكير"
                />
                <Button type="button" size="sm" variant="outline" onClick={() => setReminderDate(today)}>
                  اليوم
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setReminderDate(addDaysISO(today, 1))}>
                  غداً
                </Button>
              </div>
            )}
          </div>
          {withDate && reminderDate && (
            <p className="text-xs text-muted-foreground">
              موعد التذكير: <span className="font-medium text-foreground">{formatArabicDayAndDate(reminderDate)}</span>
            </p>
          )}
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              <Plus /> {busy ? "جاري الحفظ..." : "إضافة للنوتة"}
            </Button>
          </div>
        </form>
      </Panel>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-1 rounded-lg border bg-card p-1">
          {(
            [
              ["all", "الكل"],
              ["due", `اليوم والمتأخرة (${fmtNum(dueCount)})`],
              ["dated", "بتاريخ"],
              ["undated", "بدون تاريخ"],
              ["done", "مكتملة"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                filter === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="بحث في النوتة..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-10 ps-9"
            aria-label="بحث في النوتة"
          />
        </div>
      </div>

      {visible.length === 0 ? (
        <Panel>
          <EmptyState
            icon={<StickyNote />}
            title="مفيش ملاحظات هنا"
            hint="أضف ملاحظة سريعة فوق، سواء بيوم وتاريخ للتذكير أو بدون تاريخ."
          />
        </Panel>
      ) : (
        <Panel className="divide-y">
          {visible.map((note) => {
            const st = noteReminderStatus(note.reminder_date, note.is_done, today);
            return (
              <div key={note.id} className="flex items-start gap-3 p-4">
                <button
                  type="button"
                  onClick={() => toggleDone(note)}
                  aria-label={note.is_done ? "إعادة فتح الملاحظة" : "تحديد كمكتملة"}
                  className="mt-0.5 shrink-0 text-muted-foreground transition-colors hover:text-primary"
                >
                  {note.is_done ? <CheckCircle2 className="size-5 text-success" /> : <Circle className="size-5" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className={cn("font-medium", note.is_done && "text-muted-foreground line-through")}>
                      {note.title}
                    </p>
                    {st === "overdue" && <Badge variant="danger">متأخرة · {formatArabicDayAndDate(note.reminder_date)}</Badge>}
                    {st === "today" && <Badge variant="warning">اليوم · {formatArabicDayAndDate(note.reminder_date)}</Badge>}
                    {st === "upcoming" && <Badge variant="info">{formatArabicDayAndDate(note.reminder_date)}</Badge>}
                    {st === "undated" && <Badge variant="muted">بدون تاريخ</Badge>}
                    {st === "done" && (
                      <Badge variant="success">
                        تمت{note.reminder_date ? ` · ${formatArabicDayAndDate(note.reminder_date)}` : ""}
                      </Badge>
                    )}
                  </div>
                  {note.content && (
                    <p className={cn("mt-1 whitespace-pre-wrap text-sm text-muted-foreground", note.is_done && "line-through")}>
                      {note.content}
                    </p>
                  )}
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button variant="ghost" size="icon" aria-label="تعديل الملاحظة" onClick={() => setEditing(note)}>
                    <Pencil className="size-4" />
                  </Button>
                  <Button variant="ghost" size="icon" aria-label="مسح الملاحظة" onClick={() => removeNote(note.id)}>
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>
            );
          })}
        </Panel>
      )}

      {editing && (
        <EditNoteDialog
          note={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            qc.invalidateQueries({ queryKey: ["notes"] });
          }}
        />
      )}
    </div>
  );
}

function EditNoteDialog({
  note,
  onClose,
  onSaved,
}: {
  note: NoteRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content ?? "");
  const [withDate, setWithDate] = useState(Boolean(note.reminder_date));
  const [reminderDate, setReminderDate] = useState(note.reminder_date ?? todayISO());
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    const { error } = await supabase
      .from("notes")
      .update({
        title: title.trim(),
        content: content.trim() || null,
        reminder_date: withDate && reminderDate ? reminderDate : null,
      })
      .eq("id", note.id);
    setBusy(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success("تم حفظ التعديل");
    onSaved();
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>تعديل الملاحظة</DialogTitle></DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="العنوان" htmlFor="edit-note-title">
            <Input id="edit-note-title" required value={title} onChange={(e) => setTitle(e.target.value)} className="h-10" />
          </Field>
          <Field label="تفاصيل" htmlFor="edit-note-body">
            <Textarea id="edit-note-body" rows={3} value={content} onChange={(e) => setContent(e.target.value)} />
          </Field>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={withDate}
              onChange={(e) => setWithDate(e.target.checked)}
              className="size-4 accent-primary"
            />
            <span>تحديد يوم وتاريخ للتذكير</span>
          </label>
          {withDate && (
            <Field
              label="التاريخ"
              htmlFor="edit-note-date"
              hint={reminderDate ? formatArabicDayAndDate(reminderDate) : undefined}
            >
              <Input
                id="edit-note-date"
                type="date"
                value={reminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
                className="h-10"
              />
            </Field>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>إلغاء</Button>
            <Button type="submit" disabled={busy}>{busy ? "جاري الحفظ..." : "حفظ"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}