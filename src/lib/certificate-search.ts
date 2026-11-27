/**
 * Deep search helpers for employee certificates: searches both outside metadata
 * (employee name, job, department, cert type, number, issuer, file name) and
 * inside the extracted text of uploaded PDF / Word / image files.
 */

/** Normalizes Arabic & Latin text for forgiving search matching. */
export function normalizeSearchText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export type SearchSnippet = { before: string; match: string; after: string };

export type CertSearchMatch = {
  matched: boolean;
  matchedOutside: boolean;
  matchedInside: boolean;
  snippet: SearchSnippet | null;
};

export type SearchableCert = {
  employee_name?: string | null;
  employee_job_title?: string | null;
  type_name?: string | null;
  certificate_number?: string | null;
  issuer?: string | null;
  issue_date?: string | null;
  expiry_date?: string | null;
  file_name?: string | null;
  file_path?: string | null;
  extracted_text?: string | null;
};

/** Finds a readable snippet around the first matching token inside `rawText`. */
export function buildSnippet(rawText: string, tokens: string[], radius = 55): SearchSnippet | null {
  if (!rawText || tokens.length === 0) return null;
  // Build index map from normalized chars back to rawText indices so highlights stay accurate.
  const normChars: string[] = [];
  const indexMap: number[] = [];
  let prevSpace = false;
  for (let i = 0; i < rawText.length; i++) {
    const ch = rawText[i]!;
    if (/[\u064B-\u065F\u0670\u0640]/.test(ch)) continue;
    let mapped = ch.normalize("NFKC").toLowerCase();
    if (/[أإآٱ]/.test(mapped)) mapped = "ا";
    else if (mapped === "ة") mapped = "ه";
    else if (mapped === "ى") mapped = "ي";
    else if (/\s/.test(mapped)) {
      if (prevSpace) continue;
      mapped = " ";
    }
    prevSpace = mapped === " ";
    for (const c of mapped) {
      normChars.push(c);
      indexMap.push(i);
    }
  }
  const normalized = normChars.join("");

  let bestPos = -1;
  let bestLen = 0;
  for (const token of tokens) {
    const idx = normalized.indexOf(token);
    if (idx !== -1 && (bestPos === -1 || idx < bestPos)) {
      bestPos = idx;
      bestLen = token.length;
    }
  }
  if (bestPos === -1) return null;

  const rawStart = indexMap[bestPos] ?? 0;
  const rawEnd = (indexMap[bestPos + bestLen - 1] ?? rawStart) + 1;
  const sliceStart = Math.max(0, rawStart - radius);
  const sliceEnd = Math.min(rawText.length, rawEnd + radius);
  const before = (sliceStart > 0 ? "…" : "") + rawText.slice(sliceStart, rawStart).replace(/\s+/g, " ");
  const match = rawText.slice(rawStart, rawEnd).replace(/\s+/g, " ");
  const after = rawText.slice(rawEnd, sliceEnd).replace(/\s+/g, " ") + (sliceEnd < rawText.length ? "…" : "");
  return { before, match, after };
}

export function matchCertificateDeep(
  cert: SearchableCert,
  query: string,
  extraOutside = "",
): CertSearchMatch {
  const normQuery = normalizeSearchText(query);
  if (!normQuery) {
    return { matched: true, matchedOutside: false, matchedInside: false, snippet: null };
  }
  const tokens = normQuery.split(" ").filter(Boolean);
  const outsideRaw = [
    cert.employee_name,
    cert.employee_job_title,
    cert.type_name,
    cert.certificate_number,
    cert.issuer,
    cert.issue_date,
    cert.expiry_date,
    cert.file_name,
    extraOutside,
  ]
    .filter(Boolean)
    .join(" ");
  const outsideNorm = normalizeSearchText(outsideRaw);
  const insideRaw = cert.extracted_text ?? "";
  const insideNorm = normalizeSearchText(insideRaw);
  const combinedNorm = `${outsideNorm} ${insideNorm}`;

  const allTokensMatch = tokens.every((t) => combinedNorm.includes(t));
  if (!allTokensMatch) {
    return { matched: false, matchedOutside: false, matchedInside: false, snippet: null };
  }

  const matchedOutside = tokens.some((t) => outsideNorm.includes(t));
  const matchedInside = Boolean(insideNorm) && tokens.some((t) => insideNorm.includes(t));
  const snippet = matchedInside ? buildSnippet(insideRaw, tokens) : null;
  return { matched: true, matchedOutside, matchedInside, snippet };
}

export type CertFileKind = "pdf" | "word" | "image" | "file";

export function certFileKind(filePath?: string | null, fileName?: string | null): CertFileKind {
  const name = (fileName || filePath || "").toLowerCase();
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".docx") || name.endsWith(".doc")) return "word";
  if (/\.(png|jpe?g|webp|gif|bmp)$/.test(name)) return "image";
  return "file";
}