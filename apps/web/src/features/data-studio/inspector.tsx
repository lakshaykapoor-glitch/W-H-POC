import { type Issue, type IssueDecisionRequest, type RawCell, type Region } from '@wh/contracts';
import { ArrowLeft, Check, CircleAlert, Info, Lock, MessageSquareText } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/shared/ui/button';
import { ErrorPanel } from '@/shared/ui/feedback';
import { TextArea } from '@/shared/ui/form';
import { parseQualifiedRef } from './a1';
import { displayCell } from './cell-format';
import {
  type DecisionOption,
  decisionOptions,
  describeDecision,
  needsYou,
  ruleTitle,
} from './findings';

const SEVERITY: Record<Issue['severity'], { label: string; tone: string; icon: typeof Info }> = {
  blocking: { label: 'Blocking', tone: 'bg-critical-wash text-critical', icon: CircleAlert },
  warning: { label: 'Needs you', tone: 'bg-attention-wash text-attention', icon: CircleAlert },
  info: { label: 'For your information', tone: 'bg-accent-wash text-accent', icon: Info },
};

const LAYOUT_LABEL: Record<Region['layout'], string> = {
  matrix_entities_in_columns: 'Comparison table · items in columns',
  matrix_entities_in_rows: 'Comparison table · items in rows',
  long_list: 'List',
  key_value: 'Labels and values',
  free_form: 'Free text',
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-rule px-4 py-3.5">
      <h3 className="m-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
        {title}
      </h3>
      {children}
    </section>
  );
}

function CellRefButton({
  text,
  onGoto,
}: {
  text: string;
  onGoto: (sheet: string, ref: string) => void;
}) {
  const parsed = parseQualifiedRef(text);
  if (!parsed) return <span className="font-data">{text}</span>;
  return (
    <button
      type="button"
      onClick={() => onGoto(parsed.sheet, parsed.ref)}
      className="rounded-[var(--radius-control)] border border-rule bg-surface px-1.5 py-0.5 font-data text-[11px] text-ink hover:border-accent"
    >
      {text}
    </button>
  );
}

/** The exact stored value of a cell, next to what the grid shows (traceability). */
export function CellFacts({ cell, refText }: { cell: RawCell | undefined; refText: string }) {
  const shown = displayCell(cell);
  const exact = cell?.type === 'formula' ? cell.cachedValue : cell?.value;
  return (
    <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1.5">
      <dt className="text-ink-2">Cell</dt>
      <dd className="m-0 font-data">{refText}</dd>
      {cell ? (
        <>
          <dt className="text-ink-2">Shown</dt>
          <dd className="m-0 font-data">
            {shown.text || <span className="italic text-ink-3">empty</span>}
          </dd>
          <dt className="text-ink-2">Stored</dt>
          <dd className="m-0 break-all font-data">
            {exact ?? <span className="italic text-ink-3">empty</span>}
          </dd>
          {cell.formula ? (
            <>
              <dt className="text-ink-2">Formula</dt>
              <dd className="m-0 break-all font-data text-ink-2">{cell.formula}</dd>
            </>
          ) : null}
          {cell.numberFormat ? (
            <>
              <dt className="text-ink-2">Format</dt>
              <dd className="m-0 break-all font-data text-ink-2">{cell.numberFormat}</dd>
            </>
          ) : null}
          {cell.comment ? (
            <>
              <dt className="text-ink-2">Comment</dt>
              <dd className="m-0 flex gap-1.5 text-ink">
                <MessageSquareText
                  size={14}
                  className="mt-0.5 shrink-0 text-attention"
                  aria-hidden="true"
                />
                {cell.comment}
              </dd>
            </>
          ) : null}
        </>
      ) : (
        <>
          <dt className="text-ink-2">Value</dt>
          <dd className="m-0 italic text-ink-3">empty</dd>
        </>
      )}
    </dl>
  );
}

