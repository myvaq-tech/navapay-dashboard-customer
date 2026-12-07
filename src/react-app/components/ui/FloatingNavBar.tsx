import { Link } from 'react-router';
import { Icon, type IconName } from './Icon';
import { cx } from './cx';

export interface FloatingNavItem {
  label: string;
  icon: IconName;
  path: string;
  active: boolean;
}

/**
 * Mobile navigation: a floating pill at the bottom, centered, max 700px wide, icons only (each has an
 * aria-label). Selected item = filled icon on a surface-container-high pill; others = outlined icon.
 * Flat: 1px hairline, no shadow. `onMore` adds a trailing "more" button (opens the side rail drawer).
 */
export default function FloatingNavBar({
  items,
  onMore,
  moreLabel = 'المزيد',
}: {
  items: FloatingNavItem[];
  onMore?: () => void;
  moreLabel?: string;
}) {
  const itemClasses = (active: boolean) =>
    cx(
      'press flex h-nav-item min-w-16 flex-1 items-center justify-center rounded-np-pill',
      active ? 'bg-surface-container-high text-on-surface' : 'text-on-surface-variant',
    );

  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="fixed inset-x-0 bottom-0 z-40 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pointer-events-none lg:hidden"
    >
      <div
        className={cx(
          'pointer-events-auto mx-auto flex h-nav-bar max-w-content items-center gap-1 rounded-np-pill p-[5px]',
          'bg-surface-container-lowest/95 border border-outline-variant',
        )}
      >
        {items.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            aria-label={item.label}
            aria-current={item.active ? 'page' : undefined}
            className={itemClasses(item.active)}
          >
            <Icon name={item.icon} filled={item.active} />
          </Link>
        ))}
        {onMore && (
          <button type="button" aria-label={moreLabel} onClick={onMore} className={itemClasses(false)}>
            <Icon name="more_horiz" />
          </button>
        )}
      </div>
    </nav>
  );
}
