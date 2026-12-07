/**
 * NavaPay design tokens as TypeScript (design-system-web.md section 12).
 *
 * Colors are NEVER hex here: they are `var(--np-*)` references, so they follow the active theme
 * (light / dark / prefers-color-scheme). Use `color[...]` for places Tailwind classes cannot reach,
 * for example Recharts props (`stroke`, `fill`, `stopColor`, tooltip `contentStyle`).
 * The raw values live in ./tokens.css (the only file allowed to contain hex).
 */

export const font = {
  display: 'var(--np-font-display)',
  body: 'var(--np-font-body)',
  mono: 'var(--np-font-mono)',
} as const;

const colorNames = [
  'primary', 'on-primary', 'primary-container', 'on-primary-container',
  'secondary', 'on-secondary', 'secondary-container', 'on-secondary-container',
  'tertiary', 'on-tertiary', 'tertiary-container', 'on-tertiary-container',
  'error', 'on-error', 'error-container', 'on-error-container',
  'background', 'on-background', 'surface', 'on-surface',
  'surface-variant', 'on-surface-variant', 'outline', 'outline-variant', 'scrim',
  'inverse-surface', 'inverse-on-surface', 'inverse-primary',
  'surface-dim', 'surface-bright',
  'surface-container-lowest', 'surface-container-low', 'surface-container',
  'surface-container-high', 'surface-container-highest',
  'success', 'on-success', 'success-container', 'on-success-container',
  'error-status', 'on-error-status', 'error-status-container', 'on-error-status-container',
  'pending', 'on-pending', 'pending-container', 'on-pending-container',
  'info', 'on-info', 'info-container', 'on-info-container',
  'brand', 'on-brand-accent', 'brand-container', 'on-brand-container', 'on-brand',
  'notification-dot', 'ink-surface', 'on-ink-surface', 'on-ink-surface-variant',
] as const;

export type ColorToken = (typeof colorNames)[number];

/** `color['on-surface-variant']` -> `var(--np-on-surface-variant)` */
export const color = Object.fromEntries(
  colorNames.map((name) => [name, `var(--np-${name})`]),
) as Record<ColorToken, string>;

type TextStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: number;
  letterSpacing?: string;
};

export const typography = {
  displayLarge: { fontFamily: font.display, fontSize: 56, lineHeight: 64, fontWeight: 600 },
  displayMedium: { fontFamily: font.display, fontSize: 48, lineHeight: 56, fontWeight: 600 },
  displaySmall: { fontFamily: font.display, fontSize: 36, lineHeight: 44, fontWeight: 600 },
  headlineLarge: { fontFamily: font.display, fontSize: 30, lineHeight: 38, fontWeight: 600 },
  headlineMedium: { fontFamily: font.display, fontSize: 26, lineHeight: 32, fontWeight: 600 },
  headlineSmall: { fontFamily: font.display, fontSize: 22, lineHeight: 28, fontWeight: 600 },
  titleLarge: { fontFamily: font.display, fontSize: 18, lineHeight: 24, fontWeight: 600 },
  titleMedium: { fontFamily: font.display, fontSize: 16, lineHeight: 22, fontWeight: 600 },
  titleSmall: { fontFamily: font.display, fontSize: 14, lineHeight: 20, fontWeight: 500 },
  bodyLarge: { fontFamily: font.body, fontSize: 16, lineHeight: 24, fontWeight: 400 },
  bodyMedium: { fontFamily: font.body, fontSize: 14, lineHeight: 20, fontWeight: 400 },
  bodySmall: { fontFamily: font.body, fontSize: 12, lineHeight: 18, fontWeight: 400 },
  labelLarge: { fontFamily: font.body, fontSize: 14, lineHeight: 20, fontWeight: 500 },
  labelMedium: { fontFamily: font.body, fontSize: 12, lineHeight: 16, fontWeight: 500 },
  labelSmall: { fontFamily: font.body, fontSize: 11, lineHeight: 16, fontWeight: 500 },
  // Latin-only (letter-spacing allowed)
  amountDisplay: { fontFamily: font.display, fontSize: 64, lineHeight: 72, fontWeight: 600, letterSpacing: '-0.03em' },
  amountHero: { fontFamily: font.display, fontSize: 52, lineHeight: 60, fontWeight: 600, letterSpacing: '-0.03em' },
  currency: { fontFamily: font.display, fontSize: 22, lineHeight: 28, fontWeight: 500 },
  code: { fontFamily: font.display, fontSize: 14, lineHeight: 20, fontWeight: 700, letterSpacing: '0.25em' },
  codeLarge: { fontFamily: font.display, fontSize: 26, lineHeight: 32, fontWeight: 700, letterSpacing: '0.15em' },
  cardNumber: { fontFamily: font.mono, fontSize: 22, lineHeight: 28, fontWeight: 500, letterSpacing: '0.05em' },
  cardNumberCompact: { fontFamily: font.mono, fontSize: 16, lineHeight: 22, fontWeight: 600, letterSpacing: '0.125em' },
  cardDetail: { fontFamily: font.mono, fontSize: 16, lineHeight: 24, fontWeight: 500 },
  cardMicroLabel: { fontFamily: font.body, fontSize: 9, lineHeight: 12, fontWeight: 400 },
} satisfies Record<string, TextStyle>;

export const radius = { xs: 8, sm: 12, md: 18, lg: 24, xl: 32, pill: 9999, card: 24 } as const;

export const space = {
  screenX: 16, screenXExpanded: 24, screenY: 16, screenYExpanded: 20,
  section: 32, sectionHeader: 12, item: 12, inline: 8,
} as const;

export const size = {
  iconSm: 20, icon: 24, circleButton: 40,
  avatar: 40, avatarLg: 56, avatarHero: 72,
  minTouch: 48, contentMax: 700,
  buttonLarge: 52, buttonMedium: 44, buttonSmall: 40,
  listRowMin: 56, navItem: 48, navBar: 58,
} as const;

export const motion = {
  screenMs: 280,
  pressScale: 0.97,
  amountPopScale: 1.02,
  bouncy: 'cubic-bezier(.34,1.56,.64,1)',
} as const;
