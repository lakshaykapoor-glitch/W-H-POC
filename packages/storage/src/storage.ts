import { type Readable } from 'node:stream';

/**
 * Logical storage areas (ARCHITECTURE §16). Each maps to one container/bucket/folder.
 * `originals` and `exports` are immutable in production (enforced by storage policy);
 * the drivers additionally refuse to overwrite existing keys there.
 */
export const STORAGE_AREAS = [
  'originals',
  'derived',
  'exports',
  'templates',
  'previews',
  'quarantine',
] as const;
export type StorageArea = (typeof STORAGE_AREAS)[number];

export const IMMUTABLE_AREAS: ReadonlySet<StorageArea> = new Set([
  'originals',
  'exports',
  'templates',
]);

export interface PutOptions {
  contentType: string;
  /** Free-form metadata (IDs only, never business values). */
  metadata?: Record<string, string>;
}

export interface StoredObject {
  area: StorageArea;
  key: string;
  sizeBytes: number;
}

export interface SignedUrlOptions {
  /** Seconds the URL stays valid. Keep short (default 300). */
  expiresInSeconds?: number;
  /** Suggested download filename. */
  downloadName?: string;
}

/** Storage abstraction used by the API, worker and (via its own client) the document engine. */
export interface StorageService {
  readonly driver: string;
  put(
    area: StorageArea,
    key: string,
    body: Readable | Buffer,
    options: PutOptions,
  ): Promise<StoredObject>;
  get(area: StorageArea, key: string): Promise<Readable>;
  exists(area: StorageArea, key: string): Promise<boolean>;
  delete(area: StorageArea, key: string): Promise<void>;
  /** Short-lived read URL. Only call after an authorisation check (and audit the download). */
  getSignedReadUrl(area: StorageArea, key: string, options?: SignedUrlOptions): Promise<string>;
  /** Cheap reachability check for /health/ready. */
  ping(): Promise<void>;
}

export class StorageError extends Error {
  constructor(
    message: string,
    readonly code: 'NOT_FOUND' | 'ALREADY_EXISTS' | 'INVALID_KEY' | 'UNAVAILABLE',
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

/** Keys are relative paths: segments of letters, digits, `_`, `-`, `.`; no `..`, no leading `/`. */
const KEY_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]*(\/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$/;

export function assertValidKey(key: string): void {
  if (!KEY_PATTERN.test(key) || key.split('/').some((segment) => segment === '..')) {
    throw new StorageError(`Invalid storage key: ${key}`, 'INVALID_KEY');
  }
}
