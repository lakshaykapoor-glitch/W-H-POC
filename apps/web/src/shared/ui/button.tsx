import { type ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'accept' | 'ghost';
type Size = 'sm' | 'md' | 'lg';

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-on-accent border-accent hover:bg-accent-hover font-semibold',
  secondary: 'bg-surface text-ink border-rule hover:border-accent font-medium',
  accept: 'bg-ink text-surface border-ink font-medium',
  ghost: 'bg-transparent text-accent border-transparent font-medium',
};

const SIZES: Record<Size, string> = {
  sm: 'h-7 px-2.5 text-xs',
  md: 'h-[34px] px-3.5 text-[13px]',
  lg: 'h-10 px-4.5 text-sm',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

/** Button variants from UI_UX_GUIDELINES §7.4. One `primary` per view. */
export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] border transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  );
}
