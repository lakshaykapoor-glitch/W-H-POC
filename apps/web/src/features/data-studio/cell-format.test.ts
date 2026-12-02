import { describe, expect, it } from 'vitest';
import { colToLetters, lettersToCol, parseQualifiedRef, parseRange } from './a1';
import { displayCell, formatNumber, parseNumberFormat } from './cell-format';

describe('A1 helpers', () => {
  it('converts columns both ways', () => {
    for (const [n, letters] of [
      [1, 'A'],
      [26, 'Z'],
      [27, 'AA'],
      [702, 'ZZ'],
      [703, 'AAA'],
    ] as const) {
      expect(colToLetters(n)).toBe(letters);
      expect(lettersToCol(letters)).toBe(n);
    }
  });

  it('parses ranges and qualified references', () => {
    expect(parseRange('D3:E3')).toEqual({ top: 3, left: 4, bottom: 3, right: 5 });
    expect(parseRange('B6')).toEqual({ top: 6, left: 2, bottom: 6, right: 2 });
    expect(parseQualifiedRef("'Machine Comparison'!D8")).toEqual({
      sheet: 'Machine Comparison',
      ref: 'D8',
    });
    expect(parseQualifiedRef('Machine Comparison!F9')).toEqual({
      sheet: 'Machine Comparison',
      ref: 'F9',
    });
  });
});

describe('formatNumber (values from the synthetic workbook)', () => {
  it('applies grouping and rounding like Excel, without float errors', () => {
    expect(formatNumber('600', '#,##0')).toBe('600');
    expect(formatNumber('2400000', '#,##0 [$€-de-DE]')).toBe('2,400,000 €');
    expect(formatNumber('34.310221586847746', '#,##0.00')).toBe('34.31');
    expect(formatNumber('0.12', '#,##0.00')).toBe('0.12');
    expect(formatNumber('2.675', '0.00')).toBe('2.68'); // a float would give 2.67
    expect(formatNumber('9.995', '0.00')).toBe('10.00');
  });

  it('shifts percentages exactly', () => {
    expect(formatNumber('0.18', '0.0%')).toBe('18.0 %');
    expect(formatNumber('0.65', '0.0%')).toBe('65.0 %');
    expect(formatNumber('-0.5833333333333334', '0.0%')).toBe('−58.3 %');
    expect(formatNumber('0.25', '0%')).toBe('25 %');
  });

  it('keeps General values exact', () => {
    expect(formatNumber('1250.5')).toBe('1250.5');
    expect(formatNumber('1E-7')).toBe('0.0000001');
    expect(formatNumber('-0', '0.0')).toBe('0.0');
  });

  it('reads format parts', () => {
    expect(parseNumberFormat('"EUR" #,##0.00')).toMatchObject({
      prefix: 'EUR ',
      decimals: 2,
      grouping: true,
    });
    expect(parseNumberFormat('General')).toBeNull();
  });
});

describe('displayCell', () => {
  it('shows cached formula results, errors and dates', () => {
    expect(
      displayCell({
        ref: 'C4',
        row: 4,
        col: 3,
        type: 'formula',
        value: null,
        cachedType: 'number',
        cachedValue: '500',
        numberFormat: '#,##0',
      }),
    ).toEqual({ text: '500', kind: 'number' });
    expect(
      displayCell({
        ref: 'D5',
        row: 5,
        col: 4,
        type: 'formula',
        value: null,
        cachedType: 'error',
        cachedValue: '#VALUE!',
      }),
    ).toEqual({ text: '#VALUE!', kind: 'error' });
    expect(
      displayCell({ ref: 'B6', row: 6, col: 2, type: 'date', value: '2026-11-20T00:00:00' }).text,
    ).toBe('2026-11-20');
    expect(displayCell(undefined).kind).toBe('empty');
  });
});
