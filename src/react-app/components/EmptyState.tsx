import type { ComponentType } from 'react';
import Button from './Button';
import { Icon, type IconName } from './ui/Icon';

interface EmptyStateProps {
  /**
   * A Material Symbols name (preferred). A component taking `size` / `className` is still accepted so
   * existing call sites keep compiling until every page is migrated.
   */
  icon: IconName | ComponentType<{ size?: number; className?: string }>;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({
  icon: IconSource,
  title,
  description,
  actionLabel,
  onAction
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4 animate-fadeIn">
      <div className="w-20 h-20 bg-surface-container rounded-np-lg flex items-center justify-center mb-6 text-on-surface">
        {typeof IconSource === 'string' ? (
          <Icon name={IconSource} size={40} />
        ) : (
          <IconSource size={40} />
        )}
      </div>
      <h3 className="type-headline-small text-on-surface mb-3 text-center">{title}</h3>
      <p className="type-body-large text-on-surface-variant mb-6 text-center max-w-md">{description}</p>
      {actionLabel && onAction && (
        <Button onClick={onAction}>{actionLabel}</Button>
      )}
    </div>
  );
}
