// Document types the knowledge base accepts.
// The upload page and the text extractors both use this list.

export const SUPPORTED_DOCUMENT_TYPES = [
  {
    label: "PDF",
    format: "pdf",
    extensions: [".pdf"],
    mimeType: "application/pdf",
  },
  {
    label: "Word",
    format: "docx",
    extensions: [".docx"],
    mimeType:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
  {
    label: "Text",
    format: "text",
    extensions: [".txt"],
    mimeType: "text/plain",
  },
  {
    label: "Markdown",
    format: "markdown",
    extensions: [".md", ".markdown"],
    mimeType: "text/markdown",
  },
] as const;

export type SupportedDocumentType = (typeof SUPPORTED_DOCUMENT_TYPES)[number];

/**
 * Works out a file's type from its name, falling back to the MIME type the
 * browser reported. The extension comes first because browsers are
 * inconsistent about MIME types (a .md file often arrives as "" or "text/plain").
 */
export function findDocumentType(
  fileName: string,
  mimeType?: string,
): SupportedDocumentType | undefined {
  const name = fileName.toLowerCase();
  const byExtension = SUPPORTED_DOCUMENT_TYPES.find((type) =>
    type.extensions.some((extension) => name.endsWith(extension)),
  );
  if (byExtension) return byExtension;

  const mime = mimeType?.split(";")[0]?.trim().toLowerCase();
  return mime
    ? SUPPORTED_DOCUMENT_TYPES.find((type) => type.mimeType === mime)
    : undefined;
}
