import { type Issue, type IssueDecisionRequest } from '@wh/contracts';
import { parseQualifiedRef, parseRange, parseRef } from './a1';

/** Plain titles for validation rules (EXCEL_ANALYSIS §8), in the words a sales rep would use. */
export const RULE_TITLES: Record<string, string> = {
  'V-S01': 'File cannot be read',
  'V-S02': 'Workbook contains macros',
  'V-S03': 'Links to another workbook',
  'V-S04': 'Hidden sheet',
  'V-S05': 'Hidden row or column',
  'V-S06': 'Merged cells',
  'V-S07': 'Header spread over several rows',
  'V-S08': 'No table found',
  'V-S09': 'Content without cell data',
  'V-V01': 'Error value',
  'V-V02': 'Number stored as text',
  'V-V03': 'Unclear number separators',
  'V-V04': 'Range of values',
  'V-V05': 'Value with a qualifier',
  'V-V06': 'Missing values',
  'V-V07': 'Same value entered twice',
  'V-V08': 'Unusually large or small value',
  'V-V09': 'Percentage scale unclear',
  'V-V10': 'Comment mentions a different number',
  'V-U01': 'Number without a unit',
  'V-U02': 'Mixed units',
  'V-U03': 'Mixed currencies',
  'V-U04': 'Currency defined twice',
  'V-Q01': 'Qualifier lost',
  'V-Q02': 'Values of different kinds',
  'V-F01': 'Formula shows an error',
  'V-F02': 'Formula without a saved result',
  'V-F04': 'Formula uses an empty cell',
  'V-F05': 'Typed number among formulas',
  'V-F06': 'Formula may be out of date',
  'V-F07': 'Formula uses a hidden or confidential cell',
  'V-C01': 'Looks confidential',
};

export const ruleTitle = (ruleId: string) => RULE_TITLES[ruleId] ?? 'Finding';

/** Open warnings and blocking findings need a decision; information never does. */
export const needsYou = (issue: Issue) => issue.status === 'open' && issue.severity !== 'info';

export type FindingFilter = 'needs_you' | 'decided' | 'info' | 'all';

export function matchesFilter(issue: Issue, filter: FindingFilter): boolean {
  switch (filter) {
    case 'needs_you':
      return needsYou(issue);
    case 'decided':
      return issue.status !== 'open';
    case 'info':
      return issue.severity === 'info' && issue.status === 'open';
    default:
      return true;
  }
}

const stringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];

/** Cells and rows on `sheet` that a finding points at, for marks in the grid. */
export function anchorsFor(issue: Issue, sheet: string): { cells: string[]; rows: number[] } {
  const cells = new Set<string>();
  const rows = new Set<number>();
  if (issue.location.sheet === sheet) {
    if (issue.location.cell) cells.add(issue.location.cell);
    for (const ref of stringArray(issue.details.cells)) cells.add(ref);
    const range = issue.location.range ? parseRange(issue.location.range) : null;
    if (range && range.top === range.bottom) rows.add(range.top);
    else if (range && cells.size === 0) rows.add(range.top);
  }
  for (const related of issue.related) {
    const parsed = parseQualifiedRef(related);
    if (parsed?.sheet === sheet && issue.location.sheet === sheet) cells.add(parsed.ref);
  }
  for (const ref of cells) {
    const pos = parseRef(ref);
    if (pos) rows.add(pos.row);
  }
  return { cells: [...cells], rows: [...rows] };
}

export interface FindingIndex {
  byCell: Map<string, Issue[]>;
  byRow: Map<number, Issue[]>;
}

export function indexFindings(issues: readonly Issue[], sheet: string): FindingIndex {
  const byCell = new Map<string, Issue[]>();
  const byRow = new Map<number, Issue[]>();
  for (const issue of issues) {
    const { cells, rows } = anchorsFor(issue, sheet);
    for (const ref of cells) byCell.set(ref, [...(byCell.get(ref) ?? []), issue]);
    for (const row of rows) byRow.set(row, [...(byRow.get(row) ?? []), issue]);
  }
  return { byCell, byRow };
}

/** Reading order: by sheet as in the workbook, then top to bottom, left to right. */
export function orderFindings(issues: readonly Issue[], sheetOrder: readonly string[]): Issue[] {
  const position = (issue: Issue) => {
    const ref = issue.location.cell ?? issue.location.range?.split(':')[0];
    const pos = ref ? parseRef(ref) : null;
    return [sheetOrder.indexOf(issue.location.sheet), pos?.row ?? 0, pos?.col ?? 0];
  };
  return [...issues].sort((a, b) => {
    const [pa, pb] = [position(a), position(b)];
    return pa[0]! - pb[0]! || pa[1]! - pb[1]! || pa[2]! - pb[2]!;
  });
}

/** Rows the workbook marks as confidential (V-C01); they are shown with a lock. */
export function confidentialRows(issues: readonly Issue[], sheet: string): Set<number> {
  return new Set(
    issues
      .filter((i) => i.ruleId === 'V-C01' && i.location.sheet === sheet)
      .map((i) => Number(i.details.row))
      .filter(Number.isInteger),
  );
}

export interface DecisionOption {
  id: string;
  label: string;
  hint?: string;
  request: IssueDecisionRequest;
}

/**
 * The choices a finding offers. Values come only from the engine's own reading of the cell
 * (`interpretation`, `candidates`); the UI never proposes a number of its own.
 */
export function decisionOptions(issue: Issue): DecisionOption[] {
  const ref = issue.location.cell ?? issue.location.range ?? issue.location.sheet;
  const exclude: DecisionOption = {
    id: 'exclude',
    label: `Don't use ${ref}`,
    hint: 'It stays in the file but is left out of slides and the AI.',
    request: { action: 'exclude' },
  };
  const acknowledge = (label: string, hint?: string): DecisionOption => ({
    id: 'acknowledge',
    label,
    hint,
    request: { action: 'acknowledge' },
  });

  switch (issue.ruleId) {
    case 'V-V02':
    case 'V-V03': {
      const interpretation = issue.details.interpretation;
      return typeof interpretation === 'string'
        ? [
            {
              id: 'confirm',
              label: `Use it as ${interpretation}`,
              request: {
                action: 'confirm_interpretation',
                value: { type: 'number', number: interpretation },
              },
            },
            exclude,
          ]
        : [exclude];
    }
    case 'V-V09':
      return [
        ...stringArray(issue.details.candidates).map((candidate) => ({
          id: `candidate-${candidate}`,
          label: `${candidate} %`,
          request: {
            action: 'confirm_interpretation' as const,
            value: { type: 'number' as const, number: candidate },
          },
        })),
        exclude,
      ];
    case 'V-F01':
    case 'V-F04':
    case 'V-F05':
      return [
        acknowledge('Keep it, I have checked it', 'The value is used as it is in the file.'),
        exclude,
      ];
    case 'V-S05':
    case 'V-C01':
      return [acknowledge('Keep it excluded')];
    case 'V-U03':
    case 'V-Q02':
      return [acknowledge('Understood', 'These values will not be added up or compared directly.')];
    default:
      return issue.severity === 'blocking' ? [exclude] : [acknowledge('Understood')];
  }
}

export function describeDecision(issue: Issue): string | null {
  const decision = issue.decision;
  if (!decision) return null;
  switch (decision.action) {
    case 'acknowledge':
      return 'Acknowledged';
    case 'exclude':
      return 'Not used';
    default:
      return decision.value?.type === 'number'
        ? `Confirmed as ${decision.value.number}${issue.ruleId === 'V-V09' ? ' %' : ''}`
        : 'Confirmed';
  }
}
