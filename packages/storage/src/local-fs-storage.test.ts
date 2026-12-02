import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LocalFsStorage } from './local-fs-storage';
import { StorageError } from './storage';

describe('LocalFsStorage', () => {
  let dir: string;
  let storage: LocalFsStorage;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'wh-storage-'));
    storage = new LocalFsStorage(dir);
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('stores and reads an object', async () => {
    const stored = await storage.put('derived', 'p1/a.json', Buffer.from('{"a":1}'), {
      contentType: 'application/json',
    });
    expect(stored.sizeBytes).toBe(7);
    const chunks: Buffer[] = [];
    for await (const chunk of await storage.get('derived', 'p1/a.json'))
      chunks.push(chunk as Buffer);
    expect(Buffer.concat(chunks).toString()).toBe('{"a":1}');
  });

  it('refuses to overwrite objects in immutable areas', async () => {
    await storage.put('originals', 'p1/f.xlsx', Buffer.from('x'), {
      contentType: 'application/octet-stream',
    });
    await expect(
      storage.put('originals', 'p1/f.xlsx', Buffer.from('y'), {
        contentType: 'application/octet-stream',
      }),
    ).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects path traversal keys', async () => {
    await expect(storage.exists('derived', '../secret')).rejects.toBeInstanceOf(StorageError);
    await expect(storage.exists('derived', '/abs')).rejects.toBeInstanceOf(StorageError);
  });
});
