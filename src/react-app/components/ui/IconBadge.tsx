import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export type IconBadgeTone = 'neutral' | 'incoming' | 'success' | 'pending' | 'error' | 'info';

const TONE_CLASSES: Record<IconBadgeTone, string> = {
  neutral: 'bg-on-surface/10 text-on-surface',
  incoming: 'bg-secondary-container text-secondary',
  success: 'bg-success-container text-success',
  pending: 'bg-pending-container text-pending',
  error: 'bg-error-status-container text-error-status',
  info: 'bg-info-container text-info',
};

/** Round icon for transaction / notification rows. Icon is 50% of the circle. */
export default function IconBadge({
  icon,
  tone = 'neutral',
  size = 44,
  className,
}: {
  icon: IconName;
  tone?: IconBadgeTone;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cx('inline-flex shrink-0 items-center justify-center rounded-full', TONE_CLASSES[tone], className)}
      style={{ width: size, height: size }}
    >
      <Icon name={icon} size={Math.round(size / 2)} />
    </span>
  );
}
