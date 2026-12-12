import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'bg-accent text-[color:var(--color-accent-text)] font-semibold hover:opacity-90 shadow-sm',
  secondary:
    'border border-border bg-surface-elevated text-text hover:border-muted/50 hover:bg-surface',
  danger: 'status-banner-error hover:opacity-90',
  ghost: 'text-muted hover:text-text hover:bg-surface-elevated',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={`ui-button ui-button-${variant} inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 ${VARIANT_CLASSES[variant]} ${className}`}
    />
  );
}
