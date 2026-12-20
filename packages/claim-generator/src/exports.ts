import { strToU8, zipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
export type ClaimDocument = {
  letter: string;
  journey: unknown;
  assessment: unknown;
  expenses?: unknown;
  deadlines?: unknown;
  claim?: unknown;
};
function plain(d: ClaimDocument) {
  return [
    "Passenger claim dossier",
    d.letter,
    "Journey",
    JSON.stringify(d.journey, null, 2),
    "Assessment",
    JSON.stringify(d.assessment, null, 2),
    "Claim record",
    JSON.stringify(d.claim ?? {}, null, 2),
    "Expenses",
    JSON.stringify(d.expenses ?? [], null, 2),
    "Deadlines",
    JSON.stringify(d.deadlines ?? [], null, 2),
  ].join("\n\n");
}
export async function exportClaim(
  d: ClaimDocument,
  format: "txt" | "json" | "html" | "pdf" | "zip",
  files: { name: string; bytes: Uint8Array }[] = [],
): Promise<Blob> {
  const text = plain(d);
  if (format === "txt") return new Blob([text], { type: "text/plain" });
  if (format === "json")
    return new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
  if (format === "html") {
    const escaped = text
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return new Blob(
      [
        '<!doctype html><html lang="en"><meta charset="utf-8"><title>Claim dossier</title><style>pre{white-space:pre-wrap;font:14px/1.5 sans-serif}</style><body><pre>' +
          escaped +
          "</pre></body></html>",
      ],
      { type: "text/html" },
    );
  }
  if (format === "zip") {
    const entries: Record<string, Uint8Array> = {
      "claim.txt": strToU8(text),
      "claim.json": strToU8(JSON.stringify(d, null, 2)),
    };
    files.forEach((f, i) => {
      entries["evidence/" + i + "-" + f.name.replace(/[^a-zA-Z0-9._-]/g, "_")] =
        f.bytes;
    });
    const bytes = zipSync(entries);
    return new Blob([new Uint8Array(bytes).buffer], {
      type: "application/zip",
    });
  }
  const [{ default: fontkit }, { notoSansBase64 }] = await Promise.all([
    import("@pdf-lib/fontkit"),
    import("./font-data"),
  ]);
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(
    Uint8Array.from(atob(notoSansBase64), (c) => c.charCodeAt(0)),
    { subset: true },
  );
  const supported = new Set(font.getCharacterSet());
  let page = pdf.addPage(),
    y = 790;
  for (const original of text.split("\n")) {
    const line = Array.from(original, (c) =>
      supported.has(c.codePointAt(0)!) ? c : "?",
    ).join("");
    const chunks: string[] = [];
    let chunk = "";
    for (const char of line) {
      if (font.widthOfTextAtSize(chunk + char, 10) > 515 && chunk) {
        chunks.push(chunk);
        chunk = "";
      }
      chunk += char;
    }
    chunks.push(chunk);
    for (const part of chunks) {
      if (y < 45) {
        page = pdf.addPage();
        y = 790;
      }
      if (part) page.drawText(part, { x: 40, y, size: 10, font });
      y -= 14;
    }
  }
  return new Blob([new Uint8Array(await pdf.save()).buffer], {
    type: "application/pdf",
  });
}
