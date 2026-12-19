import { cx } from './cx';

/**
 * Filled, borderless field (design-system 9.12). A transparent 2px border is always present so that
 * focus (2px ink border) and error (2px error border) never shift the layout.
 * Shared by Input, Select and Textarea (and available to pages that still need a raw element).
 */
export function fieldClasses(error?: boolean): string {
  return cx(
    'w-full min-h-touch rounded-np-md border-2 bg-surface-container px-4 py-3',
    'type-body-large text-on-surface placeholder:text-on-surface-variant',
    'focus:outline-none focus-visible:outline-none',
    error ? 'border-error' : 'border-transparent focus:border-on-surface',
    'disabled:bg-surface-container/50 disabled:text-on-surface/38 disabled:cursor-not-allowed',
  );
}
