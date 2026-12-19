import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

/** Filter / quick-amount chip. Selected = primary, unselected = tonal. */
export default function Chip({ selected = false, className, type = 'button', children, ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx(
        'press inline-flex items-center justify-center min-h-touch px-4 py-2 rounded-np-pill',
        'type-title-small whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-38',
        selected ? 'bg-primary text-on-primary' : 'bg-surface-container text-on-surface',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}
