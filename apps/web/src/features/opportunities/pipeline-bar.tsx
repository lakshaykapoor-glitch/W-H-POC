import { Check, Circle, CircleDot, Lock } from 'lucide-react';
import { NavLink } from 'react-router';
import { type Stage, type StageKey, type StageState } from './pipeline';

const ROUTES: Partial<Record<StageKey, string>> = { sources: 'sources', data: 'data' };

const ICON: Record<StageState, { icon: typeof Check; colour: string; label: string }> = {
  done: { icon: Check, colour: 'text-trace', label: 'Done' },
  active: { icon: CircleDot, colour: 'text-accent', label: 'In progress' },
  attention: { icon: CircleDot, colour: 'text-attention', label: 'Needs you' },
  todo: { icon: Circle, colour: 'text-ink-3', label: 'Not started' },
  unavailable: { icon: Lock, colour: 'text-ink-3', label: 'Not available yet' },
};

function StageBody({ stage, index }: { stage: Stage; index: number }) {
  const { icon: Icon, colour, label } = ICON[stage.state];
  return (
    <>
      <span className="flex items-center gap-1.5">
        <Icon size={14} strokeWidth={2} className={colour} aria-label={label} />
        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2">
          {index + 1} · {stage.label}
        </span>
      </span>
      <span
        className={`truncate text-[13px] ${stage.state === 'attention' ? 'font-semibold text-attention' : 'text-ink'}`}
      >
        {stage.detail}
      </span>
    </>
  );
}

/** Opportunity pipeline: Sources → Data → Story → Deck → Delivery (UI_UX_GUIDELINES §3). */
export function PipelineBar({ stages }: { stages: Stage[] }) {
  return (
    <nav aria-label="Opportunity stages" className="border-b border-rule bg-surface">
      <ol className="m-0 flex list-none overflow-x-auto p-0">
        {stages.map((stage, index) => {
          const route = ROUTES[stage.key];
          const base =
            'flex min-w-[150px] flex-1 flex-col gap-0.5 border-b-2 px-6 py-2.5 no-underline';
          return (
            <li key={stage.key} className="flex flex-1">
              {route && stage.state !== 'unavailable' ? (
                <NavLink
                  to={route}
                  className={({ isActive }) =>
                    `${base} ${isActive ? 'border-accent bg-canvas/60' : 'border-transparent hover:bg-canvas/60'}`
                  }
                >
                  <StageBody stage={stage} index={index} />
                </NavLink>
              ) : (
                <span
                  className={`${base} border-transparent opacity-70`}
                  title="This stage arrives in a later release"
                >
                  <StageBody stage={stage} index={index} />
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
