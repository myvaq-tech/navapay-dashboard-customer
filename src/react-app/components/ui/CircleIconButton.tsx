import type { ButtonHTMLAttributes } from 'react';
import { Link } from 'react-router';
import { Icon, type IconName } from './Icon';
import { Dot } from './Badge';
import { cx } from './cx';

export interface CircleIconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label' | 'onClick' | 'children'> {
  icon: IconName;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
  filled?: boolean;
  /** Red "something new" dot at the top-end corner. */
  dot?: boolean;
  onClick?: () => void;
  /** Render as a router link instead of a button. */
  to?: string;
}

const CIRCLE_CLASSES =
  'press relative inline-flex shrink-0 items-center justify-center w-circle-button h-circle-button rounded-full ' +
  'bg-surface-container-lowest border border-outline-variant text-on-surface disabled:opacity-38 disabled:cursor-not-allowed';

/** 40px circle button used in top bars (bell, profile, back, close, copy, theme). */
export default function CircleIconButton({
  icon,
  label,
  filled = true,
  dot = false,
  onClick,
  to,
  className,
  ...rest
}: CircleIconButtonProps) {
  const content = (
    <>
      <Icon name={icon} filled={filled} />
      {dot && <Dot ringed className="absolute top-[12%] end-[12%]" />}
    </>
  );

  if (to !== undefined) {
    return (
      <Link to={to} onClick={onClick} aria-label={label} className={cx(CIRCLE_CLASSES, className)}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" aria-label={label} onClick={onClick} className={cx(CIRCLE_CLASSES, className)} {...rest}>
      {content}
    </button>
  );
}
