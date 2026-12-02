/** Neutral product mark (UI_UX_GUIDELINES §13 Q-1: W&H branding to be confirmed). */
export function ProductMark({ size = 26 }: { size?: number }) {
  return (
    <span
      className="inline-flex items-center justify-center rounded-md bg-ink"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg width={size * 0.54} height={size * 0.54} viewBox="0 0 14 14">
        <rect x="1" y="7" width="2.6" height="6" fill="var(--wh-surface)" />
        <rect x="5.7" y="4" width="2.6" height="9" fill="var(--wh-surface)" />
        <rect x="10.4" y="1" width="2.6" height="12" fill="var(--wh-trace)" />
      </svg>
    </span>
  );
}
