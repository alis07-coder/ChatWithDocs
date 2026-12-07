// Markdown: split the text into sections by its headings.
//
//   # Handbook            → section path ["Handbook"]
//   ## Leave              → section path ["Handbook", "Leave"]
//   ### Sick leave        → section path ["Handbook", "Leave", "Sick leave"]
//   ## Pay                → section path ["Handbook", "Pay"]  (a same-or-higher
//                            level heading closes the deeper ones)
//
// Both heading styles are supported:
//   ATX:     "## Title"
//   Setext:  "Title" underlined with "===" (level 1) or "---" (level 2)
// Lines inside ``` or ~~~ code blocks are never treated as headings.

import { decodeText, normalizeText } from "./text";
import type { ExtractedSection } from "./types";

const ATX_HEADING = /^ {0,3}(#{1,6})[ \t]+(.+?)(?:[ \t]+#+)?[ \t]*$/;
const ATX_EMPTY_HEADING = /^ {0,3}#{1,6}[ \t]*$/;
const SETEXT_UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/;
const CODE_FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** Removes YAML front matter ("---" ... "---" at the very top of the file). */
function stripFrontMatter(text: string): string {
  return text.replace(/^---\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/, "");
}

/** Removes inline Markdown from heading text: "**Sick** `leave`" → "Sick leave". */
function cleanHeading(raw: string): string {
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1") // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // links
    .replace(/[*_`~]/g, "")
    .trim();
}

export function extractMarkdown(bytes: Uint8Array): ExtractedSection[] {
  const text = stripFrontMatter(normalizeText(decodeText(bytes)));
  const lines = text.split("\n");

  const sections: ExtractedSection[] = [];
  // headingStack[i] is the heading at level i + 1 (or undefined if skipped).
  const headingStack: (string | undefined)[] = [];
  let body: string[] = [];
  let openFence: string | null = null;

  const currentPath = () =>
    headingStack.filter((heading): heading is string => !!heading);

  // Saves the text collected since the last heading as a section.
  const flush = () => {
    const sectionText = normalizeText(body.join("\n"));
    if (sectionText) {
      sections.push({ headingPath: currentPath(), text: sectionText });
    }
    body = [];
  };

  const startHeading = (level: number, title: string) => {
    flush();
    headingStack.length = level - 1; // close headings at this level and deeper
    headingStack[level - 1] = title;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;

    // Code blocks: copy as-is until the matching closing fence.
    const fence = CODE_FENCE.exec(line);
    if (openFence) {
      body.push(line);
      if (fence && fence[1]![0] === openFence[0] && fence[1]!.length >= openFence.length) {
        openFence = null;
      }
      continue;
    }
    if (fence) {
      openFence = fence[1]!;
      body.push(line);
      continue;
    }

    const atx = ATX_HEADING.exec(line);
    if (atx) {
      const title = cleanHeading(atx[2]!);
      if (title) {
        startHeading(atx[1]!.length, title);
        continue;
      }
    }
    if (ATX_EMPTY_HEADING.test(line)) continue;

    // Setext: a single line followed by === or --- is a heading. If the line
    // continues a paragraph already in progress, or "---" follows a blank
    // line, the "---" is treated as a horizontal rule instead. (Standard
    // Markdown would turn a whole multi-line paragraph into a heading; keeping
    // it as text is safer for search.)
    const next = lines[i + 1];
    const previous = body[body.length - 1];
    if (
      line.trim() &&
      next !== undefined &&
      SETEXT_UNDERLINE.test(next) &&
      (previous === undefined || previous.trim() === "")
    ) {
      const title = cleanHeading(line);
      if (title) {
        startHeading(next.trim().startsWith("=") ? 1 : 2, title);
        i++; // skip the underline
        continue;
      }
    }

    body.push(line);
  }

  flush();
  return sections;
}
