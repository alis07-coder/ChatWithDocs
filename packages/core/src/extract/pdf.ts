// PDF: one section per page, with its page number.
//
// We read the PDF's text layer (the characters stored in the file). If the PDF
// has bookmarks (an outline), each page also gets the heading path of the
// bookmark it falls under, e.g. ["2. Policies", "2.3 Sick leave"].
//
// Scanned PDFs are just pictures of pages and have no text layer, so there's
// nothing to read; we report that clearly instead of saving an empty document.

import { extractOutline, extractText, getDocumentProxy } from "unpdf";
import {
  joinHyphenatedWords,
  removeHeadersAndFooters,
  replaceLigatures,
} from "./pdf-cleanup";
import { normalizeText } from "./text";
import { ExtractionError, type ExtractedSection } from "./types";

/** Below this many characters per page on average, we assume a scanned PDF. */
const MIN_CHARS_PER_PAGE = 20;

type OutlineNode = Awaited<ReturnType<typeof extractOutline>>[number];
type Bookmark = { path: string[]; page: number };

/** Flattens the bookmark tree into [{ path, page }] in reading order. */
function flattenOutline(nodes: OutlineNode[], parentPath: string[] = []): Bookmark[] {
  return nodes.flatMap((node) => {
    const title = normalizeText(node.title).replace(/\s+/g, " ");
    const path = title ? [...parentPath, title] : parentPath;
    const own =
      title && node.targetPageNumber ? [{ path, page: node.targetPageNumber }] : [];
    return [...own, ...flattenOutline(node.items ?? [], path)];
  });
}

/** The heading path for a page: the last bookmark that starts on or before it. */
function headingPathForPage(bookmarks: Bookmark[], page: number): string[] {
  let path: string[] = [];
  for (const bookmark of bookmarks) {
    if (bookmark.page <= page) path = bookmark.path;
  }
  return path;
}

function isPasswordError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name: unknown }).name === "PasswordException"
  );
}

export async function extractPdf(bytes: Uint8Array): Promise<ExtractedSection[]> {
  let pages: string[];
  let bookmarks: Bookmark[] = [];

  try {
    // PDF.js takes ownership of the bytes it's given, so pass a copy.
    const pdf = await getDocumentProxy(bytes.slice());
    try {
      ({ text: pages } = await extractText(pdf));
      try {
        bookmarks = flattenOutline(await extractOutline(pdf)).sort(
          (a, b) => a.page - b.page,
        );
      } catch {
        bookmarks = []; // A broken outline shouldn't stop the text being used.
      }
    } finally {
      await pdf.loadingTask.destroy(); // Frees PDF.js memory for this file.
    }
  } catch (error) {
    if (isPasswordError(error)) {
      throw new ExtractionError(
        "unreadable",
        "This PDF is password-protected. Remove the password and upload it again.",
      );
    }
    throw new ExtractionError(
      "unreadable",
      "This PDF couldn't be read. It may be damaged or not really a PDF.",
    );
  }

  const cleanedPages = removeHeadersAndFooters(
    pages.map((page) => normalizeText(replaceLigatures(page))),
  ).map((page) => normalizeText(joinHyphenatedWords(page)));

  const totalChars = cleanedPages.reduce((sum, page) => sum + page.length, 0);
  if (totalChars < MIN_CHARS_PER_PAGE * Math.max(1, pages.length)) {
    throw new ExtractionError(
      "no_text_layer",
      "This PDF has little or no selectable text. It's probably a scanned document; " +
        "run it through OCR (e.g. \"Save as searchable PDF\") and upload it again.",
    );
  }

  return cleanedPages.flatMap((text, index) => {
    const page = index + 1;
    return text ? [{ headingPath: headingPathForPage(bookmarks, page), text, page }] : [];
  });
}
