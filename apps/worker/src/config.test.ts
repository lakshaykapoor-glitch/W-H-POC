import { describe, expect, it } from 'vitest';
import { loadWorkerConfig } from './config';

describe('loadWorkerConfig', () => {
  it('requires a strong enough service token for the document engine', () => {
    expect(() =>
      loadWorkerConfig({
        DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
        DOC_ENGINE_URL: 'http://localhost:8000',
        DOC_ENGINE_SERVICE_TOKEN: 'short',
        STORAGE_DRIVER: 'local',
      }),
    ).toThrow(/at least 16 characters/);
  });
});
