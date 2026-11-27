import { strFromU8, unzipSync } from "fflate";
import { generateResponse } from "@lovable.dev/ai-gateway";
import { bytesToBase64, fileContent, responseText, TEXT_MODEL } from "@/lib/ai.server";

const XML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
};

function decodeXml(text: string): string {
  return text
    .replace(/&(amp|lt|gt|quot|apos);/g, (m) => XML_ENTITIES[m] ?? m)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(parseInt(dec, 10)));
}

/**
 * Extracts readable plain text from a `.docx` file (ZIP containing Word XML).
 * Works in both Cloudflare Workers and browsers with zero native dependencies.
 */
export function extractDocxText(bytes: Uint8Array): string {
  const files = unzipSync(bytes);
  const xmlKeys = Object.keys(files)
    .filter((k) => /^word\/(document|header\d*|footer\d*)\.xml$/i.test(k))
    .sort((a, b) => (a === "word/document.xml" ? -1 : b === "word/document.xml" ? 1 : a.localeCompare(b)));

  const chunks: string[] = [];
  for (const key of xmlKeys) {
    const entry = files[key];
    if (!entry) continue;
    const xml = strFromU8(entry);
    const plain = decodeXml(
      xml
        .replace(/<w:tab\b[^>]*\/>/g, " ")
        .replace(/<w:br\b[^>]*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<\/w:tr>/g, "\n")
        .replace(/<\/w:tc>/g, " | ")
        .replace(/<[^>]+>/g, ""),
    )
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    if (plain) chunks.push(plain);
  }
  return chunks.join("\n\n").slice(0, 100_000);
}

/** Best-effort text extraction from legacy binary `.doc` files (UTF-16LE & ASCII runs). */
export function extractLegacyDocText(bytes: Uint8Array): string {
  const utf16 = new TextDecoder("utf-16le", { fatal: false }).decode(bytes);
  const runs = utf16.match(/[\u0600-\u06FF0-9A-Za-z][\u0600-\u06FF0-9A-Za-z \t.,:/\-_()]{4,}/g) ?? [];
  const cleaned = runs
    .map((r) => r.replace(/\s+/g, " ").trim())
    .filter((r) => r.length >= 4 && !/^(Microsoft|Normal|Times New Roman|Arial|Calibri|Root Entry)/i.test(r));
  return Array.from(new Set(cleaned)).join("\n").slice(0, 100_000);
}

/**
 * Extracts full searchable text from PDF, Word (.docx/.doc), or image files.
 * - `.docx`: instant local XML extraction (100% Arabic & English accurate)
 * - `.doc`: legacy Unicode text extraction
 * - `.pdf` & images: multimodal AI extraction (handles both digital Arabic PDFs and scanned pages)
 */
export async function extractTextFromCertificateBytes(
  bytes: Uint8Array,
  fileName: string,
  mimeType?: string,
): Promise<string> {
  const lower = fileName.toLowerCase();
  const mime = (mimeType ?? "").toLowerCase();

  if (lower.endsWith(".docx") || mime.includes("wordprocessingml")) {
    return extractDocxText(bytes);
  }
  if (lower.endsWith(".doc") || mime === "application/msword") {
    return extractLegacyDocText(bytes);
  }

  const effectiveMime =
    lower.endsWith(".pdf") || mime === "application/pdf"
      ? "application/pdf"
      : mime.startsWith("image/")
        ? mime
        : lower.endsWith(".png")
          ? "image/png"
          : "image/jpeg";

  const base64 = bytesToBase64(bytes);
  const res = await generateResponse({
    model: TEXT_MODEL,
    instructions:
      "استخرج كل النص الموجود داخل هذا المستند أو الشهادة حرفياً كما هو (عربي أو إنجليزي أو أرقام وتواريخ). لا تلخّص ولا تضف أي شرح أو تنسيق ماركداون — أرجع النص الخام فقط.",
    input: [
      {
        role: "user",
        content: [
          fileContent(base64, effectiveMime, fileName || "certificate.pdf"),
          { type: "input_text", text: "استخرج كامل النص داخل هذا الملف للبحث." },
        ],
      },
    ],
  });
  return responseText(res).slice(0, 100_000);
}