import { describe, expect, it } from 'vitest';
import { decimalStringSchema, valueSchema } from './index';

describe('valueSchema', () => {
  it('accepts numbers as decimal strings only', () => {
    expect(valueSchema.safeParse({ type: 'number', number: '600' }).success).toBe(true);
    expect(valueSchema.safeParse({ type: 'number', number: 600 }).success).toBe(false);
  });

  it('keeps missing distinct from zero', () => {
    const parsed = valueSchema.parse({ type: 'missing', reason: 'empty_cell' });
    expect(parsed.type).toBe('missing');
  });
});

describe('decimalStringSchema', () => {
  it.each(['0', '-35', '0.12', '1300'])('accepts %s', (v) => {
    expect(decimalStringSchema.safeParse(v).success).toBe(true);
  });
  it.each(['1,300', '1e3', '', '.5', 'NaN'])('rejects %s', (v) => {
    expect(decimalStringSchema.safeParse(v).success).toBe(false);
  });
});
