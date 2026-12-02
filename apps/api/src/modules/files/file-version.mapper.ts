import { type FileVersion } from '@wh/contracts';
import { type FileVersion as FileVersionRow } from '@wh/db';

export interface IssueCounts {
  blocking: number;
  warning: number;
  info: number;
  open: number;
}

export const EMPTY_COUNTS: IssueCounts = { blocking: 0, warning: 0, info: 0, open: 0 };

export function toFileVersionDto(
  row: FileVersionRow,
  uploadedBy: { id: string; displayName: string },
  issueCounts: IssueCounts = EMPTY_COUNTS,
): FileVersion {
  return {
    id: row.id,
    sourceFileId: row.sourceFileId,
    versionNo: row.versionNo,
    originalFilename: row.originalFilename,
    sizeBytes: Number(row.sizeBytes),
    sha256: row.sha256,
    status: row.status as FileVersion['status'],
    statusReason: row.statusReason,
    flags: row.flags as Record<string, unknown>,
    workbookSummary: (row.workbookSummary as Record<string, unknown> | null) ?? null,
    engineVersion: row.engineVersion,
    issueCounts,
    uploadedBy,
    createdAt: row.createdAt.toISOString(),
    extractedAt: row.extractedAt?.toISOString() ?? null,
  };
}
