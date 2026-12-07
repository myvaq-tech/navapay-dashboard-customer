import { ButtonHTMLAttributes, ReactNode } from 'react';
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
      {...props}
    >
      {isLoading ? (
        <>
          <svg className="animate-spin h-5 w-5 shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" aria-hidden="true">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          جاري التحميل...
        </>
      ) : (
        <>
          {leftIcon}
          {children}
          {rightIcon}
        </>
      )}
    </button>
  );
}
