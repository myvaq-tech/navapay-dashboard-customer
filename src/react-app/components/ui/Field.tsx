import type { ReactNode } from 'react';
import { cx } from './cx';

/** Label above the field, supporting hint / error text below it (design-system 9.12). */
export default function Field({
  label,
  required,
  error,
  hint,
  htmlFor,
  className,
  children,
}: {
  label?: ReactNode;
  required?: boolean;
  error?: string;
  hint?: string;
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx('w-full max-w-content', className)}>
      {label && (
        <label htmlFor={htmlFor} className="mb-2 block type-body-small text-on-surface">
          {label}
          {required && <span className="ms-1 text-error">*</span>}
        </label>
      )}
      {children}
      {error && <p className="mt-1 type-body-small text-error">{error}</p>}
      {hint && !error && <p className="mt-1 type-body-small text-on-surface-variant">{hint}</p>}
    </div>
  );
}
