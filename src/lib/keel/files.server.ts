import { AppError } from "./errors";

const MAX_BYTES = 1_500_000;

export async function extractUpload(filename: string, mime: string, base64: string): Promise<string> {
  const buf = Buffer.from(base64, "base64");
  if (!buf.length) throw new AppError("That file was empty");
  if (buf.length > MAX_BYTES) throw new AppError("Files must be 1.5 MB or smaller");
  const lower = filename.toLowerCase();
  try {
    if (lower.endsWith(".pdf") || mime.includes("pdf")) {
      const { extractText } = await import("unpdf");
      const extracted = await extractText(new Uint8Array(buf), { mergePages: true });
      const text = Array.isArray(extracted.text) ? extracted.text.join("\n") : extracted.text;
      if (!text.trim()) throw new AppError("No text layer was found in that PDF");
      return text;
    }
    if (lower.endsWith(".docx") || mime.includes("wordprocessingml")) {
      const mammoth = await import("mammoth");
      const result = await mammoth.extractRawText({ buffer: buf });
      if (!result.value.trim()) throw new AppError("No text was found in that document");
      return result.value;
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error("[keel] file extract failed", error);
    throw new AppError("Could not read that file");
  }
  if (
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    lower.endsWith(".csv") ||
    mime.startsWith("text/") ||
    mime.includes("json")
  ) {
    return buf.toString("utf8");
  }
  throw new AppError("Upload PDF, DOCX, TXT, MD, CSV, or JSON");
}
