import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'bg-accent text-bg font-semibold hover:opacity-90',
  secondary: 'border border-border bg-surface-elevated text-text hover:border-muted/50',
  danger: 'border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25',
  ghost: 'text-muted hover:text-text hover:bg-surface-elevated',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
}

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm transition-colors disabled:opacity-40 cursor-pointer ${VARIANT_CLASSES[variant]} ${className}`}
    />
  );
}
