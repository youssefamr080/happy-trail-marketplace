/** Browser helper: reads an image/PDF for AI reading. Large photos are shrunk to ~2000px JPEG first. */
export async function fileToAiPayload(file: File): Promise<{ base64: string; mimeType: string; fileName: string }> {
  if (file.type === "application/pdf") {
    if (file.size > 9 * 1024 * 1024) throw new Error("ملف الـ PDF كبير أوي (الحد 9 ميجا)");
    return { base64: await blobToBase64(file), mimeType: "application/pdf", fileName: file.name };
  }
  if (!file.type.startsWith("image/")) throw new Error("اختار صورة أو ملف PDF");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("ماقدرناش نقرا الصورة"))), "image/jpeg", 0.85),
  );
  return { base64: await blobToBase64(blob), mimeType: "image/jpeg", fileName: file.name.replace(/\.\w+$/, "") + ".jpg" };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("ماقدرناش نقرا الملف"));
    r.readAsDataURL(blob);
  });
}
