import { Link, useLocation } from 'react-router';
import { cx } from './ui/cx';

export interface SectionTab {
  label: string;
  path: string;
}

/**
 * Route-backed tab row shared by a group of sibling pages (e.g. Customers / Employees / Branches ...).
 * Segmented tonal track; the current page is raised on surface-container-lowest with a 1px outline-variant
 * edge (no shadow, DS 6). 48px touch targets (DS 11), scrolls sideways when it overflows.
 */
export default function SectionTabs({
  tabs,
  label,
  className,
}: {
  tabs: SectionTab[];
  /** Accessible name of the tab group, e.g. «أقسام الفواتير». */
  label: string;
  className?: string;
}) {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label={label}
      className={cx(
        'flex gap-1 bg-surface-container p-1 rounded-np-pill overflow-x-auto [scrollbar-width:none]',
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = pathname === tab.path;
        return (
          <Link
            key={tab.path}
            to={tab.path}
            aria-current={active ? 'page' : undefined}
            className={cx(
              'press inline-flex shrink-0 items-center min-h-touch px-4 rounded-np-pill whitespace-nowrap type-title-small border',
              active
                ? 'bg-surface-container-lowest text-on-surface border-outline-variant'
                : 'border-transparent text-on-surface-variant hover:text-on-surface',
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
