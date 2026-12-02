import { z } from 'zod';
import { jobSchema } from './jobs';
import { valueSchema } from './values';

export const FILE_STATUSES = ['uploaded', 'scanned', 'extracted', 'rejected', 'failed'] as const;
export const fileStatusSchema = z.enum(FILE_STATUSES);

export const ACCEPTED_FILE_EXTENSIONS = ['.xlsx', '.xlsm'] as const;
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

export const issueCountsSchema = z.object({
  blocking: z.number().int(),
  warning: z.number().int(),
  info: z.number().int(),
  /** Warnings and blocking findings not yet decided. */
  open: z.number().int(),
});

export const fileVersionSchema = z.object({
  id: z.string(),
  sourceFileId: z.string(),
  versionNo: z.number().int(),
  originalFilename: z.string(),
  sizeBytes: z.number().int(),
  sha256: z.string(),
  status: fileStatusSchema,
  statusReason: z.string().nullable(),
  flags: z.record(z.string(), z.unknown()),
  workbookSummary: z.record(z.string(), z.unknown()).nullable(),
  engineVersion: z.string().nullable(),
  issueCounts: issueCountsSchema,
  uploadedBy: z.object({ id: z.string(), displayName: z.string() }),
  createdAt: z.string(),
  extractedAt: z.string().nullable(),
});
export type FileVersion = z.infer<typeof fileVersionSchema>;

export const sourceFileSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  versions: z.array(fileVersionSchema),
});
export type SourceFile = z.infer<typeof sourceFileSchema>;

/** `POST /projects/{id}/files` response (202). */
export const uploadResponseSchema = z.object({ fileVersion: fileVersionSchema, job: jobSchema });
export type UploadResponse = z.infer<typeof uploadResponseSchema>;

export const worksheetSchema = z.object({
  id: z.string(),
  index: z.number().int(),
  name: z.string(),
  visibility: z.enum(['visible', 'hidden', 'very_hidden']),
  usedRange: z.string().nullable(),
  stats: z.record(z.string(), z.unknown()),
});
export type Worksheet = z.infer<typeof worksheetSchema>;

/** One cell from the raw cell layer (EXCEL_ANALYSIS §6.4). Numbers are decimal strings. */
export const rawCellSchema = z.object({
  ref: z.string(),
  row: z.number().int(),
  col: z.number().int(),
  type: z.enum(['number', 'text', 'bool', 'date', 'error', 'formula']),
  value: z.string().nullable(),
  formula: z.string().optional(),
  cachedType: z.string().nullable().optional(),
  cachedValue: z.string().nullable().optional(),
  numberFormat: z.string().optional(),
  comment: z.string().optional(),
  hidden: z.boolean().optional(),
});
export type RawCell = z.infer<typeof rawCellSchema>;

export const A1_RANGE = /^[A-Z]{1,3}[1-9]\d*:[A-Z]{1,3}[1-9]\d*$/;
export const cellsQuerySchema = z.object({
  range: z.string().regex(A1_RANGE, 'Use an A1 range like A1:I20'),
});

export const cellsResponseSchema = z.object({
  sheet: z.string(),
  range: z.string(),
  merges: z.array(z.string()),
  hiddenRows: z.array(z.number().int()),
  hiddenCols: z.array(z.number().int()),
  cells: z.array(rawCellSchema),
});
export type CellsResponse = z.infer<typeof cellsResponseSchema>;

export const regionSchema = z.object({
  id: z.string(),
  worksheetId: z.string(),
  sheetName: z.string(),
  range: z.string(),
  layout: z.enum([
    'matrix_entities_in_columns',
    'matrix_entities_in_rows',
    'long_list',
    'key_value',
    'free_form',
  ]),
  confidence: z.string().nullable(),
  origin: z.enum(['detected', 'user_adjusted', 'user_created']),
  selected: z.boolean(),
  revision: z.number().int(),
  structure: z.record(z.string(), z.unknown()),
});
export type Region = z.infer<typeof regionSchema>;

export const updateRegionRequestSchema = z.object({ selected: z.boolean() }).strict();

export const ISSUE_SEVERITIES = ['blocking', 'warning', 'info'] as const;
export const ISSUE_STATUSES = ['open', 'acknowledged', 'resolved'] as const;
export const DECISION_ACTIONS = [
  'acknowledge',
  'confirm_interpretation',
  'choose_value',
  'exclude',
] as const;

export const issueSchema = z.object({
  id: z.string(),
  ruleId: z.string(),
  severity: z.enum(ISSUE_SEVERITIES),
  location: z.object({
    sheet: z.string(),
    cell: z.string().optional(),
    range: z.string().optional(),
  }),
  related: z.array(z.string()),
  message: z.string(),
  details: z.record(z.string(), z.unknown()),
  status: z.enum(ISSUE_STATUSES),
  decision: z
    .object({
      action: z.enum(DECISION_ACTIONS),
      value: valueSchema.optional(),
      note: z.string().optional(),
    })
    .nullable(),
});
export type Issue = z.infer<typeof issueSchema>;

export const issuesQuerySchema = z.object({
  status: z.enum(ISSUE_STATUSES).optional(),
  severity: z.enum(ISSUE_SEVERITIES).optional(),
});

export const issuesResponseSchema = z.object({
  items: z.array(issueSchema),
  counts: issueCountsSchema,
});
export type IssuesResponse = z.infer<typeof issuesResponseSchema>;

/** `POST /issues/{id}/decision` (API_DOCUMENTATION §6.5). */
export const issueDecisionRequestSchema = z
  .object({
    action: z.enum(DECISION_ACTIONS),
    value: valueSchema.optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
export type IssueDecisionRequest = z.infer<typeof issueDecisionRequestSchema>;
