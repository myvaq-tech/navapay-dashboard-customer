import { ReactNode, TextareaHTMLAttributes, forwardRef, useId } from 'react';
import Field from './Field';
import { fieldClasses } from './field-styles';
import { cx } from './cx';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  error?: string;
  hint?: string;
  containerClassName?: string;
}

const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, containerClassName, className, id, rows = 3, ...props }, ref) => {
    const generatedId = useId();
    const textareaId = id ?? generatedId;
    return (
      <Field label={label} required={props.required} error={error} hint={hint} htmlFor={textareaId} className={containerClassName}>
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          aria-invalid={error ? true : undefined}
          className={cx(fieldClasses(!!error), 'resize-y', className)}
          {...props}
        />
      </Field>
    );
  },
);

Textarea.displayName = 'Textarea';

export default Textarea;
