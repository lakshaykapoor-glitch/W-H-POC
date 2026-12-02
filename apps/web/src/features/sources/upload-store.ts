import { ACCEPTED_FILE_EXTENSIONS, MAX_UPLOAD_BYTES } from '@wh/contracts';
import { create } from 'zustand';

export type UploadPhase = 'uploading' | 'processing' | 'ready' | 'failed' | 'cancelled';

export interface UploadStep {
  stage: string;
  message: string;
}

export interface UploadFailure {
  code: string;
  message: string;
  errorId?: string;
  /** Set when the same file is already in the opportunity. */
  existingFileVersionId?: string;
}

export interface UploadEntry {
  id: string;
  projectId: string;
  file: File;
  phase: UploadPhase;
  loaded: number;
  total: number;
  startedAt: number;
  steps: UploadStep[];
  progress: number;
  fileVersionId?: string;
  summary?: string;
  failure?: UploadFailure;
  controller: AbortController;
}

interface UploadState {
  entries: UploadEntry[];
  add: (entry: UploadEntry) => void;
  update: (
    id: string,
    patch: Partial<UploadEntry> | ((entry: UploadEntry) => Partial<UploadEntry>),
  ) => void;
  remove: (id: string) => void;
}

/**
 * Uploads in this browser session. Kept outside the page so an upload keeps its progress when
 * the user moves to another stage and comes back.
 */
export const useUploadStore = create<UploadState>((set) => ({
  entries: [],
  add: (entry) => set((state) => ({ entries: [entry, ...state.entries] })),
  update: (id, patch) =>
    set((state) => ({
      entries: state.entries.map((entry) =>
        entry.id === id
          ? { ...entry, ...(typeof patch === 'function' ? patch(entry) : patch) }
          : entry,
      ),
    })),
  remove: (id) => set((state) => ({ entries: state.entries.filter((entry) => entry.id !== id) })),
}));

/** Checks the browser can see before sending anything; the server checks again. */
export function checkFileLocally(file: File): UploadFailure | null {
  const name = file.name.toLowerCase();
  if (!ACCEPTED_FILE_EXTENSIONS.some((ext) => name.endsWith(ext))) {
    return {
      code: 'UNSUPPORTED_FILE_TYPE',
      message:
        'Only Excel workbooks (.xlsx, .xlsm) can be uploaded. Save the file as .xlsx and try again.',
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      code: 'FILE_TOO_LARGE',
      message: `The file is larger than ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB. Remove unused sheets or images and try again.`,
    };
  }
  if (file.size === 0) return { code: 'FILE_CORRUPT', message: 'The file is empty.' };
  return null;
}

/** What to do next, by failure code (UI_UX_GUIDELINES §4.5 "errors give the fix"). */
export const FAILURE_FIX: Partial<Record<string, string>> = {
  FILE_ENCRYPTED:
    'Remove the password in Excel (File › Info › Protect Workbook › Encrypt with Password), save, and upload again.',
  FILE_CORRUPT: 'Open the file in Excel, save it again as .xlsx, and upload the new copy.',
  LIMIT_EXCEEDED:
    'Remove sheets or ranges that are not needed for the comparison, then upload again.',
  MALWARE_DETECTED: 'The file has been quarantined. Contact IT before using this file.',
};