function DecisionForm({
  issue,
  pending,
  error,
  onDecide,
}: {
  issue: Issue;
  pending: boolean;
  error: unknown;
  onDecide: (request: IssueDecisionRequest) => void;
}) {
  const options = decisionOptions(issue);
  const [choice, setChoice] = useState<DecisionOption | undefined>(options[0]);
  const [note, setNote] = useState('');
  useEffect(() => {
    setChoice(decisionOptions(issue)[0]);
    setNote('');
  }, [issue]);

  const submit = () => {
    if (!choice) return;
    onDecide({ ...choice.request, ...(note.trim() ? { note: note.trim() } : {}) });
  };

  return (
    <div className="flex flex-col gap-3">
      {options.length > 1 ? (
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1.5 text-xs text-ink-2">Your decision</legend>
          {options.map((option) => (
            <label
              key={option.id}
              className={`flex cursor-pointer gap-2.5 rounded-[var(--radius-control)] border px-3 py-2 ${
                choice?.id === option.id ? 'border-accent bg-accent-wash/60' : 'border-rule'
              }`}
            >
              <input
                type="radio"
                name={`decision-${issue.id}`}
                checked={choice?.id === option.id}
                onChange={() => setChoice(option)}
                className="mt-0.5 accent-[var(--wh-accent)]"
              />
              <span className="flex flex-col gap-0.5">
                <span className="font-medium">{option.label}</span>
                {option.hint ? <span className="text-xs text-ink-2">{option.hint}</span> : null}
              </span>
            </label>
          ))}
        </fieldset>
      ) : options[0]?.hint ? (
        <p className="m-0 text-xs text-ink-2">{options[0].hint}</p>
      ) : null}
      <TextArea
        aria-label="Note (optional)"
        placeholder="Note (optional), e.g. confirmed with the customer"
        value={note}
        maxLength={500}
        rows={2}
        onChange={(e) => setNote(e.target.value)}
      />
      {error ? <ErrorPanel error={error} title="The decision wasn't saved" /> : null}
      <Button variant="primary" onClick={submit} disabled={!choice || pending}>
        {pending ? 'Saving…' : options.length > 1 ? 'Save decision' : (choice?.label ?? 'Save')}
      </Button>
    </div>
  );
}

