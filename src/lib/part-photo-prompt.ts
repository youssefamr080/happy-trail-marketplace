/** Builds the on-brand studio product-photo prompt for a spare part. Pure so it can be tested. */
export type PhotoPromptPart = {
  name: string;
  description?: string | null;
  category?: string | null;
  source_type?: string | null;
};

export function buildPartPhotoPrompt(part: PhotoPromptPart): string {
  const details = [
    `Item: ${part.name.trim()}`,
    part.description?.trim() ? `Details: ${part.description.trim()}` : null,
    part.category?.trim() ? `Category: ${part.category.trim()}` : null,
  ]
    .filter(Boolean)
    .join(". ");

  return [
    "Clean, realistic catalog product photo of a single industrial spare part for a warehouse inventory app.",
    details + ".",
    "The part is centered, fully visible, slightly angled three-quarter view, sharp focus, true-to-life metal, rubber and plastic materials.",
    "Soft diffused studio lighting with a gentle contact shadow on a seamless warm off-white background (#F6F3EC).",
    "Brand look: calm, precise and professional, with a subtle deep teal (#1F5F6B) rim light accent. Minimal, uncluttered composition.",
    "No text, no letters, no numbers, no labels, no logos, no watermarks, no hands, no people, no packaging.",
  ].join(" ");
}

/** Decodes a base64 image payload into bytes (Worker-safe, no Buffer). */
export function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
