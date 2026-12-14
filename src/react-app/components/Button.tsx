import { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from './ui/Icon';
import { cx } from './ui/cx';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * Design-system variants: primary (ink), secondary (tonal), danger (destructive), ghost (text).
   * `outline` is kept for existing call sites and renders as secondary (the system has no outline button).
   */
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'inverse';
  /** sm = 40px, md = 44px (default, paired actions), lg = 52px (full-width sheet/screen actions). */
  size?: 'sm' | 'md' | 'lg';
  isLoading?: boolean;
  /** Leading icon (start side). Name kept for existing call sites. */
  leftIcon?: ReactNode;
  /** Trailing icon (end side). Name kept for existing call sites. */
  rightIcon?: ReactNode;
  fullWidth?: boolean;
}

const TONAL = 'bg-surface-container text-on-surface hover:bg-surface-container-high disabled:bg-surface-container/50 disabled:text-on-surface/38';

const variantClasses = {
  primary: 'bg-primary text-on-primary hover:bg-primary/90 disabled:bg-on-surface/12 disabled:text-on-surface/38',
  secondary: TONAL,
  outline: TONAL,
  ghost: 'bg-transparent text-primary hover:bg-surface-container disabled:text-on-surface/38',
  /** Translucent tonal button for use on an ink surface (e.g. the wallet hero). */
  inverse: 'bg-on-ink-surface/10 text-on-ink-surface hover:bg-on-ink-surface/20 disabled:bg-on-ink-surface/10 disabled:text-on-ink-surface/38',
  danger: 'bg-error-container text-on-error-container hover:bg-error-container/80 disabled:bg-surface-container/50 disabled:text-on-surface/38',
};

const sizeClasses = {
  sm: 'min-h-btn-sm px-4',
  md: 'min-h-btn-md px-5',
  lg: 'min-h-btn-lg px-6',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  isLoading = false,
  leftIcon,
  rightIcon,
  fullWidth = false,
  disabled,
  className = '',
  ...props
}: ButtonProps) {
  return (
    <button
      className={cx(
        'press inline-flex items-center justify-center gap-2 rounded-np-pill type-title-medium whitespace-nowrap',
        'disabled:cursor-not-allowed',
        variantClasses[variant],
        sizeClasses[size],
        fullWidth && 'w-full',
        className,
      )}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {/* Loading keeps the button's own label (no width jump, context kept); the spinner takes the leading icon slot */}
      {isLoading ? <Icon name="progress_activity" size={20} className="animate-spin shrink-0" /> : leftIcon}
      {children}
      {rightIcon}
    </button>
  );
}
