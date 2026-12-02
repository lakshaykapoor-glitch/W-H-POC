import { describe, expect, it } from 'vitest';
import { newId } from './ids';

describe('newId', () => {
  it('creates prefixed ULIDs', () => {
    expect(newId('project')).toMatch(/^prj_[0-9A-HJKMNP-TV-Z]{26}$/);
    expect(newId('deckVersion')).toMatch(/^dv_[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it('is unique', () => {
    const ids = new Set(Array.from({ length: 1000 }, () => newId('job')));
    expect(ids.size).toBe(1000);
  });
});
