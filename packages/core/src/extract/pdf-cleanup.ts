// Cleanup for text pulled out of PDFs.
//
// A PDF stores characters placed on a page, not paragraphs, so its raw text
// has quirks that hurt search:
//   - the same header/footer ("ACME Annual Report", "Page 3 of 40") on every page
//   - words split across lines with a hyphen ("informa-" / "tion")
//   - typographic ligatures stored as single characters ("ﬁ" instead of "fi")
// These helpers fix those. They work on plain strings, so they're easy to test.

const LIGATURES: Record<string, string> = {
  "ﬀ": "ff",
  "ﬁ": "fi",
  "ﬂ": "fl",
  "ﬃ": "ffi",
  "ﬄ": "ffl",
  "ﬅ": "st",
  "ﬆ": "st",
};

/** "ﬁnance" → "finance" */
export function replaceLigatures(text: string): string {
  return text.replace(/[ﬀ-ﬆ]/g, (char) => LIGATURES[char] ?? char);
}

/**
 * Joins words split across lines: "informa-\ntion" → "information".
 * Only when the next line starts with a lowercase letter, so real hyphens
 * ("COVID-\n19", "well-\nKnown") are left alone.
 */
export function joinHyphenatedWords(text: string): string {
  return text.replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2");
}

/** Lines that are only a page number: "3", "- 3 -", "Page 3", "Page 3 of 40", "3 / 40". */
const PAGE_NUMBER_LINE =
  /^\s*(?:page\s+)?[-–—]?\s*\d{1,4}\s*(?:(?:of|\/)\s*\d{1,4})?\s*[-–—]?\s*$/i;

/** How many lines at the top and bottom of each page count as header/footer. */
const EDGE_LINES = 2;

/** Compares lines with numbers ignored, so "Page 3 of 40" matches "Page 4 of 40". */
const edgeKey = (line: string) =>
  line.trim().toLowerCase().replace(/\d+/g, "#").replace(/\s+/g, " ");

function edgeIndexes(lines: string[]): number[] {
  const nonEmpty = lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.trim() !== "");
  const top = nonEmpty.slice(0, EDGE_LINES);
  const bottom = nonEmpty.slice(-EDGE_LINES);
  return [...new Set([...top, ...bottom].map(({ index }) => index))];
}

/**
 * Removes running headers/footers and page-number lines.
 *
 * A line near the top or bottom of a page is treated as a header/footer when
 * the same line (numbers ignored) appears near the edge of at least half the
 * pages, and on at least 3 pages. Lines that are only a page number are
 * removed from page edges on any document.
 */
export function removeHeadersAndFooters(pages: string[]): string[] {
  const pageLines = pages.map((page) => page.split("\n"));

  const pagesWithKey = new Map<string, number>();
  for (const lines of pageLines) {
    const keys = new Set(edgeIndexes(lines).map((index) => edgeKey(lines[index]!)));
    for (const key of keys) {
      pagesWithKey.set(key, (pagesWithKey.get(key) ?? 0) + 1);
    }
  }

  const pagesWithText = pages.filter((page) => page.trim() !== "").length;
  const threshold = Math.max(3, Math.ceil(pagesWithText / 2));
  const repeated = new Set(
    [...pagesWithKey].filter(([, count]) => count >= threshold).map(([key]) => key),
  );

  return pageLines.map((lines) => {
    const remove = new Set(
      edgeIndexes(lines).filter((index) => {
        const line = lines[index]!;
        return PAGE_NUMBER_LINE.test(line) || repeated.has(edgeKey(line));
      }),
    );
    return lines.filter((_, index) => !remove.has(index)).join("\n");
  });
}
