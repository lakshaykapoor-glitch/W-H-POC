import { type FileVersion, type SourceFile } from '@wh/contracts';
import { describe, expect, it } from 'vitest';
import { derivePipeline } from './pipeline';

const version = (overrides: Partial<FileVersion>): FileVersion => ({
  id: 'fv_1',
  sourceFileId: 'sfl_1',
  versionNo: 1,
  originalFilename: 'book.xlsx',
  sizeBytes: 100,
  sha256: 'a'.repeat(64),
  status: 'extracted',
  statusReason: null,
  flags: {},
  workbookSummary: null,
  engineVersion: null,
  issueCounts: { blocking: 0, warning: 0, info: 0, open: 0 },
  uploadedBy: { id: 'usr_1', displayName: 'User' },
  createdAt: '2026-12-01T00:00:00Z',
  extractedAt: null,
  ...overrides,
});
const file = (...versions: FileVersion[]): SourceFile => ({
  id: 'sfl_1',
  displayName: 'book.xlsx',
  versions,
});
const stage = (files: SourceFile[], key: string) =>
  derivePipeline(files).find((s) => s.key === key)!;

describe('derivePipeline', () => {
  it('starts with nothing done', () => {
    expect(stage([], 'sources')).toMatchObject({ state: 'todo', detail: 'Add a workbook' });
    expect(stage([], 'data')).toMatchObject({ state: 'todo' });
    expect(stage([], 'deck')).toMatchObject({ state: 'unavailable' });
  });

  it('shows processing files', () => {
    const files = [file(version({ status: 'scanned' })), file(version({ id: 'fv_2' }))];
    expect(stage(files, 'sources')).toMatchObject({ state: 'active', detail: 'Processing 1 of 2' });
  });

  it('asks for attention when findings are open', () => {
    const files = [file(version({ issueCounts: { blocking: 0, warning: 13, info: 6, open: 13 } }))];
    expect(stage(files, 'sources')).toMatchObject({ state: 'done', detail: '1 workbook' });
    expect(stage(files, 'data')).toMatchObject({
      state: 'attention',
      detail: '13 findings need you',
    });
  });

  it('puts blocking findings first', () => {
    const files = [file(version({ issueCounts: { blocking: 1, warning: 2, info: 0, open: 3 } }))];
    expect(stage(files, 'data').detail).toBe('1 finding blocking');
  });

  it('uses only the newest version of a file', () => {
    const files = [file(version({ id: 'fv_2', versionNo: 2, status: 'failed' }), version({}))];
    expect(stage(files, 'sources')).toMatchObject({ state: 'attention' });
    expect(stage(files, 'data')).toMatchObject({ state: 'todo' });
  });
});
