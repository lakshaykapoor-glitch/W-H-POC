import { type RawCell } from '@wh/contracts';

/*
 * Display formatting for the sheet grid. The grid mirrors what Excel shows, so a value is rounded
 * to the decimals its number format asks for. All arithmetic is done on decimal strings, never
 * floats, and the inspector always shows the exact stored value next to it.
 */

const DECIMAL = /^(-)?(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

interface Decimal {
  negative: boolean;
  /** All digits without the point. */
  digits: string;
  /** Position of the decimal point from the left of `digits`. */
  point: number;
}

function parseDecimal(text: string): Decimal | null {
  const match = DECIMAL.exec(text.trim());
  if (!match) return null;
  const [, sign, int = '', frac = '', exp = '0'] = match;
  return { negative: sign === '-', digits: int + frac, point: int.length + Number(exp) };
}

function render(d: Decimal): { int: string; frac: string } {
  let { digits, point } = d;
  if (point <= 0) {
    digits = '0'.repeat(1 - point) + digits;
    point = 1;
  }
  if (point > digits.length) digits = digits + '0'.repeat(point - digits.length);
  const int = digits.slice(0, point).replace(/^0+(?=\d)/, '');
  return { int, frac: digits.slice(point) };
}

/** Rounds half away from zero, as Excel does for display. */
function roundTo(int: string, frac: string, decimals: number): { int: string; frac: string } {
  if (frac.length <= decimals) return { int, frac: frac.padEnd(decimals, '0') };
  const keep = int + frac.slice(0, decimals);
  if (Number(frac[decimals]) < 5) return { int, frac: frac.slice(0, decimals) };
  // Add one at the last kept digit, carrying to the left.
  const chars = [...keep];
  let i = chars.length - 1;
  while (i >= 0) {
    if (chars[i] === '9') {
      chars[i] = '0';
      i -= 1;
    } else {
      chars[i] = String(Number(chars[i]) + 1);
      break;
    }
  }
  const rounded = (i < 0 ? '1' : '') + chars.join('');
  const intLength = rounded.length - decimals;
  return { int: rounded.slice(0, intLength), frac: rounded.slice(intLength) };
}

const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export interface NumberFormatInfo {
  decimals: number | null;
  grouping: boolean;
  percent: boolean;
  prefix: string;
  suffix: string;
}

/** Reads the parts of an Excel number format the grid needs (first section only). */
export function parseNumberFormat(format: string | undefined): NumberFormatInfo | null {
  if (!format || format === 'General' || format === '@') return null;
  const section = format.split(';')[0]!;
  const numeric = /[#0?][#0?,]*(?:\.[0#?]+)?/.exec(
    section.replace(/\[[^\]]*\]|"[^"]*"/g, (m) => ' '.repeat(m.length)),
  );
  if (!numeric) return null;
  const literal = (text: string) =>
    text
      .replace(/\[\$([^-\]]*)[^\]]*\]/g, '$1')
      .replace(/\[[^\]]*\]/g, '')
      .replace(/"([^"]*)"/g, '$1')
      .replace(/[\\_*]./g, '')
      .replace(/%/g, '');
  const before = section.slice(0, numeric.index);
  const after = section.slice(numeric.index + numeric[0].length);
  const fraction = numeric[0].split('.')[1];
  return {
    decimals: fraction ? fraction.replace(/[^0]/g, '').length : 0,
    grouping: numeric[0].includes(','),
    percent: section.replace(/"[^"]*"/g, '').includes('%'),
    prefix: literal(before),
    suffix: literal(after),
  };
}

/** A decimal string as Excel would display it with `format`. Unknown input is returned as is. */
export function formatNumber(value: string, format?: string): string {
  const parsed = parseDecimal(value);
  const info = parseNumberFormat(format);
  if (!parsed) return value;
  const decimal = info?.percent ? { ...parsed, point: parsed.point + 2 } : parsed;
  let { int, frac } = render(decimal);
  if (info?.decimals !== null && info?.decimals !== undefined) {
    ({ int, frac } = roundTo(int, frac, info.decimals));
  } else {
    frac = frac.replace(/0+$/, '');
  }
  const zero = /^0*$/.test(int + frac);
  const body = `${info?.grouping ? group(int) : int}${frac ? `.${frac}` : ''}`;
  const sign = decimal.negative && !zero ? '−' : '';
  if (!info) return `${sign}${body}`;
  return `${info.prefix}${sign}${body}${info.percent ? ' %' : ''}${info.suffix}`
    .trim()
    .replace(/\s+/g, ' ');
}

function formatDate(value: string): string {
  return value.endsWith('T00:00:00') ? value.slice(0, 10) : value.replace('T', ' ');
}

export interface CellDisplay {
  text: string;
  kind: 'number' | 'text' | 'error' | 'empty';
}

/** What the grid shows for a raw cell. */
export function displayCell(cell: RawCell | undefined): CellDisplay {
  if (!cell) return { text: '', kind: 'empty' };
  const type = cell.type === 'formula' ? cell.cachedType : cell.type;
  const value = cell.type === 'formula' ? cell.cachedValue : cell.value;
  if (value === null || value === undefined || value === '') return { text: '', kind: 'empty' };
  switch (type) {
    case 'number':
      return { text: formatNumber(value, cell.numberFormat), kind: 'number' };
    case 'date':
      return { text: formatDate(value), kind: 'number' };
    case 'bool':
      return { text: value === 'true' || value === '1' ? 'TRUE' : 'FALSE', kind: 'text' };
    case 'error':
      return { text: value, kind: 'error' };
    default:
      return { text: value, kind: 'text' };
  }
}
