import type { ReactNode } from 'react';
import { Link } from 'react-router';
import Card from './Card';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

/** Settings-style grouped list: optional small header, then a zero-padding raised card of rows. */
export function GroupedList({ title, children, className }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={className}>
      {title && (
        <h3 className="mb-2 ps-1 type-label-large text-on-surface-variant">{title}</h3>
      )}
      <Card padding="none" className="overflow-hidden">
        {children}
      </Card>
    </section>
  );
}

export interface ListRowProps {
  title: ReactNode;
  subtitle?: ReactNode;
  icon?: IconName;
  /** Custom trailing content; replaces the chevron. */
  trailing?: ReactNode;
  onClick?: () => void;
  to?: string;
  /** Chevron after the content. Defaults to true when the row is clickable and has no `trailing`. */
  chevron?: boolean;
  className?: string;
}

/**
 * Row of a GroupedList: min-height 56, icon square, title + subtitle, trailing.
 * The 1px divider is inset to start where the title starts and is hidden on the last row.
 * Press feedback is a highlight only (no scale).
 */
export function ListRow({ title, subtitle, icon, trailing, onClick, to, chevron, className }: ListRowProps) {
  const interactive = !!onClick || !!to;
  const showChevron = trailing === undefined && (chevron ?? interactive);

  const classes = cx(
    'relative flex w-full items-center gap-4 min-h-list-row px-4 py-2.5 text-start',
    // divider: starts where the title starts (16 padding + 32 icon square + 16 gap)
    'after:absolute after:bottom-0 after:end-0 after:h-px after:bg-outline-variant last:after:hidden',
    icon ? 'after:start-16' : 'after:start-4',
    interactive && 'cursor-pointer hover:bg-surface-container-low active:bg-surface-container',
    className,
  );

  const body = (
    <>
      {icon && (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-np-xs bg-surface-container text-on-surface">
          <Icon name={icon} size={20} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="type-body-large text-on-surface truncate">{title}</span>
        {subtitle && <span className="type-body-medium text-on-surface-variant truncate">{subtitle}</span>}
      </span>
      {trailing !== undefined && <span className="shrink-0">{trailing}</span>}
      {showChevron && <Icon name="keyboard_arrow_right" size={20} className="text-on-surface-variant" />}
    </>
  );

  if (to) {
    return (
      <Link to={to} onClick={onClick} className={classes}>
        {body}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {body}
      </button>
    );
  }
  return <div className={classes}>{body}</div>;
}
