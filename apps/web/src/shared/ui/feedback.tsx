import { type ReactNode } from 'react';
import { ApiError } from '@/shared/api/api-error';

/** Content-shaped loading placeholder (UI_UX_GUIDELINES §5 "Loading"). */
export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse rounded-[var(--radius-control)] bg-surface-sunken ${className}`}
    />
  );
}

/** One sentence on what goes here and one primary action (UI_UX_GUIDELINES §5 "Empty"). */
export function EmptyState({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-panel)] border border-rule bg-surface px-6 py-12 text-center">
      <span className="text-[15px] font-semibold">{title}</span>
      {children ? <span className="max-w-[48ch] text-ink-2">{children}</span> : null}
      {action}
    </div>
  );
}

/**
 * Error shown where the problem is: what happened, the next step, and the error ID for
 * support under "Details" (UI_UX_GUIDELINES §5 "Error").
 */
export function ErrorPanel({
  error,
  title = 'Something went wrong',
  action,
}: {
  error: unknown;
  title?: string;
  action?: ReactNode;
}) {
  const message =
    error instanceof ApiError ? error.message : 'An unexpected error occurred. Try again.';
  const errorId = error instanceof ApiError ? error.problem?.errorId : undefined;
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-critical/30 bg-critical-wash px-4 py-3"
    >
      <span className="font-semibold text-critical">{title}</span>
      <span className="text-ink">{message}</span>
      {action}
      {errorId ? (
        <details className="text-xs text-ink-2">
          <summary className="cursor-pointer">Details</summary>
          Error ID <span className="font-data">{errorId}</span>
        </details>
      ) : null}
    </div>
  );
}

/** Determinate progress with an accessible value (UI_UX_GUIDELINES §11). */
export function ProgressBar({
  value,
  label,
  tone = 'accent',
}: {
  value: number | null;
  label: string;
  tone?: 'accent' | 'trace' | 'critical';
}) {
  const colour = { accent: 'bg-accent', trace: 'bg-trace', critical: 'bg-critical' }[tone];
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value ?? undefined}
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken"
    >
      {value === null ? (
        <span className={`block h-full w-1/3 animate-pulse rounded-full ${colour}`} />
      ) : (
        <span
          className={`block h-full rounded-full transition-[width] duration-200 ${colour}`}
          style={{ width: `${Math.max(2, Math.min(100, value))}%` }}
        />
      )}
    </div>
  );
}
