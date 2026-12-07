// What text extraction produces.
//
// Extraction turns a file into SECTIONS instead of one long string, so the
// chunker can split along the document's own structure and each chunk can
// remember where it came from (e.g. "Handbook › Leave › Sick leave", page 12).

/** A run of text under one heading (or one page, for PDFs). */
export type ExtractedSection = {
  /**
   * Headings above this text, outermost first,
   * e.g. ["Employee Handbook", "Leave", "Sick leave"]. Empty when the text
   * isn't under any heading (plain text files, or text before the first heading).
   */
  headingPath: string[];
  /** The section's text, cleaned up. Paragraphs are separated by a blank line. */
  text: string;
  /** 1-based page number, for formats that have pages (PDF). */
  page?: number;
};

export type DocumentFormat = "text" | "markdown" | "pdf" | "docx";

export type ExtractedDocument = {
  format: DocumentFormat;
  sections: ExtractedSection[];
  /** Total characters of text across all sections. */
  characterCount: number;
};

/** A file to extract text from. */
export type ExtractInput = {
  /** The file's raw bytes. */
  data: Uint8Array | ArrayBuffer;
  /** Original file name; its extension decides how the file is read. */
  fileName: string;
  /** MIME type reported by the browser, if any. Used only as a fallback. */
  mimeType?: string;
};

export type ExtractionErrorCode =
  | "unsupported_type"
  | "empty"
  | "not_text"
  | "unreadable"
  | "no_text_layer";

/** Thrown when a file can't be turned into text. The message is user-friendly. */
export class ExtractionError extends Error {
  constructor(
    public readonly code: ExtractionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ExtractionError";
  }
}
