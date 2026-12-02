import { type Issue } from '@wh/contracts';
import { describe, expect, it } from 'vitest';
import { anchorsFor, decisionOptions, matchesFilter, orderFindings } from './findings';

// Shapes copied from the engine's output for the synthetic workbook.
const issue = (overrides: Partial<Issue>): Issue => ({
  id: 'iss_1',
  ruleId: 'V-V02',
  severity: 'warning',
  location: { sheet: 'Machine Comparison', cell: 'H8' },
  related: [],
  message: '',
  details: {},
  status: 'open',
  decision: null,
  ...overrides,
});

describe('anchorsFor', () => {
  it('marks a single cell and its row', () => {
    expect(anchorsFor(issue({}), 'Machine Comparison')).toEqual({ cells: ['H8'], rows: [8] });
    expect(anchorsFor(issue({}), 'Optionen')).toEqual({ cells: [], rows: [] });
  });

  it('marks each missing cell of a table-level finding', () => {
    const missing = issue({
      ruleId: 'V-V06',
      severity: 'info',
      location: { sheet: 'Machine Comparison', range: 'A3:I13' },
      details: { cells: ['F9', 'D10', 'H11'] },
    });
    expect(anchorsFor(missing, 'Machine Comparison')).toEqual({
      cells: ['F9', 'D10', 'H11'],
      rows: [9, 10, 11],
    });
  });

  it('marks a whole-row finding on its row', () => {
    const hidden = issue({
      ruleId: 'V-S05',
      location: { sheet: 'Machine Comparison', range: 'A13:I13' },
    });
    expect(anchorsFor(hidden, 'Machine Comparison')).toEqual({ cells: [], rows: [13] });
  });

  it('includes related cells on the same sheet only', () => {
    const f04 = issue({
      ruleId: 'V-F04',
      location: { sheet: 'Value Calculation', cell: 'C8' },
      related: ['Machine Comparison!D10', 'Value Calculation!F8'],
    });
    expect(anchorsFor(f04, 'Value Calculation').cells).toEqual(['C8', 'F8']);
  });
});

describe('decisionOptions', () => {
  it('offers only the value the engine read', () => {
    const options = decisionOptions(issue({ details: { rule: 'integer', interpretation: '60' } }));
    expect(options[0]!.request).toEqual({
      action: 'confirm_interpretation',
      value: { type: 'number', number: '60' },
    });
    expect(options.map((o) => o.id)).toEqual(['confirm', 'exclude']);
  });

  it('offers each percentage candidate', () => {
    const options = decisionOptions(
      issue({ ruleId: 'V-V09', details: { candidates: ['25', '0.25'] } }),
    );
    expect(options.map((o) => o.label)).toEqual(['25 %', '0.25 %', "Don't use H8"]);
  });

  it('never offers to acknowledge a blocking finding', () => {
    const options = decisionOptions(issue({ ruleId: 'V-S08', severity: 'blocking' }));
    expect(options.every((o) => o.request.action !== 'acknowledge')).toBe(true);
  });
});

describe('filters and order', () => {
  it('separates what needs you from information', () => {
    expect(matchesFilter(issue({}), 'needs_you')).toBe(true);
    expect(matchesFilter(issue({ severity: 'info' }), 'needs_you')).toBe(false);
    expect(matchesFilter(issue({ status: 'acknowledged' }), 'decided')).toBe(true);
  });

  it('orders by sheet, then row, then column', () => {
    const a = issue({ id: 'a', location: { sheet: 'Optionen', cell: 'D4' } });
    const b = issue({ id: 'b', location: { sheet: 'Machine Comparison', cell: 'H8' } });
    const c = issue({ id: 'c', location: { sheet: 'Machine Comparison', cell: 'D6' } });
    expect(orderFindings([a, b, c], ['Machine Comparison', 'Optionen']).map((i) => i.id)).toEqual([
      'c',
      'b',
      'a',
    ]);
  });
});
