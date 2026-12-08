import plugin from 'tailwindcss/plugin';

/** @type {import('tailwindcss').Config} */

/**
 * Semantic color from a --np-* CSS variable (defined in src/react-app/styles/tokens.css).
 *
 * Opacity modifiers (bg-on-surface/12, bg-scrim/32, text-on-surface/38 ...) work in every
 * theme: the variable is resolved at runtime, so the same class follows light, dark and
 * prefers-color-scheme. Requires color-mix() (Chrome 111+, Safari 16.2+, Firefox 113+).
 */
const np = (token) => ({ opacityValue }) =>
  opacityValue === undefined
    ? `var(--np-${token})`
    : `color-mix(in srgb, var(--np-${token}) calc(${opacityValue} * 100%), transparent)`;

const npColors = Object.fromEntries(
  [
    // Material 3 roles (doc 2.2)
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
    // Status families (doc 2.3)
    'success', 'on-success', 'success-container', 'on-success-container',
    'error-status', 'on-error-status', 'error-status-container', 'on-error-status-container',
    'pending', 'on-pending', 'pending-container', 'on-pending-container',
    'info', 'on-info', 'info-container', 'on-info-container',
    // Brand and other extended colors (doc 2.4)
    'brand', 'on-brand-accent', 'brand-container', 'on-brand-container', 'on-brand',
    'notification-dot', 'ink-surface', 'on-ink-surface', 'on-ink-surface-variant',
    // Avatar tones
    'avatar-lime-bg', 'avatar-lime-fg', 'avatar-sand-bg', 'avatar-sand-fg',
    'avatar-slate-bg', 'avatar-slate-fg', 'avatar-ink-bg', 'avatar-ink-fg',
    // Payment card
    'card-face-start', 'card-face-end', 'card-glow', 'card-chip-start', 'card-chip-end',
    'card-frozen-tint', 'card-status-frozen', 'card-status-active',
  ].map((token) => [token, np(token)]),
);

/** Latin-only styles may carry tracking; every other role is letter-spacing 0 (Arabic safe). */
const typeScale = {
  'display-large': ['display', 56, 64, 600],
  'display-medium': ['display', 48, 56, 600],
  'display-small': ['display', 36, 44, 600],
  'headline-large': ['display', 30, 38, 600],
  'headline-medium': ['display', 26, 32, 600],
  'headline-small': ['display', 22, 28, 600],
  'title-large': ['display', 18, 24, 600],
  'title-medium': ['display', 16, 22, 600],
  'title-small': ['display', 14, 20, 500],
  'body-large': ['body', 16, 24, 400],
  'body-medium': ['body', 14, 20, 400],
  'body-small': ['body', 12, 18, 400],
  'label-large': ['body', 14, 20, 500],
  'label-medium': ['body', 12, 16, 500],
  'label-small': ['body', 11, 16, 500],
  'card-micro-label': ['body', 9, 12, 400],
};
const latinOnlyScale = {
  'amount-display': ['display', 64, 72, 600, '-0.03em'],
  'amount-hero': ['display', 52, 60, 600, '-0.03em'],
  currency: ['display', 22, 28, 500, '0'],
  code: ['display', 14, 20, 700, '0.25em'],
  'code-large': ['display', 26, 32, 700, '0.15em'],
  'card-number': ['mono', 22, 28, 500, '0.05em'],
  'card-number-compact': ['mono', 16, 22, 600, '0.125em'],
  'card-detail': ['mono', 16, 24, 500, '0'],
};

const typePlugin = plugin(({ addComponents }) => {
  const rule = ([family, size, lineHeight, weight, tracking = '0']) => ({
    fontFamily: `var(--np-font-${family})`,
    fontSize: `${size}px`,
    lineHeight: `${lineHeight}px`,
    fontWeight: String(weight),
    letterSpacing: tracking,
  });
  const components = {};
  for (const [name, spec] of Object.entries({ ...typeScale, ...latinOnlyScale })) {
    components[`.type-${name}`] = rule(spec);
  }
  addComponents(components);
});

export default {
  content: [
    "./index.html",
    "./src/react-app/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    // Replacement (not extension): only design-system roles exist, so any leftover legacy class
    // (gray-*, blue-*, primary-500, accent...) generates nothing and is caught by `npm run check:ds`.
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      inherit: 'inherit',
      ...npColors,
    },
    extend: {
      fontFamily: {
        sans: ['var(--np-font-body)'],
        body: ['var(--np-font-body)'],
        display: ['var(--np-font-display)'],
        mono: ['var(--np-font-mono)'],
      },
      borderRadius: {
        'np-xs': 'var(--np-radius-xs)',
        'np-sm': 'var(--np-radius-sm)',
        'np-md': 'var(--np-radius-md)',
        'np-lg': 'var(--np-radius-lg)',
        'np-xl': 'var(--np-radius-xl)',
        'np-pill': 'var(--np-radius-pill)',
        'np-card': 'var(--np-radius-card)',
      },
      // Alpha steps the design system uses (doc 2.5) that are not in Tailwind's default scale:
      // 8 (card shadow scrim, code chip), 12 (disabled fill), 32 (sheet scrim), 38 (disabled content).
      // 10, 50, 75, 95 already exist by default. Usage: bg-on-surface/12, bg-scrim/32, text-on-surface/38.
      opacity: {
        8: '0.08',
        12: '0.12',
        32: '0.32',
        38: '0.38',
      },
      minHeight: {
        touch: 'var(--np-min-touch)',
        'btn-lg': '52px',
        'btn-md': '44px',
        'btn-sm': '40px',
        'list-row': '56px',
      },
      height: {
        'nav-item': '48px',
        'nav-bar': '58px',
        'circle-button': 'var(--np-circle-button)',
      },
      width: {
        'circle-button': 'var(--np-circle-button)',
      },
      maxWidth: {
        content: 'var(--np-content-max)',
      },
      transitionTimingFunction: {
        bouncy: 'var(--np-ease-bouncy)',
      },
      transitionDuration: {
        screen: 'var(--np-dur-screen)',
        press: 'var(--np-dur-press)',
      },
      boxShadow: {
        // The ONLY shadow in the design system.
        'payment-card': 'var(--np-shadow-payment-card)',
      },
      animation: {
        'fadeIn': 'fadeIn 0.3s ease-out',
        'slideUp': 'slideUp 0.3s ease-out',
        'slideDown': 'slideDown 0.3s ease-out',
        'scaleIn': 'scaleIn 0.3s ease-out',
        'spin': 'spin 1s linear infinite',
        'shimmer': 'shimmer 1.5s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          'from': { opacity: '0' },
          'to': { opacity: '1' },
        },
        slideUp: {
          'from': { transform: 'translateY(10px)', opacity: '0' },
          'to': { transform: 'translateY(0)', opacity: '1' },
        },
        slideDown: {
          'from': { transform: 'translateY(-20px)', opacity: '0' },
          'to': { transform: 'translateY(0)', opacity: '1' },
        },
        scaleIn: {
          'from': { transform: 'scale(0.95)', opacity: '0' },
          'to': { transform: 'scale(1)', opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [typePlugin],
};
