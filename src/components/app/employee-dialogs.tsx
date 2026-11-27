import { useState, type FormEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field, NativeSelect } from "@/components/app/ui-bits";
import { uploadAttachment } from "@/lib/queries";
import { extractCertificateFileText } from "@/lib/certificate-extract.functions";
import { errorMessage } from "@/lib/format";

type Employee = Tables<"employees">;

export function EmployeeDialog({ employee, trigger }: { employee?: Employee; trigger: ReactNode }) {
  const qc = useQueryClient();
  const init = {
    full_name: employee?.full_name ?? "",
    job_title: employee?.job_title ?? "",
    department: employee?.department ?? "",
    phone: employee?.phone ?? "",
    email: employee?.email ?? "",
  };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const payload = {
      full_name: f.full_name.trim(),
      job_title: f.job_title || null,
      department: f.department || null,
      phone: f.phone || null,
      email: f.email || null,
    };
    const { error } = employee
      ? await supabase.from("employees").update(payload).eq("id", employee.id)
      : await supabase.from("employees").insert(payload);
    setBusy(false);
    if (error) {
      toast.error(errorMessage(error));
      return;
    }
    toast.success(employee ? "تم حفظ التعديلات" : "تمت إضافة الموظف");
    setOpen(false);
    if (!employee) setF(init);
    qc.invalidateQueries();
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setF(init); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{employee ? "تعديل بيانات الموظف" : "إضافة موظف"}</DialogTitle></DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="الاسم" htmlFor="en"><Input id="en" required value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} className="h-10" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="الوظيفة" htmlFor="ej"><Input id="ej" value={f.job_title} onChange={(e) => setF({ ...f, job_title: e.target.value })} className="h-10" /></Field>
            <Field label="القسم" htmlFor="ed"><Input id="ed" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value })} className="h-10" /></Field>
          </div>
          <Field label="رقم التليفون" htmlFor="ep"><Input id="ep" type="tel" dir="ltr" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} className="h-10 text-start" /></Field>
          <Field label="الإيميل" htmlFor="ee"><Input id="ee" type="email" dir="ltr" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className="h-10 text-start" /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button type="submit" disabled={busy}>{busy ? "جاري الحفظ..." : "حفظ"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Cert = Tables<"certificates_view">;

export function CertificateDialog({
  employeeId,
  certificate,
  types,
  trigger,
}: {
  employeeId: string;
  certificate?: Cert;
  types: Tables<"certificate_types">[];
  trigger: ReactNode;
}) {
  const qc = useQueryClient();
  const extractFileText = useServerFn(extractCertificateFileText);
  const init = {
    certificate_type_id: certificate?.certificate_type_id ?? types[0]?.id ?? "",
    certificate_number: certificate?.certificate_number ?? "",
    issuer: certificate?.issuer ?? "",
    issue_date: certificate?.issue_date ?? "",
    expiry_date: certificate?.expiry_date ?? "",
  };
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(init);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (f.issue_date && f.expiry_date && f.expiry_date < f.issue_date) {
      toast.error("تاريخ الانتهاء لازم يكون بعد تاريخ الإصدار");
      return;
    }
    setBusy(true);
    setStatusLabel(file ? "جاري رفع الملف..." : "جاري الحفظ...");
    try {
      const file_path = file ? await uploadAttachment("certificates", file) : undefined;
      let extracted_text: string | null | undefined;
      if (file && file_path) {
        setStatusLabel("جاري فهرسة محتوى الملف للبحث العميق...");
        try {
          const res = await extractFileText({
            data: {
              file_path,
              file_name: file.name,
              ...(file.type ? { mime_type: file.type } : {}),
            },
          });
          extracted_text = res.text.trim() || null;
        } catch {
          extracted_text = null;
          toast.warning("تم حفظ الملف، لكن تعذر فهرسة محتواه الآن — يمكنك إعادة الفهرسة من صفحة الموظف");
        }
      }
      setStatusLabel("جاري الحفظ...");
      const payload = {
        employee_id: employeeId,
        certificate_type_id: f.certificate_type_id,
        certificate_number: f.certificate_number || null,
        issuer: f.issuer || null,
        issue_date: f.issue_date || null,
        expiry_date: f.expiry_date,
        ...(file_path && file ? { file_path, file_name: file.name, extracted_text: extracted_text ?? null } : {}),
      };
      const { error } = certificate?.id
        ? await supabase.from("certificates").update(payload).eq("id", certificate.id)
        : await supabase.from("certificates").insert(payload);
      if (error) throw error;
      toast.success(
        extracted_text
          ? "تم حفظ الشهادة وفهرسة محتوى الملف للبحث العميق"
          : certificate
            ? "تم تحديث الشهادة"
            : "تمت إضافة الشهادة",
      );
      setOpen(false);
      setFile(null);
      qc.invalidateQueries();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      setStatusLabel("");
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setF(init); }}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>{certificate ? "تعديل / تجديد الشهادة" : "إضافة شهادة"}</DialogTitle></DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="نوع الشهادة" htmlFor="ct">
            <NativeSelect id="ct" required value={f.certificate_type_id} onChange={(e) => setF({ ...f, certificate_type_id: e.target.value })}>
              {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="رقم الشهادة" htmlFor="cn"><Input id="cn" dir="ltr" value={f.certificate_number} onChange={(e) => setF({ ...f, certificate_number: e.target.value })} className="h-10 text-start" /></Field>
            <Field label="جهة الإصدار" htmlFor="ci"><Input id="ci" value={f.issuer} onChange={(e) => setF({ ...f, issuer: e.target.value })} className="h-10" /></Field>
            <Field label="تاريخ الإصدار" htmlFor="cid"><Input id="cid" type="date" value={f.issue_date} onChange={(e) => setF({ ...f, issue_date: e.target.value })} className="h-10" /></Field>
            <Field label="تاريخ الانتهاء" htmlFor="ced"><Input id="ced" type="date" required value={f.expiry_date} onChange={(e) => setF({ ...f, expiry_date: e.target.value })} className="h-10" /></Field>
          </div>
          <Field
            label="ملف الشهادة (PDF أو Word أو صورة)"
            htmlFor="cf"
            hint={
              certificate?.file_path
                ? `ملف حالي: ${certificate.file_name || "مرفق"} · اختار ملف PDF أو Word جديد لو عايز تستبدله`
                : "يدعم PDF و Word (.docx / .doc) والصور — بيتفهرس تلقائياً للبحث داخل الملف"
            }
          >
            <Input
              id="cf"
              type="file"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="h-10"
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
            <Button type="submit" disabled={busy || types.length === 0}>{busy ? statusLabel || "جاري الحفظ..." : "حفظ"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
