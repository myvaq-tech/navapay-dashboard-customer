import type { HTMLAttributes, KeyboardEvent, ReactNode } from 'react';
import { cx } from './cx';

export interface CardProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /**
   * raised: card on the canvas (lowest surface + 1px hairline, no shadow).
   * tile:   tile sitting ON a raised sheet (low surface, no border).
   * ink:    the single emphasized card of a group (ink surface).
   * brand:  lime promo card (promotions only).
   */
  variant?: 'raised' | 'tile' | 'ink' | 'brand';
  /** default = 16px vertical / 20px horizontal (design system). */
  padding?: 'default' | 'none';
  children?: ReactNode;
}

const VARIANT_CLASSES = {
  raised: 'bg-surface-container-lowest text-on-surface border border-outline-variant',
  tile: 'bg-surface-container-low text-on-surface',
  ink: 'bg-ink-surface text-on-ink-surface',
  brand: 'bg-brand text-on-brand-accent',
} as const;

/** Flat card. Clickable cards (onClick) get press-scale feedback and keyboard activation. */
export default function Card({
  variant = 'raised',
  padding = 'default',
  className,
  onClick,
  onKeyDown,
  children,
  ...rest
}: CardProps) {
  const clickable = !!onClick;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    if (clickable && !event.defaultPrevented && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      event.currentTarget.click();
    }
  };

  return (
    <div
      className={cx(
        'rounded-np-md',
        VARIANT_CLASSES[variant],
        padding === 'default' && 'px-5 py-4',
        clickable && 'press cursor-pointer',
        className,
      )}
      onClick={onClick}
      onKeyDown={clickable ? handleKeyDown : onKeyDown}
      role={clickable ? 'button' : rest.role}
      tabIndex={clickable ? 0 : rest.tabIndex}
      {...rest}
    >
      {children}
    </div>
  );
}
