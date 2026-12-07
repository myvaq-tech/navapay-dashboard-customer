import type { CSSProperties } from 'react';
import { color, font, radius } from './tokens';

/**
 * Recharts colors and surfaces from design tokens (no hex). Values are `var(--np-*)` references, so
 * charts follow the light / dark theme. The design system defines no categorical chart ramp, so
 * series use the existing semantic roles: ink for the main series, `secondary` for incoming/positive,
 * and the status families for the rest.
 */
export const chart = {
  grid: color['outline-variant'],
  axis: color['on-surface-variant'],
  /** Main series (bars, lines, areas). */
  primary: color.primary,
  /** Incoming / positive series. */
  positive: color.secondary,
  pending: color.pending,
  error: color.error,
  info: color.info,
  /** Dot / segment separator that must match the card surface. */
  surface: color['surface-container-lowest'],
  /** Categorical palette for pies and multi-series bars. */
  palette: [color.primary, color.secondary, color.pending, color.info, color['on-surface-variant']],
  tick: { fill: color['on-surface-variant'], fontSize: 12 } satisfies CSSProperties & { fontSize: number },
  /** Hover band behind bars (Recharts defaults to a fixed light gray that glares in dark theme). */
  barCursor: { fill: color['surface-container'] },
  /** Hover line on area / line charts. */
  lineCursor: { stroke: color.outline, strokeWidth: 1 },
  /** Flat tooltip: raised-card surface, hairline border, no shadow. */
  tooltip: {
    backgroundColor: color['surface-container-lowest'],
    border: `1px solid ${color['outline-variant']}`,
    borderRadius: radius.md,
    boxShadow: 'none',
    color: color['on-surface'],
    fontFamily: font.body,
  } satisfies CSSProperties,
} as const;