function RuleDetails({ issue }: { issue: Issue }) {
  const d = issue.details;
  if (issue.ruleId === 'V-V10' && typeof d.comment === 'string') {
    return (
      <blockquote className="m-0 border-l-2 border-attention pl-3 text-ink-2">
        “{d.comment}”
      </blockquote>
    );
  }
  if (issue.ruleId === 'V-Q02' && d.kinds && typeof d.kinds === 'object') {
    return (
      <ul className="m-0 flex list-none flex-col gap-1 p-0">
        {Object.entries(d.kinds as Record<string, string[]>).map(([kind, refs]) => (
          <li key={kind} className="flex gap-2">
            <span className="text-ink-2">{kind.replace(/_/g, ' ')}</span>
            <span className="font-data">{refs.join(', ')}</span>
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

export function FindingInspector({
  issue,
  cell,
  canEdit,
  pending,
  error,
  onDecide,
  onGoto,
  onBack,
  next,
  onSelect,
}: {
  issue: Issue;
  cell: RawCell | undefined;
  canEdit: boolean;
  pending: boolean;
  error: unknown;
  onDecide: (request: IssueDecisionRequest) => void;
  onGoto: (sheet: string, ref: string) => void;
  onBack: () => void;
  next: Issue[];
  onSelect: (issue: Issue) => void;
}) {
  const severity = SEVERITY[issue.severity];
  const [changing, setChanging] = useState(false);
  useEffect(() => setChanging(false), [issue.id]);
  const decided = describeDecision(issue);
  const where = issue.location.cell ?? issue.location.range;

  return (
    <>
      <div className="flex flex-col gap-2.5 px-4 py-3.5">
        <button
          type="button"
          onClick={onBack}
          className="flex w-fit items-center gap-1 text-xs text-ink-2 hover:text-accent"
        >
          <ArrowLeft size={12} aria-hidden="true" /> All findings
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${severity.tone}`}
          >
            <severity.icon size={12} aria-hidden="true" /> {severity.label}
          </span>
          <span className="font-data text-[11px] text-ink-3">{issue.ruleId}</span>
        </div>
        <h2 className="m-0 text-[15px] font-semibold">{ruleTitle(issue.ruleId)}</h2>
        <p className="m-0 text-ink">{issue.message}</p>
        <RuleDetails issue={issue} />
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-2">
          Where:{' '}
          {where ? (
            <CellRefButton text={`${issue.location.sheet}!${where}`} onGoto={onGoto} />
          ) : (
            <span>sheet “{issue.location.sheet}”</span>
          )}
        </div>
      </div>

      {issue.location.cell ? (
        <Section title="In the file">
          <CellFacts cell={cell} refText={`${issue.location.sheet}!${issue.location.cell}`} />
        </Section>
      ) : null}

      {issue.related.length > 0 ? (
        <Section title="Related cells">
          <div className="flex flex-wrap gap-1.5">
            {issue.related.map((ref) => (
              <CellRefButton key={ref} text={ref} onGoto={onGoto} />
            ))}
          </div>
        </Section>
      ) : null}

      <Section title="Decision">
        {decided && !changing ? (
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-1.5 font-semibold text-trace">
              <Check size={14} aria-hidden="true" /> {decided}
            </span>
            {issue.decision?.note ? (
              <span className="text-ink-2">“{issue.decision.note}”</span>
            ) : null}
            {canEdit ? (
              <Button
                size="sm"
                variant="ghost"
                className="w-fit px-0"
                onClick={() => setChanging(true)}
              >
                Change decision
              </Button>
            ) : null}
          </div>
        ) : !canEdit ? (
          <span className="text-ink-2">You can view this opportunity but not change it.</span>
        ) : issue.severity === 'info' && !changing ? (
          <div className="flex flex-col gap-2">
            <span className="text-ink-2">
              Nothing to decide. This is how the value will be read.
            </span>
            <Button
              size="sm"
              className="w-fit"
              onClick={() => onDecide({ action: 'acknowledge' })}
              disabled={pending}
            >
              Mark as seen
            </Button>
          </div>
        ) : (
          <DecisionForm issue={issue} pending={pending} error={error} onDecide={onDecide} />
        )}
      </Section>

      {next.length > 0 ? (
        <Section title="Also needs you">
          <ul className="m-0 flex list-none flex-col p-0">
            {next.slice(0, 5).map((other) => (
              <li key={other.id}>
                <button
                  type="button"
                  onClick={() => onSelect(other)}
                  className="flex w-full items-baseline gap-2 rounded-md px-1.5 py-1 text-left hover:bg-canvas"
                >
                  <span className="font-data text-[11px] text-ink-3">
                    {other.location.cell ?? other.location.range ?? '—'}
                  </span>
                  <span className="truncate">{ruleTitle(other.ruleId)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}

export function FindingsList({
  issues,
  sheetOrder,
  onSelect,
  emptyText,
}: {
  issues: Issue[];
  sheetOrder: string[];
  onSelect: (issue: Issue) => void;
  emptyText: string;
}) {
  if (issues.length === 0) {
    return <p className="m-0 px-4 py-6 text-center text-ink-2">{emptyText}</p>;
  }
  const bySheet = sheetOrder
    .map((sheet) => ({ sheet, items: issues.filter((i) => i.location.sheet === sheet) }))
    .filter((group) => group.items.length > 0);
  return (
    <div className="flex flex-col">
      {bySheet.map((group) => (
        <section
          key={group.sheet}
          className="flex flex-col border-t border-rule px-2 py-2 first:border-t-0"
        >
          <h3 className="m-0 px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
            {group.sheet}
          </h3>
          <ul className="m-0 list-none p-0">
            {group.items.map((issue) => (
              <li key={issue.id}>
                <button
                  type="button"
                  onClick={() => onSelect(issue)}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-canvas"
                >
                  <span
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${
                      issue.status !== 'open'
                        ? 'bg-trace'
                        : issue.severity === 'blocking'
                          ? 'bg-critical'
                          : issue.severity === 'warning'
                            ? 'bg-attention'
                            : 'border border-ink-3'
                    }`}
                    aria-label={
                      needsYou(issue)
                        ? 'Needs you'
                        : issue.status !== 'open'
                          ? 'Decided'
                          : 'Information'
                    }
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="flex items-baseline gap-2">
                      <span className="font-medium">{ruleTitle(issue.ruleId)}</span>
                      <span className="font-data text-[11px] text-ink-3">
                        {issue.location.cell ?? issue.location.range ?? ''}
                      </span>
                    </span>
                    <span className="line-clamp-2 text-xs text-ink-2">{issue.message}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function RegionsSection({
  regions,
  canEdit,
  onToggle,
  pending,
}: {
  regions: Region[];
  canEdit: boolean;
  onToggle: (region: Region) => void;
  pending: boolean;
}) {
  return (
    <Section title="Tables found on this sheet">
      {regions.length === 0 ? (
        <span className="text-ink-2">No table was found on this sheet.</span>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {regions.map((region) => (
            <li key={region.id} className="flex items-start gap-2.5">
              <input
                type="checkbox"
                checked={region.selected}
                disabled={!canEdit || pending}
                onChange={() => onToggle(region)}
                aria-label={`Use the table ${region.range}`}
                className="mt-0.5 accent-[var(--wh-accent)]"
              />
              <span className="flex flex-col">
                <span>
                  <span className="font-data">{region.range}</span> · {LAYOUT_LABEL[region.layout]}
                </span>
                <span className="text-xs text-ink-2">
                  {region.selected ? 'Used' : 'Not used'}
                  {region.confidence ? ` · detection confidence ${region.confidence}` : ''}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function LockedRowNote() {
  return (
    <span className="flex items-center gap-1.5 text-xs text-ink-2">
      <Lock size={12} aria-hidden="true" /> Struck-through rows are hidden or confidential and are
      not used.
    </span>
  );
}
