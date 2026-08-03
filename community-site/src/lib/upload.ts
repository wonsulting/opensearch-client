import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads");

export type SavedFile = { url: string; name: string };

/**
 * Persist an uploaded file to /public/uploads and return its public path plus
 * the original filename. Throws a user-friendly Error on validation failure.
 */
export async function saveUpload(
  file: File,
  opts: { allowed: Record<string, string>; maxBytes: number; label: string },
): Promise<SavedFile> {
  const ext = opts.allowed[file.type];
  if (!ext) {
    const kinds = Array.from(new Set(Object.values(opts.allowed))).join(", ").toUpperCase();
    throw new Error(`Please upload a valid ${opts.label} (${kinds}).`);
  }
  if (file.size === 0) throw new Error(`Please choose a ${opts.label}.`);
  if (file.size > opts.maxBytes) {
    throw new Error(`${opts.label} must be smaller than ${Math.round(opts.maxBytes / 1024 / 1024)}MB.`);
  }

  await mkdir(UPLOAD_DIR, { recursive: true });
  const stored = `${randomUUID()}.${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(UPLOAD_DIR, stored), bytes);
  return { url: `/uploads/${stored}`, name: file.name || `${opts.label}.${ext}` };
}

export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const RESUME_TYPES = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
};
