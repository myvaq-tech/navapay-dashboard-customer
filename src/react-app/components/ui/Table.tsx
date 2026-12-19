import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from 'react';
import Card from './Card';
import { cx } from './cx';

/**
 * Flat data table: raised card, hairline row dividers, quiet header. No shadows, no uppercase /
 * letter-spacing on headers (Arabic safe). Columns align to the start side.
 */
export function DataTable({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card padding="none" className={cx('overflow-hidden', className)}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse type-body-medium text-on-surface">{children}</table>
      </div>
    </Card>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return <thead className="bg-surface-container-low">{children}</thead>;
}

export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      className={cx('px-4 py-3 text-start type-label-large whitespace-nowrap text-on-surface-variant', className)}
      {...props}
    />
  );
}

export function Tr({ className, onClick, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr
      onClick={onClick}
      className={cx(
        'border-b border-outline-variant last:border-b-0',
        onClick ? 'cursor-pointer hover:bg-surface-container-low' : 'hover:bg-surface-container-low/50',
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cx('px-4 py-3 text-start align-middle', className)} {...props} />;
}
