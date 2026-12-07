import type { SVGProps } from 'react';
import { filled as FILLED_PATHS, outlined as OUTLINED_PATHS } from 'virtual:np-icons';
import type { IconName } from './icon-names';

export type { IconName };

/** The ONLY icons that mirror in RTL (design-system-web.md section 8). */
const MIRRORED_IN_RTL: ReadonlySet<IconName> = new Set<IconName>([
  'arrow_back',
  // Not in the doc's list only because the app has no forward arrow; it is arrow_back's counterpart
  // (Register "Next" buttons) and must point the same way as the flow in RTL.
  'arrow_forward',
  'backspace',
  'keyboard_arrow_right',
  'swap_horiz',
  'send',
]);

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name' | 'ref'> {
  name: IconName;
  /** Filled glyph (default, as in the design system). Pass `filled={false}` for the outlined variant. */
  filled?: boolean;
  /** px; default 24 (use 20 for chevrons and list-row icons). */
  size?: number;
}

/**
 * Material Symbols icon. Single color (currentColor), 24px grid, decorative unless `aria-label` is given.
 * Directional icons mirror automatically under [dir="rtl"].
 */
export function Icon({
  name,
  filled = true,
  size = 24,
  className,
  'aria-label': ariaLabel,
  ...rest
}: IconProps) {
  const path = (filled ? FILLED_PATHS : OUTLINED_PATHS)[name];
  const classes = [
    'inline-block shrink-0',
    MIRRORED_IN_RTL.has(name) ? 'np-icon-mirror' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 -960 960 960"
      width={size}
      height={size}
      fill="currentColor"
      focusable="false"
      className={classes}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
      {...rest}
    >
      <path d={path} />
    </svg>
  );
}
