import type { ReactNode } from 'react';
import { cx } from './cx';

export type BadgeStatus = 'success' | 'error' | 'pending' | 'info' | 'neutral';

const STATUS_CLASSES: Record<BadgeStatus, string> = {
  success: 'bg-success-container text-on-success-container',
  error: 'bg-error-status-container text-on-error-status-container',
  pending: 'bg-pending-container text-on-pending-container',
  info: 'bg-info-container text-on-info-container',
  neutral: 'bg-surface-container text-on-surface-variant',
};

/** Status badge ("Paid", "Failed", "Pending"): radius 8, label-medium at 600. */
export function StatusBadge({
  status = 'neutral',
  children,
  className,
}: {
  status?: BadgeStatus;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-np-xs px-2 py-0.5 type-label-medium font-semibold whitespace-nowrap',
        STATUS_CLASSES[status],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Lime count badge (brand moment). Circle for one digit, grows into a pill. > 99 shows "99+". */
export function CountBadge({ count, className }: { count: number; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex items-center justify-center min-w-7 h-7 px-1.5 rounded-np-pill',
        'bg-brand text-on-brand-accent type-title-small font-semibold',
        className,
      )}
    >
      <bdi>{count > 99 ? '99+' : count}</bdi>
    </span>
  );
}

/** Small red "something new" dot (9px). Optionally ringed in the color it sits on. */
export function Dot({ ringed = false, className }: { ringed?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-block w-[9px] h-[9px] rounded-full bg-notification-dot',
        ringed && 'ring-[1.5px] ring-surface-container-lowest',
        className,
      )}
    />
  );
}
