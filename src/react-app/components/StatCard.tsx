import { ReactNode } from 'react';
import Card from './ui/Card';
import { Icon } from './ui/Icon';
import { cx } from './ui/cx';

interface StatCardProps {
  title: string;
  value: string | number;
  icon: ReactNode;
  change?: number;
  trend?: 'up' | 'down';
  onClick?: () => void;
  /**
   * default: raised card. `ink`: the single emphasized card of a row (ink surface).
   * `brand`: lime promo card (promotions only, never a balance or a metric).
   */
  variant?: 'default' | 'ink' | 'brand';
  /** `positive` is for money coming in. */
  tone?: 'neutral' | 'positive';
}

export default function StatCard({
  title, value, icon, change, trend, onClick,
  variant = 'default', tone = 'neutral',
}: StatCardProps) {
  const isInk = variant === 'ink';
  const isBrand = variant === 'brand';
  const onFill = isInk || isBrand;
  const isPositive = tone === 'positive';

  return (
    <Card onClick={onClick} variant={isInk ? 'ink' : isBrand ? 'brand' : 'raised'} className="p-6" padding="none">
      <div className="flex items-center justify-between gap-4">
        <div className="flex-1 min-w-0">
          <p
            className={cx(
              'type-label-large mb-1',
              isInk ? 'text-on-ink-surface-variant' : isBrand ? 'text-on-brand-accent/75' : 'text-on-surface-variant',
            )}
          >
            {title}
          </p>
          <p className={cx('type-headline-large font-numbers', !onFill && (isPositive ? 'text-secondary' : 'text-on-surface'))}>
            <bdi>{value}</bdi>
          </p>
          {change !== undefined && (
            <div
              className={cx(
                'flex items-center gap-1 mt-2 type-label-large',
                isBrand
                  ? 'text-on-brand-accent'
                  : trend === 'up'
                    ? isInk ? 'text-brand' : 'text-secondary'
                    : 'text-error',
              )}
            >
              <Icon name={trend === 'up' ? 'trending_up' : 'trending_down'} size={20} />
              <bdi>{Math.abs(change)}%</bdi>
            </div>
          )}
        </div>
        <div
          className={cx(
            'w-14 h-14 rounded-np-md flex items-center justify-center shrink-0',
            isInk
              ? 'bg-on-ink-surface/10 text-on-ink-surface'
              : isBrand
                ? 'bg-on-brand-accent/10 text-on-brand-accent'
                : isPositive
                  ? 'bg-secondary-container text-secondary'
                  : 'bg-surface-container text-on-surface',
          )}
        >
          {icon}
        </div>
      </div>
    </Card>
  );
}
