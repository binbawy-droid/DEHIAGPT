const fs = require("node:fs");
const path = require("node:path");
const { PDFParse } = require("pdf-parse");

const MAX_PDF_BYTES = 25 * 1024 * 1024;

async function extractPdfText(filePath) {
  if (typeof filePath !== "string" || !filePath.trim()) {
    throw new TypeError("A PDF file path is required.");
  }

  const resolvedPath = path.resolve(filePath);
  if (path.extname(resolvedPath).toLowerCase() !== ".pdf") {
    throw new Error("The selected file is not a PDF.");
  }

  const stats = fs.statSync(resolvedPath);
  if (!stats.isFile()) throw new Error("The selected path is not a file.");
  if (stats.size > MAX_PDF_BYTES) {
    throw new Error("PDF exceeds the 25 MB extraction limit.");
  }

  const buffer = fs.readFileSync(resolvedPath);
  if (buffer.length < 5 || buffer.subarray(0, 5).toString() !== "%PDF-") {
    throw new Error("The file does not have a valid PDF header.");
  }

  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText();
    return result.text || "";
  } finally {
    await parser.destroy();
  }
}

module.exports = { extractPdfText };
