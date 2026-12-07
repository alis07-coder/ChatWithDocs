// extractText(): the single entry point for getting text out of a file.
//
//   const doc = await extractText({ data, fileName: "handbook.md" });
//   doc.sections → [{ headingPath: ["Handbook", "Leave"], text: "..." }, ...]
//
// It picks an extractor from the file type, then checks the result isn't empty.
// Word support is added in the next task.

import { findDocumentType, SUPPORTED_DOCUMENT_TYPES } from "../documents";
import { extractMarkdown } from "./markdown";
import { extractPdf } from "./pdf";
import { extractPlainText } from "./text";
import {
  ExtractionError,
  type ExtractedDocument,
  type ExtractedSection,
  type ExtractInput,
} from "./types";

export * from "./types";
export { decodeText, normalizeText } from "./text";

const supportedList = SUPPORTED_DOCUMENT_TYPES.map((type) => type.label).join(", ");

export async function extractText(input: ExtractInput): Promise<ExtractedDocument> {
  const type = findDocumentType(input.fileName, input.mimeType);
  if (!type) {
    const extension = /\.[^./\\]+$/.exec(input.fileName)?.[0] ?? "This";
    throw new ExtractionError(
      "unsupported_type",
      `${extension} files aren't supported. Upload ${supportedList} files.`,
    );
  }

  const bytes =
    input.data instanceof Uint8Array ? input.data : new Uint8Array(input.data);
  if (bytes.length === 0) {
    throw new ExtractionError("empty", "This file is empty.");
  }

  let sections: ExtractedSection[];
  switch (type.format) {
    case "text":
      sections = extractPlainText(bytes);
      break;
    case "markdown":
      sections = extractMarkdown(bytes);
      break;
    case "pdf":
      sections = await extractPdf(bytes);
      break;
    case "docx":
      throw new ExtractionError(
        "unsupported_type",
        `${type.label} files aren't supported yet.`,
      );
  }

  const characterCount = sections.reduce(
    (total, section) => total + section.text.length,
    0,
  );
  if (characterCount === 0) {
    throw new ExtractionError("empty", "This file contains no text.");
  }

  return { format: type.format, sections, characterCount };
}
