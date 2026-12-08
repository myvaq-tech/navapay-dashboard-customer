import { InputHTMLAttributes, forwardRef, ReactNode, useId, useState } from 'react';
import Field from './ui/Field';
import { Icon } from './ui/Icon';
import { fieldClasses } from './ui/field-styles';
import { cx } from './ui/cx';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  error?: string;
  hint?: string;
  /** Icon at the start side of the field (kept name: it sat on the visual right in RTL). */
  leftIcon?: ReactNode;
  /** Icon at the end side of the field. */
  rightIcon?: ReactNode;
  containerClassName?: string;
}

const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftIcon, rightIcon, type = 'text', containerClassName = '', className = '', id, ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false);
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const isPassword = type === 'password';
    const inputType = isPassword && showPassword ? 'text' : type;

    return (
      <Field
        label={label}
        required={props.required}
        error={error}
        hint={hint}
        htmlFor={inputId}
        className={containerClassName}
      >
        <div className="relative">
          {leftIcon && (
            <div className="pointer-events-none absolute start-4 top-1/2 -translate-y-1/2 text-on-surface-variant">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            type={inputType}
            aria-invalid={error ? true : undefined}
            className={cx(
              fieldClasses(!!error),
              !!leftIcon && 'ps-12',
              !!(rightIcon || isPassword) && 'pe-12',
              className,
            )}
            {...props}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
              className="absolute end-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-on-surface-variant hover:bg-on-surface/10"
            >
              <Icon name={showPassword ? 'visibility_off' : 'visibility'} size={20} />
            </button>
          )}
          {rightIcon && !isPassword && (
            <div className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-on-surface-variant">
              {rightIcon}
            </div>
          )}
        </div>
      </Field>
    );
  }
);

Input.displayName = 'Input';

export default Input;
