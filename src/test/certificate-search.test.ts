import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { certFileKind, matchCertificateDeep, normalizeSearchText } from "@/lib/certificate-search";
import { extractDocxText } from "@/lib/certificate-extract.server";

describe("certificate deep search", () => {
  const sample = {
    employee_name: "أحمد محمود",
    employee_job_title: "مهندس صيانة",
    type_name: "السلامة والصحة المهنية",
    certificate_number: "OSHA-2026-88",
    issuer: "المعهد القومي للسلامة",
    file_name: "osha-ahmed.docx",
    file_path: "certificates/abc.docx",
    extracted_text: "يشهد المعهد بأن المتدرب اجتاز دورة مكافحة الحريق وإسعافات أولية بتقدير امتياز عام 2026.",
  };

  it("normalizes Arabic alef, taa marbuta, yaa, and diacritics", () => {
    expect(normalizeSearchText("إِسْعافات أوَّلِيَّة")).toBe("اسعافات اوليه");
    expect(normalizeSearchText("أحمد")).toBe("احمد");
  });

  it("matches metadata outside the file", () => {
    const res = matchCertificateDeep(sample, "OSHA-2026");
    expect(res.matched).toBe(true);
    expect(res.matchedOutside).toBe(true);
    expect(res.matchedInside).toBe(false);
    expect(res.snippet).toBeNull();
  });

  it("matches text inside the PDF/Word file and returns a highlighted snippet", () => {
    const res = matchCertificateDeep(sample, "مكافحة الحريق");
    expect(res.matched).toBe(true);
    expect(res.matchedInside).toBe(true);
    expect(res.snippet?.match).toContain("مكافحة");
  });

  it("combines words from both outside metadata and inside file content", () => {
    const res = matchCertificateDeep(sample, "احمد امتياز");
    expect(res.matched).toBe(true);
    expect(res.matchedOutside).toBe(true);
    expect(res.matchedInside).toBe(true);
  });

  it("detects PDF and Word file kinds", () => {
    expect(certFileKind("certificates/x.pdf", "cert.pdf")).toBe("pdf");
    expect(certFileKind("certificates/x.docx", "cert.docx")).toBe("word");
    expect(certFileKind("certificates/x.doc", "cert.doc")).toBe("word");
  });
});

describe("extractDocxText", () => {
  it("extracts Arabic and English paragraphs from a real .docx archive", () => {
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      "<w:document><w:body>" +
      "<w:p><w:r><w:t>شهادة تدريب معتمدة</w:t></w:r></w:p>" +
      "<w:p><w:r><w:t>Course: Industrial Safety &amp; Rescue</w:t></w:r></w:p>" +
      "</w:body></w:document>";
    const docxBytes = zipSync({ "word/document.xml": strToU8(xml) });
    const text = extractDocxText(docxBytes);
    expect(text).toContain("شهادة تدريب معتمدة");
    expect(text).toContain("Course: Industrial Safety & Rescue");
  });
});