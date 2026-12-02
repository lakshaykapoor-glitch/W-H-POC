/** A1-notation helpers. Rows and columns are 1-based, as in Excel. */

export function colToLetters(col: number): string {
  let letters = '';
  for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
  }
  return letters;
}

export function lettersToCol(letters: string): number {
  return [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0);
}

export interface CellPos {
  row: number;
  col: number;
}

export interface Rect {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export function parseRef(ref: string): CellPos | null {
  const match = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(ref.trim());
  return match ? { col: lettersToCol(match[1]!), row: Number(match[2]) } : null;
}

export function parseRange(range: string): Rect | null {
  const [a, b = a] = range.split(':');
  const start = a ? parseRef(a) : null;
  const end = b ? parseRef(b) : null;
  if (!start || !end) return null;
  return {
    top: Math.min(start.row, end.row),
    left: Math.min(start.col, end.col),
    bottom: Math.max(start.row, end.row),
    right: Math.max(start.col, end.col),
  };
}

export const toRef = (pos: CellPos) => `${colToLetters(pos.col)}${pos.row}`;

export const toRange = (rect: Rect) =>
  `${toRef({ row: rect.top, col: rect.left })}:${toRef({ row: rect.bottom, col: rect.right })}`;

/** "Machine Comparison!D8" or "'Machine Comparison'!D8" → sheet and cell. */
export function parseQualifiedRef(text: string): { sheet: string; ref: string } | null {
  const bang = text.lastIndexOf('!');
  if (bang === -1) return null;
  const sheet = text
    .slice(0, bang)
    .replace(/^'(.*)'$/, '$1')
    .replace(/''/g, "'");
  return { sheet, ref: text.slice(bang + 1) };
}
