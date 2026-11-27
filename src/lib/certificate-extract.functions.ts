import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const extractInput = z.object({
  file_path: z.string().min(1).max(500),
  file_name: z.string().min(1).max(300),
  mime_type: z.string().max(200).optional(),
});

/**
 * Downloads an uploaded certificate file from private storage and extracts its
 * full text content so deep search can match words inside PDF and Word files.
 */
export const extractCertificateFileText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => extractInput.parse(input))
  .handler(async ({ data, context }): Promise<{ text: string }> => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("فهرسة ملفات الشهادات للمدير فقط");

    const { data: blob, error } = await supabase.storage.from("attachments").download(data.file_path);
    if (error || !blob) throw new Error("تعذر قراءة الملف المرفوع للفهرسة");

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const { extractTextFromCertificateBytes } = await import("@/lib/certificate-extract.server");
    const text = await extractTextFromCertificateBytes(bytes, data.file_name, data.mime_type);
    return { text };
  });

const reindexInput = z.object({ certificate_id: z.string().uuid() });

/** Re-indexes an already uploaded certificate file and saves its extracted text. */
export const reindexCertificateText = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => reindexInput.parse(input))
  .handler(async ({ data, context }): Promise<{ indexed: boolean; length: number }> => {
    const { supabase, userId } = context;
    const { data: isAdmin } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
    if (!isAdmin) throw new Error("فهرسة ملفات الشهادات للمدير فقط");

    const { data: cert, error: certErr } = await supabase
      .from("certificates")
      .select("id, file_path, file_name")
      .eq("id", data.certificate_id)
      .maybeSingle();
    if (certErr || !cert?.file_path) throw new Error("لا يوجد ملف مرفق لهذه الشهادة");

    const { data: blob, error: dlErr } = await supabase.storage.from("attachments").download(cert.file_path);
    if (dlErr || !blob) throw new Error("تعذر تنزيل ملف الشهادة");

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const fileName = cert.file_name || cert.file_path.split("/").pop() || "certificate.pdf";
    const { extractTextFromCertificateBytes } = await import("@/lib/certificate-extract.server");
    const text = await extractTextFromCertificateBytes(bytes, fileName, blob.type || undefined);

    const { error: upErr } = await supabase
      .from("certificates")
      .update({ extracted_text: text || null, file_name: fileName })
      .eq("id", cert.id);
    if (upErr) throw new Error(upErr.message);

    return { indexed: Boolean(text), length: text.length };
  });