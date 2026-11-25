import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { base64ToBytes, buildPartPhotoPrompt } from "@/lib/part-photo-prompt";

/** Generates an AI product photo for one part and saves it as the part's image (managers only). */
export const generatePartPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ partId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: allowed, error: roleErr } = await supabase.rpc("can_manage_stock", { _user_id: userId });
    if (roleErr || !allowed) throw new Error("الصلاحية دي للمدير وأمين المخزن بس");

    const { data: part, error: partErr } = await supabase
      .from("parts")
      .select("id, name, description, category, source_type, image_path")
      .eq("id", data.partId)
      .maybeSingle();
    if (partErr) throw new Error(partErr.message);
    if (!part) throw new Error("القطعة دي مش موجودة");

    const {
      generateImage,
      GatewayError,
      PaymentRequiredError,
      RateLimitError,
      PermissionDeniedError,
    } = await import("@lovable.dev/ai-gateway");

    let b64: string | undefined;
    try {
      const res = await generateImage({
        model: "openai/gpt-image-2.5-sunburst",
        prompt: buildPartPhotoPrompt(part),
        size: "1024x1024",
        quality: "medium",
        output_format: "jpeg",
        output_compression: 85,
        background: "opaque",
        n: 1,
      });
      b64 = res.data?.[0]?.b64_json;
    } catch (err) {
      console.error("generatePartPhoto failed", err);
      if (err instanceof PaymentRequiredError) throw new Error("رصيد الذكاء الاصطناعي خلص — اشحن الرصيد وجرّب تاني");
      if (err instanceof RateLimitError) throw new Error("طلبات كتير في نفس الوقت — استنى شوية وجرّب تاني");
      if (err instanceof PermissionDeniedError) throw new Error("مش مسموح بتوليد الصور دلوقتي");
      if (err instanceof GatewayError) throw new Error("ماقدرناش نولّد الصورة، جرّب تاني بعد شوية");
      throw err;
    }
    if (!b64) throw new Error("ماقدرناش نولّد الصورة، جرّب تاني");

    const path = `parts/ai-${crypto.randomUUID()}.jpg`;
    const { error: upErr } = await supabase.storage
      .from("attachments")
      .upload(path, base64ToBytes(b64), { contentType: "image/jpeg", upsert: false });
    if (upErr) throw new Error(upErr.message);

    const { error: updErr } = await supabase.from("parts").update({ image_path: path }).eq("id", part.id);
    if (updErr) {
      await supabase.storage.from("attachments").remove([path]);
      throw new Error(updErr.message);
    }
    // Replace the old AI photo file; keep user-uploaded photos' files untouched.
    if (part.image_path?.startsWith("parts/ai-")) {
      await supabase.storage.from("attachments").remove([part.image_path]);
    }
    return { path };
  });
