import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  IMMUTABLE_AREAS,
  type PutOptions,
  type SignedUrlOptions,
  type StorageArea,
  StorageError,
  type StorageService,
  type StoredObject,
  assertValidKey,
} from './storage';

/**
 * Development-only driver that stores files under a local directory.
 * Signed URLs are not supported (the API streams downloads itself in this mode).
 */
export class LocalFsStorage implements StorageService {
  readonly driver = 'local';

  constructor(private readonly rootDir: string) {}

  private resolve(area: StorageArea, key: string): string {
    assertValidKey(key);
    return path.join(this.rootDir, area, key);
  }

  async put(
    area: StorageArea,
    key: string,
    body: Readable | Buffer,
    _options: PutOptions,
  ): Promise<StoredObject> {
    const target = this.resolve(area, key);
    if (IMMUTABLE_AREAS.has(area) && (await this.exists(area, key))) {
      throw new StorageError(
        `Object already exists in immutable area ${area}: ${key}`,
        'ALREADY_EXISTS',
      );
    }
    await mkdir(path.dirname(target), { recursive: true });
    if (Buffer.isBuffer(body)) {
      await writeFile(target, body, { flag: 'wx' });
    } else {
      await pipeline(body, createWriteStream(target, { flags: 'wx' }));
    }
    const { size } = await stat(target);
    return { area, key, sizeBytes: size };
  }

  async get(area: StorageArea, key: string): Promise<Readable> {
    const target = this.resolve(area, key);
    if (!(await this.exists(area, key))) {
      throw new StorageError(`Object not found: ${area}/${key}`, 'NOT_FOUND');
    }
    return createReadStream(target);
  }

  async exists(area: StorageArea, key: string): Promise<boolean> {
    // Resolve outside the try block: an invalid key must throw, not look like a missing file.
    const target = this.resolve(area, key);
    try {
      await stat(target);
      return true;
    } catch {
      return false;
    }
  }

  async delete(area: StorageArea, key: string): Promise<void> {
    await rm(this.resolve(area, key), { force: true });
  }

  async getSignedReadUrl(
    _area: StorageArea,
    _key: string,
    _options?: SignedUrlOptions,
  ): Promise<string> {
    throw new StorageError(
      'Signed URLs are not available with the local storage driver',
      'UNAVAILABLE',
    );
  }

  async ping(): Promise<void> {
    await mkdir(this.rootDir, { recursive: true });
  }
}
