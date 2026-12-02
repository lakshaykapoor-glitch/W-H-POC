import { type UploadResponse, uploadResponseSchema } from '@wh/contracts';
import { ApiError } from './api-error';

export interface UploadProgress {
  loaded: number;
  total: number;
}

export interface UploadOptions {
  baseUrl: string;
  token: string | null;
  projectId: string;
  file: File;
  /** Upload as a new version of this source file. */
  sourceFileId?: string;
  /** Store the file even if an identical one already exists in the opportunity. */
  allowDuplicate?: boolean;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
}

/**
 * Uploads a workbook with XMLHttpRequest, because fetch() cannot report upload progress
 * (UI_UX_GUIDELINES §5 "Upload progress"). The idempotency key makes a retried request safe.
 */
export function uploadWorkbook(options: UploadOptions): Promise<UploadResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${options.baseUrl}/projects/${options.projectId}/files`);
    xhr.setRequestHeader('accept', 'application/json');
    xhr.setRequestHeader('idempotency-key', crypto.randomUUID());
    if (options.token) xhr.setRequestHeader('authorization', `Bearer ${options.token}`);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable)
        options.onProgress?.({ loaded: event.loaded, total: event.total });
    };
    xhr.onerror = () =>
      reject(new ApiError(0, 'NETWORK_ERROR', "Can't reach the server. Check your connection."));
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'));
    xhr.onload = async () => {
      const response = new Response(xhr.responseText, {
        status: xhr.status,
        headers: { 'content-type': xhr.getResponseHeader('content-type') ?? '' },
      });
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(await ApiError.fromResponse(response));
        return;
      }
      const parsed = uploadResponseSchema.safeParse(await response.json().catch(() => null));
      if (parsed.success) resolve(parsed.data);
      else
        reject(
          new ApiError(xhr.status, 'UNEXPECTED_RESPONSE', 'The server response did not match.'),
        );
    };

    options.signal?.addEventListener('abort', () => xhr.abort(), { once: true });

    // The API reads form fields only when they come before the file part.
    const form = new FormData();
    if (options.sourceFileId) form.append('sourceFileId', options.sourceFileId);
    if (options.allowDuplicate) form.append('allowDuplicate', 'true');
    form.append('file', options.file, options.file.name);
    xhr.send(form);
  });
}
