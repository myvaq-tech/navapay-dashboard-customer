import { ReactNode, SelectHTMLAttributes, forwardRef, useId } from 'react';
import Field from './Field';
import { Icon } from './Icon';
import { fieldClasses } from './field-styles';
import { cx } from './cx';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

/** Native select in the filled-field style, with a chevron at the end side. */
const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, hint, containerClassName, className, id, children, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;
    return (
      <Field label={label} required={props.required} error={error} hint={hint} htmlFor={selectId} className={containerClassName}>
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            aria-invalid={error ? true : undefined}
            className={cx(fieldClasses(!!error), 'appearance-none pe-12', className)}
            {...props}
          >
            {children}
          </select>
          <Icon
            name="keyboard_arrow_down"
            className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-on-surface-variant"
          />
        </div>
      </Field>
    );
  },
);

Select.displayName = 'Select';

export default Select;
