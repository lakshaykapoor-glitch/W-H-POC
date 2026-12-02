import { type RawCell } from '@wh/contracts';
import { type StorageService } from '@wh/storage';
import { gunzipSync } from 'node:zlib';

export interface RawSheet {
  index: number;
  name: string;
  merges: string[];
  hiddenRows: number[];
  hiddenCols: number[];
  cells: RawCell[];
}

export interface RawLayer {
  engineVersion: string;
  fileVersionId: string;
  sheets: RawSheet[];
}

/** A1 range → 1-based bounds. */
export function parseRange(range: string): { r1: number; c1: number; r2: number; c2: number } {
  const [a, b] = range.split(':') as [string, string];
  const part = (ref: string) => {
    const match = /^([A-Z]{1,3})(\d+)$/.exec(ref)!;
    const col = [...match[1]!].reduce((n, ch) => n * 26 + (ch.charCodeAt(0) - 64), 0);
    return { row: Number(match[2]), col };
  };
  const start = part(a);
  const end = part(b);
  return {
    r1: Math.min(start.row, end.row),
    c1: Math.min(start.col, end.col),
    r2: Math.max(start.row, end.row),
    c2: Math.max(start.col, end.col),
  };
}

/**
 * Raw cell layers are immutable (one per file version and engine version), so caching them in
 * memory is safe. Small LRU keeps repeated grid scrolling fast without unbounded growth.
 */
export class RawLayerCache {
  private readonly entries = new Map<string, RawLayer>();

  constructor(
    private readonly storage: StorageService,
    private readonly capacity = 20,
  ) {}

  async get(key: string): Promise<RawLayer> {
    const hit = this.entries.get(key);
    if (hit) {
      this.entries.delete(key);
      this.entries.set(key, hit);
      return hit;
    }
    const chunks: Buffer[] = [];
    for await (const chunk of await this.storage.get('derived', key)) chunks.push(chunk as Buffer);
    const layer = JSON.parse(gunzipSync(Buffer.concat(chunks)).toString('utf8')) as RawLayer;
    this.entries.set(key, layer);
    if (this.entries.size > this.capacity) {
      this.entries.delete(this.entries.keys().next().value as string);
    }
    return layer;
  }
}
