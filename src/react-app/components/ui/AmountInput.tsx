import { InputHTMLAttributes, forwardRef } from 'react';
import { cx } from './cx';

export interface AmountInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  currency?: string;
  /** Optional supporting line, e.g. "Available 1,250,000 SYP". */
  supporting?: string;
}

/**
 * Centered amount entry (design-system 9.13): amount-display style, placeholder "0" in the outline
 * color, currency below. Presentation only: value, onChange and validation stay with the caller.
 */
const AmountInput = forwardRef<HTMLInputElement, AmountInputProps>(
  ({ currency, supporting, className, placeholder = '0', inputMode = 'decimal', ...props }, ref) => (
    <div className="flex flex-col items-center gap-1 text-center">
      <input
        ref={ref}
        dir="ltr"
        inputMode={inputMode}
        placeholder={placeholder}
        className={cx(
          'type-amount-display w-full bg-transparent text-center text-on-surface placeholder:text-outline',
          'border-0 focus:outline-none focus:border-transparent focus-visible:outline-none',
          className,
        )}
        {...props}
      />
      {currency && (
        <bdi className="type-title-medium text-on-surface-variant">{currency}</bdi>
      )}
      {supporting && <p className="type-body-medium text-on-surface-variant">{supporting}</p>}
    </div>
  ),
);

AmountInput.displayName = 'AmountInput';

export default AmountInput;
