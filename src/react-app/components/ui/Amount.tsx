import { cx } from './cx';

const groupFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 });

/** Latin digits with comma thousands separators ("1,250,000"). Strings are shown as given. */
function formatValue(value: number | string): string {
  return typeof value === 'number' ? groupFormatter.format(value) : value;
}

export interface AmountProps {
  /** A number is grouped with commas; a string (already formatted by the caller) is shown as is. */
  value: number | string;
  currency?: string;
  /** hero = balance (52/60), display = 64/72, inline = inherits the surrounding text style. */
  size?: 'hero' | 'display' | 'inline';
  /** 'positive' = money coming in (the only place green is used for amounts). */
  tone?: 'default' | 'positive';
  /** Hidden balance shows ••••••. */
  hidden?: boolean;
  className?: string;
}

/**
 * Amount + currency. Always Latin digits, left-to-right, isolated from the surrounding Arabic text
 * with <bdi>. Formatting only: the page still decides which number to show.
 */
export default function Amount({
  value,
  currency,
  size = 'inline',
  tone = 'default',
  hidden = false,
  className,
}: AmountProps) {
  const text = hidden ? '••••••' : formatValue(value);
  return (
    <span className={cx('inline-flex items-baseline gap-2', className)}>
      <bdi
        className={cx(
          size === 'hero' && 'type-amount-hero',
          size === 'display' && 'type-amount-display',
          tone === 'positive' ? 'text-secondary' : size !== 'inline' && 'text-on-surface',
        )}
      >
        {text}
      </bdi>
      {currency && (
        <bdi className={cx(size === 'inline' ? 'text-on-surface-variant' : 'type-currency text-on-surface-variant')}>
          {currency}
        </bdi>
      )}
    </span>
  );
}
