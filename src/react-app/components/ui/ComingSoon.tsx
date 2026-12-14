import type { ReactNode } from 'react';
import { StatusBadge } from './Badge';
import { cx } from './cx';

/**
 * Unified "coming soon" treatment. The control keeps its real label and the DS 2.5 disabled look
 * (on-surface at 38%, or opacity-38 for composite tiles); these two pieces add the visible reason.
 */

/** Neutral «قريباً» badge beside a disabled control whose label does not already say so. */
export function ComingSoonBadge({ className }: { className?: string }) {
  return (
    <StatusBadge status="neutral" className={className}>
      قريباً
    </StatusBadge>
  );
}

/** Visible one-line reason under a disabled control (not only in `title=`, which touch users never see). */
export function ComingSoonHint({
  id,
  children,
  className,
}: {
  id?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p id={id} className={cx('type-body-small text-on-surface-variant', className)}>
      {children}
    </p>
  );
}
