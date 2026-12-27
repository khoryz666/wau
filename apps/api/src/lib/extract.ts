/**
 * Text extraction from uploaded files (FR-13, FR-14, FR-15).
 *
 * Intent: turn every supported upload into plain text once, at upload time, so generation and
 * offline mode work from the same text. A file with no usable text is rejected with a reason the
 * student can act on, instead of silently producing an empty course map.
 */
import { unzipSync } from "fflate";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { HttpError } from "./errors.js";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
/** A DOCX is a ZIP: a tiny one can unpack to gigabytes and take the server down. */
const MAX_UNPACKED_BYTES = 200 * 1024 * 1024;
const MIN_CHARS = 200;

export interface Extracted {
  text: string;
  pageCount: number | null;
}

export async function extractFileText(filename: string, bytes: Uint8Array): Promise<Extracted> {
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    throw new HttpError(413, "That file is over 20 MB. Split it into smaller files.", "too_large");
  }
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  let result: Extracted;
  switch (ext) {
    case "pdf": {
      const { totalPages, text } = await readable(async () =>
        extractText(await getDocumentProxy(new Uint8Array(bytes)), { mergePages: true }),
      );
      result = { text: tidy(text), pageCount: totalPages };
      break;
    }
    case "docx": {
      if ((await readable(async () => unpackedSize(bytes))) > MAX_UNPACKED_BYTES)
        throw new HttpError(
          413,
          "That document is too large once opened. Split it into smaller files.",
          "too_large",
        );
      const { value } = await readable(() =>
        mammoth.extractRawText({ buffer: Buffer.from(bytes) }),
      );
      result = { text: tidy(value), pageCount: null };
      break;
    }
    case "txt":
    case "md":
    case "markdown":
      result = { text: tidy(new TextDecoder().decode(bytes)), pageCount: null };
      break;
    default:
      throw new HttpError(415, "Wau reads PDF, DOCX, TXT and Markdown files.", "unsupported_type");
  }
  if (result.text.replace(/\s/g, "").length < MIN_CHARS) {
    throw new HttpError(
      422,
      ext === "pdf"
        ? "This PDF has no readable text. It may be a scan. Export it with text, or upload the slides instead."
        : "This file has too little text to study from.",
      "no_text",
    );
  }
  return result;
}

/** Sum of the sizes the ZIP directory declares, without unpacking anything. */
function unpackedSize(zip: Uint8Array): number {
  let total = 0;
  unzipSync(zip, {
    filter: (file) => {
      total += file.originalSize;
      return false;
    },
  });
  return total;
}

/** A damaged or password-protected file is the student's to fix, not a server fault. */
async function readable<T>(parse: () => Promise<T>): Promise<T> {
  try {
    return await parse();
  } catch {
    throw new HttpError(
      422,
      "Wau could not open this file. It may be damaged or password protected. Export it again and retry.",
      "unreadable",
    );
  }
}

/** Normalise line endings and collapse runs of blank lines, keeping paragraph breaks. */
function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
