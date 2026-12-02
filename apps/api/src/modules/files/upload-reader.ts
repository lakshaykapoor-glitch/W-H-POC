import { ACCEPTED_FILE_EXTENSIONS, MAX_UPLOAD_BYTES } from '@wh/contracts';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { type Readable } from 'node:stream';
import { AppError } from '../../common/errors/app-error';

const ZIP_MAGIC = Buffer.from([0x50, 0x4b, 0x03, 0x04]); // every .xlsx/.xlsm is a ZIP package

export const MEDIA_TYPES: Record<string, string> = {
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.xlsm': 'application/vnd.ms-excel.sheet.macroEnabled.12',
};

export interface ReadUpload {
  buffer: Buffer;
  sha256: string;
  filename: string;
  mediaType: string;
}

/** Keeps the name readable but harmless: no paths, no control characters, max 255 chars. */
export function sanitizeFilename(raw: string): string {
  const base = path.basename(raw.replace(/\\/g, '/'));
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return (cleaned || 'workbook.xlsx').slice(0, 255);
}

/**
 * Reads an uploaded workbook into memory (≤ 25 MB, DEC-015), hashing as it goes, and checks
 * size, extension and file signature. The original is stored unchanged afterwards.
 */
export async function readUpload(
  stream: Readable & { truncated?: boolean },
  rawFilename: string,
): Promise<ReadUpload> {
  const filename = sanitizeFilename(rawFilename);
  const extension = path.extname(filename).toLowerCase();
  if (!(ACCEPTED_FILE_EXTENSIONS as readonly string[]).includes(extension)) {
    stream.resume();
    throw new AppError(
      'UNSUPPORTED_FILE_TYPE',
      415,
      'Unsupported file type',
      'Upload an Excel workbook (.xlsx or .xlsm). Older .xls files: open in Excel and save as .xlsx.',
    );
  }

  const hash = createHash('sha256');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > MAX_UPLOAD_BYTES) break;
    hash.update(buffer);
    chunks.push(buffer);
  }
  if (size > MAX_UPLOAD_BYTES || stream.truncated) {
    throw new AppError(
      'FILE_TOO_LARGE',
      413,
      'File too large',
      `Workbooks can be up to ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`,
    );
  }
  const buffer = Buffer.concat(chunks);
  if (buffer.length === 0 || !buffer.subarray(0, 4).equals(ZIP_MAGIC)) {
    throw new AppError(
      'UNSUPPORTED_FILE_TYPE',
      415,
      'Not an Excel workbook',
      "The file's content is not a valid .xlsx/.xlsm workbook.",
    );
  }
  return {
    buffer,
    sha256: hash.digest('hex'),
    filename,
    mediaType: MEDIA_TYPES[extension]!,
  };
}
