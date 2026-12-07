// Turning raw bytes into clean text. Used directly for .txt files, and by the
// Markdown extractor (and later others) for decoding and cleanup.

import { ExtractionError, type ExtractedSection } from "./types";

/**
 * Decodes file bytes to a string.
 * - UTF-8 (the usual case), with or without a byte-order mark (BOM)
 * - UTF-16, when the file starts with a UTF-16 BOM (Windows Notepad "Unicode")
 * - Falls back to Windows-1252 for older files that aren't valid UTF-8
 */
export function decodeText(bytes: Uint8Array): string {
  let text: string;

  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    text = new TextDecoder("utf-16le").decode(bytes);
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    text = new TextDecoder("utf-16be").decode(bytes);
  } else {
    try {
      // fatal: throw on invalid UTF-8 instead of inserting "�" characters.
      // A UTF-8 BOM is removed automatically.
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
  }

  // NUL characters don't appear in real text files; they mean binary data
  // (an image, a ZIP, a PDF renamed to .txt, ...).
  if (text.includes("\u0000")) {
    throw new ExtractionError(
      "not_text",
      "This file doesn't look like a text file. Check that the file type matches its contents.",
    );
  }

  return text;
}

/**
 * Cleans text so every format looks the same to the chunker:
 * - Windows (\r\n) and old Mac (\r) line endings become \n
 * - invisible characters (zero-width spaces, soft hyphens, stray BOMs and
 *   control characters) are removed; non-breaking spaces become spaces
 * - trailing spaces are removed from each line
 * - 3+ line breaks are collapsed to one blank line (paragraph breaks are kept)
 */
export function normalizeText(text: string): string {
  return text
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[​-‍⁠﻿­]/g, "")
    .replace(/ /g, " ")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Plain text files have no structure: the whole file is one section. */
export function extractPlainText(bytes: Uint8Array): ExtractedSection[] {
  const text = normalizeText(decodeText(bytes));
  return text ? [{ headingPath: [], text }] : [];
}
