import { Fragment } from 'react';
import { Link } from 'react-router';
import { Icon } from './ui/Icon';

export interface Crumb {
  label: string;
  href: string;
}

/** Breadcrumb trail for the Header (DS: label-large ancestors, title-small current, mirrored chevron). */
export default function Breadcrumbs({ items }: { items: Crumb[] }) {
  if (items.length === 0) return null;
  const last = items.length - 1;

  return (
    <nav aria-label="مسار التنقل" className="min-w-0">
      <ol className="flex items-center gap-[var(--np-space-inline)] min-w-0">
        {items.map((crumb, i) => (
          <Fragment key={crumb.href}>
            {i > 0 && (
              <li aria-hidden="true" className="flex shrink-0 text-on-surface-variant">
                <Icon name="keyboard_arrow_right" size={20} />
              </li>
            )}
            <li className="min-w-0">
              {i === last ? (
                <span aria-current="page" className="block truncate type-title-small text-on-surface">
                  <bdi>{crumb.label}</bdi>
                </span>
              ) : (
                <Link
                  to={crumb.href}
                  className="block truncate type-label-large text-on-surface-variant hover:text-on-surface hover:underline underline-offset-4"
                >
                  <bdi>{crumb.label}</bdi>
                </Link>
              )}
            </li>
          </Fragment>
        ))}
      </ol>
    </nav>
  );
}
