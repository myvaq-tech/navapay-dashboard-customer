import { ReactNode, useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import CircleIconButton from './CircleIconButton';
import { cx } from './cx';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /** Small supporting line under the title. */
  description?: ReactNode;
  children: ReactNode;
  /** Pinned footer (buttons). */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Hide the close button (e.g. while a request is running). */
  hideClose?: boolean;
  /** false = scrim click and Escape do nothing (close button and footer still work). Default true. */
  dismissible?: boolean;
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-2xl',
  xl: 'sm:max-w-4xl',
};

/** Open dialogs, newest last: only the top one handles Escape / Tab (e.g. a confirm over a details dialog). */
const openStack: symbol[] = [];

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Centered dialog (radius 32) on wide screens, bottom sheet (24px top corners, drag-handle look) on
 * narrow screens. Scrim is `scrim` at 32%, no blur. Escape and scrim click close it; focus is trapped
 * and restored; the page behind does not scroll.
 */
export default function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  hideClose = false,
  dismissible = true,
  className,
}: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const dismissibleRef = useRef(dismissible);
  dismissibleRef.current = dismissible;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const token = Symbol('dialog');
    openStack.push(token);

    // Initial focus: first form control, else the panel itself.
    const firstField = panel?.querySelector<HTMLElement>('input:not([type="hidden"]),select,textarea');
    (firstField ?? panel)?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (openStack[openStack.length - 1] !== token) return;
      if (event.key === 'Escape' && dismissibleRef.current) {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      openStack.splice(openStack.indexOf(token), 1);
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-scrim/32 animate-fadeIn"
        onClick={dismissible ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        className={cx(
          'relative flex max-h-[90vh] w-full flex-col bg-surface-container-lowest text-on-surface animate-slideUp',
          'rounded-t-np-lg sm:rounded-np-xl focus:outline-none',
          SIZE_CLASSES[size],
          className,
        )}
      >
        {/* drag-handle look (bottom-sheet presentation only) */}
        <div className="flex justify-center pt-1 sm:hidden" aria-hidden="true">
          <span className="h-[5px] w-9 rounded-full bg-outline" />
        </div>

        {(title || !hideClose) && (
          <div className="flex items-start justify-between gap-4 px-4 pb-2 pt-4 sm:px-6 sm:pt-6">
            <div className="min-w-0">
              {title && (
                <h2 id={titleId} className="type-headline-small text-on-surface">
                  {title}
                </h2>
              )}
              {description && <p className="mt-1 type-body-medium text-on-surface-variant">{description}</p>}
            </div>
            {!hideClose && <CircleIconButton icon="close" label="إغلاق" onClick={onClose} />}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2 sm:px-6 sm:pb-6">{children}</div>

        {footer && <div className="flex gap-2 px-4 pb-4 sm:px-6 sm:pb-6">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
