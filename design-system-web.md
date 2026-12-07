# NavaPay Design System — Web (React) Handoff

This is the full NavaPay design system as it is built in the mobile app (Compose Multiplatform,
`shared/core/designsystem`), written out for the React frontend team. Every value here comes from
the app's source code; when the app and this document disagree, the app is the source of truth —
tell the mobile team.

**Units.** The app uses `dp` (sizes) and `sp` (text). On the web, **1 dp = 1 px** and **1 sp = 1 px**
(or `rem` with a 16 px root: 16 sp = 1 rem). All numbers below are already in px.

---

## 1. Design principles

- **Monochrome with one accent.** Warm off-white "paper" and charcoal "ink". A single **lime green**
  accent is reserved for brand moments: the logo mark, count badges, promo cards, the payment-card
  glow, and money coming in.
- **Flat, not shadowed.** Surfaces are separated by tone and 1 px hairline borders, not drop shadows.
  The only real shadow is on the payment card.
- **Soft, generous corners; pills for every control.** Buttons, chips, the nav bar and its indicator
  are fully rounded.
- **Hierarchy by size and weight jumps.** Big, heavy (600) headings over quiet 14–16 px body text.
  Few roles, far apart — not many close sizes.
- **Light and dark themes** are both first-class; every color is a semantic role with a light and a
  dark value.
- **Arabic / RTL first.** The app is bilingual (Arabic + English). Layouts mirror, line heights are
  generous, and no letter-spacing is applied to text that may be Arabic.

---

## 2. Color

### 2.1 Raw palette

Raw values. **Components never use these directly** — they use the semantic roles in 2.2–2.4.

| Group | Token | Hex |
|---|---|---|
| Ink (warm darks) | `ink-950` | `#0D0E0F` |
| | `ink-900` | `#111213` |
| | `ink-850` | `#1C1D1F` |
| | `ink-800` | `#232426` |
| | `ink-750` | `#2A2B2D` |
| | `ink-700` | `#2B2B2B` |
| | `ink-650` | `#303133` |
| | `ink-600` | `#3A3B3D` |
| | `ink-500` | `#4B4C4E` |
| Stone (warm mids, text) | `stone-600` | `#6F6F6A` |
| | `stone-500` | `#8A8A85` |
| | `stone-400` | `#9C9C97` |
| | `stone-300` | `#C4C4BF` |
| Paper (warm lights) | `paper-50` | `#FFFFFF` |
| | `paper-100` | `#F3F3EE` |
| | `paper-150` | `#F2F2ED` |
| | `paper-200` | `#EDEDE8` |
| | `paper-250` | `#E8E8E3` |
| | `paper-300` | `#E6E6E1` |
| | `paper-350` | `#DDDDD8` |
| | `cream` | `#F2F3EA` |
| Lime (brand) | `lime-100` | `#D4EDC7` |
| | `lime-150` | `#B9E3A4` |
| | `lime-200` | `#C6E6B6` |
| | `lime-300` | `#86D065` |
| | `lime-500` | `#78C85A` ← **the brand color** |
| | `lime-700` | `#3F8C29` |
| | `lime-800` | `#24401C` |
| | `lime-900` | `#1F3D12` |
| | `lime-950` | `#13240B` |
| Sand / Slate (avatars) | `sand-200` | `#E4E1D5` |
| | `sand-900` | `#3A372B` |
| | `slate-200` | `#D6DADA` |
| | `slate-900` | `#2C3434` |
| Red | `red-100` | `#FCE3E0` |
| | `red-300` | `#FF8A80` |
| | `red-500` | `#E5483B` |
| | `red-700` | `#C2372C` |
| | `red-950` | `#4A1E1B` |
| Amber | `amber-100` | `#FBE8C8` |
| | `amber-400` | `#F2A845` |
| | `amber-700` | `#A26A12` |
| | `amber-950` | `#4A3313` |
| Blue | `blue-100` | `#DDE9F8` |
| | `blue-300` | `#A9CBF0` |
| | `blue-700` | `#2F64A8` |
| | `blue-950` | `#17293C` |

### 2.2 Semantic roles (Material 3 color scheme)

The app uses Material 3's role names. Use them as CSS variable names (kebab-case).

| Role | Light | Dark | Where it's used |
|---|---|---|---|
| `primary` | `#2B2B2B` | `#F2F3EA` | Primary button, selected chip, active progress dot (ink on light, paper on dark) |
| `on-primary` | `#FFFFFF` | `#1C1D1F` | Text/icons on primary |
| `primary-container` | `#E8E8E3` | `#303133` | |
| `on-primary-container` | `#2B2B2B` | `#F2F3EA` | |
| `secondary` | `#3F8C29` | `#86D065` | **Positive money**: "+120,000", received-arrow icon |
| `on-secondary` | `#FFFFFF` | `#13240B` | |
| `secondary-container` | `#D4EDC7` | `#24401C` | Received-arrow circle fill; soft lime wash |
| `on-secondary-container` | `#1F3D12` | `#B9E3A4` | |
| `tertiary` | `#78C85A` | `#78C85A` | **Brand lime**: count badge, invite card, logo mark |
| `on-tertiary` | `#13240B` | `#13240B` | |
| `tertiary-container` | `#E4E1D5` | `#E4E1D5` | |
| `on-tertiary-container` | `#3A372B` | `#3A372B` | |
| `error` | `#C2372C` | `#FF8A80` | Error text, error field border, error progress dot |
| `on-error` | `#FFFFFF` | `#111213` | |
| `error-container` | `#FCE3E0` | `#4A1E1B` | Destructive button fill |
| `on-error-container` | `#C2372C` | `#FF8A80` | Destructive button label |
| `background` | `#F2F2ED` | `#111213` | **Screen canvas** |
| `on-background` | `#2B2B2B` | `#F3F3EE` | |
| `surface` | `#F2F2ED` | `#111213` | Same as background |
| `on-surface` | `#2B2B2B` | `#F3F3EE` | **Main text** |
| `surface-variant` | `#EDEDE8` | `#2A2B2D` | |
| `on-surface-variant` | `#6F6F6A` | `#9C9C97` | **Secondary text** ("Completed · 2:14 PM"), unselected nav icons, chevrons |
| `outline` | `#C4C4BF` | `#4B4C4E` | Placeholder amount "0", drag handle, inactive progress dot |
| `outline-variant` | `#E6E6E1` | `#2A2B2D` | **Hairline borders and dividers** |
| `scrim` | `#000000` | `#000000` | Base for overlays (used with alpha) |
| `inverse-surface` | `#2B2B2B` | `#F2F3EA` | |
| `inverse-on-surface` | `#F3F3EE` | `#1C1D1F` | |
| `inverse-primary` | `#F2F3EA` | `#2B2B2B` | |
| `surface-dim` | `#DDDDD8` | `#0D0E0F` | |
| `surface-bright` | `#FFFFFF` | `#303133` | |
| `surface-container-lowest` | `#FFFFFF` | `#1C1D1F` | **Raised**: cards on canvas, grouped lists, bottom sheets, floating nav bar, circle icon buttons |
| `surface-container-low` | `#F3F3EE` | `#0D0E0F` | Tiles/cards sitting **on a raised sheet** |
| `surface-container` | `#EDEDE8` | `#2A2B2D` | Tonal (secondary) buttons, unselected chips, text fields, list-row icon squares |
| `surface-container-high` | `#E8E8E3` | `#303133` | Nav-bar selected indicator, pressed state |
| `surface-container-highest` | `#DDDDD8` | `#3A3B3D` | |

**Surface layering rule:** canvas (`background`) → raised card/sheet (`surface-container-lowest`,
with a 1 px `outline-variant` border) → tile on that sheet (`surface-container-low`, no border).

### 2.3 Status colors (extended)

Fixed meaning regardless of theme. Each is a family of four: `color` (readable foreground),
`on-color`, `container` (soft pill fill) and `on-container` (pill label).

| Status | Token | Light | Dark |
|---|---|---|---|
| Success | `success` | `#3F8C29` | `#86D065` |
| | `on-success` | `#FFFFFF` | `#13240B` |
| | `success-container` | `#DDF0D2` | `#1F3A1C` |
| | `on-success-container` | `#3F8C29` | `#86D065` |
| Error | `error-status` | `#C2372C` | `#FF8A80` |
| | `on-error-status` | `#FFFFFF` | `#111213` |
| | `error-status-container` | `#FCE3E0` | `#4A1E1B` |
| | `on-error-status-container` | `#C2372C` | `#FF8A80` |
| Pending | `pending` | `#A26A12` | `#F2A845` |
| | `on-pending` | `#FFFFFF` | `#111213` |
| | `pending-container` | `#FBE8C8` | `#4A3313` |
| | `on-pending-container` | `#A26A12` | `#F2A845` |
| Info | `info` | `#2F64A8` | `#A9CBF0` |
| | `on-info` | `#FFFFFF` | `#111213` |
| | `info-container` | `#DDE9F8` | `#17293C` |
| | `on-info-container` | `#2F64A8` | `#A9CBF0` |

### 2.4 Brand and other extended colors

| Token | Light | Dark | Use |
|---|---|---|---|
| `brand` | `#78C85A` | `#78C85A` | Lime accent (same in both themes) |
| `on-brand-accent` | `#13240B` | `#13240B` | Near-black drawn on lime |
| `brand-container` | `#D4EDC7` | `#24401C` | Soft lime wash (= `secondary-container`) |
| `on-brand-container` | `#1F3D12` | `#B9E3A4` | |
| `on-brand` | `#FFFFFF` | `#FFFFFF` | Content on always-dark surfaces (card face, QR viewfinder) |
| `notification-dot` | `#E5483B` | `#E5483B` | Small red "something new" dot |
| `ink-surface` | `#2B2B2B` | `#2A2B2D` | Dark feature surface that stays dark in both themes (scratch-card promo) |
| `on-ink-surface` | `#F2F3EA` | `#F2F3EA` | Text on it |
| `on-ink-surface-variant` | `#C4C4BF` | `#C4C4BF` | Secondary text / eyebrow on it |

**Avatar tones** (same in both themes) — background / initials:

| Tone | Background | Initials |
|---|---|---|
| Lime | `#C6E6B6` | `#1F3D12` |
| Sand | `#E4E1D5` | `#3A372B` |
| Slate | `#D6DADA` | `#2C3434` |
| Ink | `#2B2B2B` | `#FFFFFF` |
| Neutral | `surface-container` | `on-surface` |

A person's tone is derived from their name (stable hash → one of Lime/Sand/Slate/Ink), so they look
the same everywhere. Neutral is for long lists where color would be noise.

**Payment card** (brand-fixed, same in both themes):

| Token | Value |
|---|---|
| `card-face-start` → `card-face-end` | `#3A3B3D` → `#1A1B1C` (vertical gradient, top → bottom) |
| `card-glow` | `#4E7A3A` at 90 % opacity, radial, centered on the top-end corner, radius 65 % of card width, fading to transparent |
| `card-chip-start` → `card-chip-end` | `#DCD1C2` → `#B5A895` (EMV chip) |
| `card-frozen-tint` | `#3A3F38` at 45 % over the face |
| `card-status-frozen` | `#FFC24B` |
| `card-status-active` / `-virtual` | `#78C85A` |
| Aspect ratio | 1.586 (ID-1) |
| Radius | 24 px |
| Shadow | 16 px elevation; ambient black 25 %, spot black 35 % |

### 2.5 Alpha / state conventions

| State | Rule |
|---|---|
| Disabled filled button | container = `on-surface` @ 12 %, label = `on-surface` @ 38 % |
| Disabled tonal button / field | container = `surface-container` @ 50 %, label = `on-surface` @ 38 % |
| Disabled icon | icon color @ 38 % |
| Icon-badge circle | icon tint @ 10 % |
| Bottom-sheet scrim | `scrim` @ 32 % |
| Card shadow (when used) | `scrim` @ 8 % |
| Floating nav bar fill | `surface-container-lowest` @ 95 % |
| Code chip on lime | black @ 8 % |
| Lime promo eyebrow | `on-brand-accent` @ 75 % |

### 2.6 CSS variables

```css
:root,
[data-theme="light"] {
  --np-primary: #2B2B2B;
  --np-on-primary: #FFFFFF;
  --np-primary-container: #E8E8E3;
  --np-on-primary-container: #2B2B2B;
  --np-secondary: #3F8C29;
  --np-on-secondary: #FFFFFF;
  --np-secondary-container: #D4EDC7;
  --np-on-secondary-container: #1F3D12;
  --np-tertiary: #78C85A;
  --np-on-tertiary: #13240B;
  --np-tertiary-container: #E4E1D5;
  --np-on-tertiary-container: #3A372B;
  --np-error: #C2372C;
  --np-on-error: #FFFFFF;
  --np-error-container: #FCE3E0;
  --np-on-error-container: #C2372C;
  --np-background: #F2F2ED;
  --np-on-background: #2B2B2B;
  --np-surface: #F2F2ED;
  --np-on-surface: #2B2B2B;
  --np-surface-variant: #EDEDE8;
  --np-on-surface-variant: #6F6F6A;
  --np-outline: #C4C4BF;
  --np-outline-variant: #E6E6E1;
  --np-scrim: #000000;
  --np-inverse-surface: #2B2B2B;
  --np-inverse-on-surface: #F3F3EE;
  --np-inverse-primary: #F2F3EA;
  --np-surface-dim: #DDDDD8;
  --np-surface-bright: #FFFFFF;
  --np-surface-container-lowest: #FFFFFF;
  --np-surface-container-low: #F3F3EE;
  --np-surface-container: #EDEDE8;
  --np-surface-container-high: #E8E8E3;
  --np-surface-container-highest: #DDDDD8;

  --np-success: #3F8C29;
  --np-on-success: #FFFFFF;
  --np-success-container: #DDF0D2;
  --np-on-success-container: #3F8C29;
  --np-error-status: #C2372C;
  --np-on-error-status: #FFFFFF;
  --np-error-status-container: #FCE3E0;
  --np-on-error-status-container: #C2372C;
  --np-pending: #A26A12;
  --np-on-pending: #FFFFFF;
  --np-pending-container: #FBE8C8;
  --np-on-pending-container: #A26A12;
  --np-info: #2F64A8;
  --np-on-info: #FFFFFF;
  --np-info-container: #DDE9F8;
  --np-on-info-container: #2F64A8;

  --np-brand: #78C85A;
  --np-on-brand-accent: #13240B;
  --np-brand-container: #D4EDC7;
  --np-on-brand-container: #1F3D12;
  --np-on-brand: #FFFFFF;
  --np-notification-dot: #E5483B;
  --np-ink-surface: #2B2B2B;
  --np-on-ink-surface: #F2F3EA;
  --np-on-ink-surface-variant: #C4C4BF;
}

[data-theme="dark"] {
  --np-primary: #F2F3EA;
  --np-on-primary: #1C1D1F;
  --np-primary-container: #303133;
  --np-on-primary-container: #F2F3EA;
  --np-secondary: #86D065;
  --np-on-secondary: #13240B;
  --np-secondary-container: #24401C;
  --np-on-secondary-container: #B9E3A4;
  --np-tertiary: #78C85A;
  --np-on-tertiary: #13240B;
  --np-tertiary-container: #E4E1D5;
  --np-on-tertiary-container: #3A372B;
  --np-error: #FF8A80;
  --np-on-error: #111213;
  --np-error-container: #4A1E1B;
  --np-on-error-container: #FF8A80;
  --np-background: #111213;
  --np-on-background: #F3F3EE;
  --np-surface: #111213;
  --np-on-surface: #F3F3EE;
  --np-surface-variant: #2A2B2D;
  --np-on-surface-variant: #9C9C97;
  --np-outline: #4B4C4E;
  --np-outline-variant: #2A2B2D;
  --np-scrim: #000000;
  --np-inverse-surface: #F2F3EA;
  --np-inverse-on-surface: #1C1D1F;
  --np-inverse-primary: #2B2B2B;
  --np-surface-dim: #0D0E0F;
  --np-surface-bright: #303133;
  --np-surface-container-lowest: #1C1D1F;
  --np-surface-container-low: #0D0E0F;
  --np-surface-container: #2A2B2D;
  --np-surface-container-high: #303133;
  --np-surface-container-highest: #3A3B3D;

  --np-success: #86D065;
  --np-on-success: #13240B;
  --np-success-container: #1F3A1C;
  --np-on-success-container: #86D065;
  --np-error-status: #FF8A80;
  --np-on-error-status: #111213;
  --np-error-status-container: #4A1E1B;
  --np-on-error-status-container: #FF8A80;
  --np-pending: #F2A845;
  --np-on-pending: #111213;
  --np-pending-container: #4A3313;
  --np-on-pending-container: #F2A845;
  --np-info: #A9CBF0;
  --np-on-info: #111213;
  --np-info-container: #17293C;
  --np-on-info-container: #A9CBF0;

  --np-brand: #78C85A;
  --np-on-brand-accent: #13240B;
  --np-brand-container: #24401C;
  --np-on-brand-container: #B9E3A4;
  --np-on-brand: #FFFFFF;
  --np-notification-dot: #E5483B;
  --np-ink-surface: #2A2B2D;
  --np-on-ink-surface: #F2F3EA;
  --np-on-ink-surface-variant: #C4C4BF;
}

/* Follow the OS when the user hasn't picked a theme. */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    /* same values as [data-theme="dark"] — share them via your build (e.g. a Sass mixin) */
  }
}

:root {
  /* Theme-independent */
  --np-avatar-lime-bg: #C6E6B6;   --np-avatar-lime-fg: #1F3D12;
  --np-avatar-sand-bg: #E4E1D5;   --np-avatar-sand-fg: #3A372B;
  --np-avatar-slate-bg: #D6DADA;  --np-avatar-slate-fg: #2C3434;
  --np-avatar-ink-bg: #2B2B2B;    --np-avatar-ink-fg: #FFFFFF;

  --np-card-face-start: #3A3B3D;
  --np-card-face-end: #1A1B1C;
  --np-card-glow: #4E7A3A;
  --np-card-chip-start: #DCD1C2;
  --np-card-chip-end: #B5A895;
  --np-card-frozen-tint: #3A3F38;
  --np-card-status-frozen: #FFC24B;
  --np-card-status-active: #78C85A;
}
```

---

## 3. Typography

### 3.1 Fonts

| Family | Used for | Weights | Source |
|---|---|---|---|
| **IBM Plex Sans** ("display") | Headings, titles, button labels, amounts, codes | 400, 500, 600, 700 | Google Fonts / `@fontsource/ibm-plex-sans` |
| **Readex Pro** ("body") | Body text, labels, badges | 300–700 (variable, `wght` 160–700) | Google Fonts / `@fontsource-variable/readex-pro` |
| Monospace | Card numbers / card details only | 500, 600 | System `ui-monospace` stack |

Platform notes:
- **Android** uses IBM Plex Sans + Readex Pro as above (the brand fonts). **The web should match
  Android.**
- **iOS** uses the system font (SF Pro / SF Arabic) for both families so it feels native. You do
  not need to replicate this, but the system stack is a good fallback.
- Readex Pro has full Arabic coverage, so body text in Arabic renders in Readex Pro. For Arabic
  headings, fall back to Readex Pro after IBM Plex Sans (Plex Sans has no Arabic glyphs).

```css
@import url("https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=Readex+Pro:wght@160..700&display=swap");

:root {
  --np-font-display: "IBM Plex Sans", "Readex Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --np-font-body: "Readex Pro", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --np-font-mono: ui-monospace, "SF Mono", "Roboto Mono", Menlo, monospace;
}
```

### 3.2 Type scale

Letter-spacing is **0** for every role in this table (deliberately — Material's default tracking
pulls joined Arabic letters apart). Line heights are ~1.2× size for headings and ~1.5× for body,
which Arabic needs.

| Role | Font | Size / Line height (px) | Weight | Used for |
|---|---|---|---|---|
| `display-large` | display | 56 / 64 | 600 | Oversized amounts |
| `display-medium` | display | 48 / 56 | 600 | |
| `display-small` | display | 36 / 44 | 600 | |
| `headline-large` | display | 30 / 38 | 600 | Screen titles ("Activity") |
| `headline-medium` | display | 26 / 32 | 600 | Section headers ("Bills", "Today"), promo headlines |
| `headline-small` | display | 22 / 28 | 600 | Bottom-sheet titles ("Withdraw") |
| `title-large` | display | 18 / 24 | 600 | Top-bar titles ("Card") |
| `title-medium` | display | 16 / 22 | 600 | Tile and row titles, **button labels**, currency under an amount |
| `title-small` | display | 14 / 20 | 500 | Chips, icon-tile labels, count-badge numbers (at 600) |
| `body-large` | body | 16 / 24 | 400 | Grouped-list row titles, text-field input |
| `body-medium` | body | 14 / 20 | 400 | Supporting text, subtitles |
| `body-small` | body | 12 / 18 | 400 | Text-field labels |
| `label-large` | body | 14 / 20 | 500 | Small section labels ("Spend"), promo eyebrows |
| `label-medium` | body | 12 / 16 | 500 | Status badges (at 600) |
| `label-small` | body | 11 / 16 | 500 | |

### 3.3 Special text styles

Used only for Latin letters and digits, so letter-spacing is allowed here.

| Style | Font | Size / LH | Weight | Letter-spacing | Used for |
|---|---|---|---|---|---|
| `amount-display` | display | 64 / 72 | 600 | −0.03em | Amount being typed on the keypad (centered) |
| `amount-hero` | display | 52 / 60 | 600 | −0.03em | Balance; amount in a money-movement sheet |
| `currency` | display | 22 / 28 | 500 | 0 | "SYP" beside a hero amount (baseline-aligned, `on-surface-variant`) |
| `code` | display | 14 / 20 | 700 | 0.25em | Referral/voucher code ("NAVA2024") |
| `code-large` | display | 26 / 32 | 700 | 0.15em | Code shown as a screen's subject |
| `card-number` | mono | 22 / 28 | 500 | 0.05em | Masked number on the payment card |
| `card-number-compact` | mono | 16 / 22 | 600 | 0.125em | Masked number on a small card picture |
| `card-detail` | mono | 16 / 24 | 500 | 0 | Revealed number / expiry / CVV in a list |
| `card-micro-label` | body | 9 / 12 | 400 | 0 | "CARD HOLDER", "MM/YY" on a small card (intentionally below the scale floor) |

### 3.4 Number formatting

- Amounts use comma thousands separators: `1,250,000`. Decimal part (if any) kept as-is.
- Default currency code: `SYP`, shown in `on-surface-variant`.
- Hidden balance shows `••••••`.
- Empty amount input shows placeholder `0` in `outline` color.

---

## 4. Shape (corner radius)

| Token | Radius | Used for |
|---|---|---|
| `radius-xs` | 8 px | Status badges ("Pending", "Paid"), list-row icon squares |
| `radius-sm` | 12 px | Small icon squares |
| `radius-md` | 18 px | **Cards, tiles, grouped lists, text fields, search field** |
| `radius-lg` | 24 px | Bottom sheets (top corners only), promo cards, the raised home sheet |
| `radius-xl` | 32 px | Modals / hero surfaces |
| `radius-pill` | 9999 px (50 %) | **All buttons, chips, the floating nav bar and its indicator, count badges, code chips** |
| `radius-card` | 24 px | The payment card |
| `radius-circle` | 50 % | Avatars, circle icon buttons, icon badges, dots |

```css
:root {
  --np-radius-xs: 8px;
  --np-radius-sm: 12px;
  --np-radius-md: 18px;
  --np-radius-lg: 24px;
  --np-radius-xl: 32px;
  --np-radius-pill: 9999px;
  --np-radius-card: 24px;
}
```

---

## 5. Spacing and sizing

### 5.1 Layout

| Token | Value | Meaning |
|---|---|---|
| `screen-padding` (compact) | 16 px horizontal, 16 px vertical | Phone-width screens |
| `screen-padding` (expanded) | 24 px horizontal, 20 px vertical | Tablet / desktop widths |
| `section-spacing` | 32 px | Between stacked sections ("Bills" → "More for you") |
| `section-header-spacing` | 12 px | Between a section header and its content |
| `item-spacing` | 12 px | Between items in a group (cards in a list, tiles in a grid) |
| `inline-spacing` | 8 px | Between side-by-side items (paired buttons, keypad chips) |
| `content-max-width` | 700 px | Max width of text fields and the floating nav bar |

Spacing in components follows a 2/4/8/12/16/20/24/32 rhythm.

### 5.2 Sizes

| Token | Value |
|---|---|
| `icon-size-sm` | 20 px |
| `icon-size` | 24 px |
| `circle-button-size` | 40 px |
| `avatar-size` | 40 px |
| `avatar-size-lg` | 56 px |
| `avatar-size-hero` | 72 px (profile header) |
| `min-touch-target` | 48 px |
| Border / divider width | 1 px |

```css
:root {
  --np-space-screen-x: 16px;
  --np-space-screen-y: 16px;
  --np-space-section: 32px;
  --np-space-section-header: 12px;
  --np-space-item: 12px;
  --np-space-inline: 8px;
  --np-icon-sm: 20px;
  --np-icon: 24px;
  --np-circle-button: 40px;
  --np-avatar: 40px;
  --np-avatar-lg: 56px;
  --np-min-touch: 48px;
  --np-content-max: 700px;
}
@media (min-width: 840px) {
  :root { --np-space-screen-x: 24px; --np-space-screen-y: 20px; }
}
```

---

## 6. Elevation

The system is **flat**. Depth comes from surface tone + a 1 px `outline-variant` border.

| Element | Treatment |
|---|---|
| Card on canvas | `surface-container-lowest` + 1 px `outline-variant` border, **no shadow** |
| Tile on a raised sheet | `surface-container-low`, no border, no shadow |
| Floating nav bar | `surface-container-lowest` @ 95 % + 1 px `outline-variant`, no shadow |
| Bottom sheet | `surface-container-lowest`, scrim `#000` @ 32 % behind it |
| Payment card | The only real shadow: ~16 px blur, black 25–35 % (e.g. `0 8px 24px rgba(0,0,0,.30)`) |

---

## 7. Motion

| Motion | Spec | CSS equivalent |
|---|---|---|
| **Screen transition** | 280 ms fade + horizontal slide of 1/6 of the width. Forward: enter from the trailing edge, exit toward the leading edge. Back: reversed. Mirrors in RTL. | `transition: opacity 280ms, transform 280ms` with `translateX(±16.67%)` |
| **Press feedback** | Every tappable card, tile, button, chip scales to **0.97** while pressed, springs back (medium-bouncy, medium stiffness). Grouped-list rows use no scale (1.0), only a ripple/highlight. | `:active { transform: scale(.97) }` + `transition: transform 200ms cubic-bezier(.34,1.56,.64,1)` |
| **Amount "pop"** | Amount grows to 1.02× when digits are entered (spring, medium-bouncy, medium-low stiffness) | `transform: scale(1.02)`, ~300 ms same bouncy curve |
| **Nav item select** | Indicator pill fades + scales in; on deselect scales to 0.5 + fades. Filled icon scales 0→1 and fades in over the outlined icon (spring, damping 0.9, stiffness 400). Icon color animates. | ~250 ms ease-out |
| **Progress dots** | Color animates between states | ~200 ms |

Respect `prefers-reduced-motion: reduce` — drop the slides and scales, keep opacity fades.

---

## 8. Iconography

- 24 × 24 px grid, filled glyphs, single color (inherits current text color).
- **Android** uses hand-authored vectors matching **Material Symbols** (filled), with `*_outlined`
  variants for unselected nav items. **iOS** uses SF Symbols. **For the web, use Material Symbols**
  (filled for selected/default, outlined for the `*Border` variants).
- Default icon size 24 px; 20 px inside list-row icon squares and for chevrons.
- **Icons that mirror in RTL** (and only these): `ArrowBack`, `Backspace`, `KeyboardArrowRight`
  (chevron), `SwapHoriz`, `Send`. Apply `transform: scaleX(-1)` under `[dir="rtl"]`.

| App name | Material Symbol (web / Android) | SF Symbol (iOS) |
|---|---|---|
| ArrowBack | `arrow_back` | `chevron.backward` |
| Home / HomeBorder | `home` / `home` (outlined) | `house.fill` / `house` |
| AttachMoney / AttachMoneyBorder | `attach_money` | `dollarsign` |
| Wallet / WalletBorder | `wallet` | `wallet.pass.fill` / `wallet.pass` |
| Person / PersonBorder | `person` | `person.fill` / `person` |
| Backspace | `backspace` | `delete.left` |
| Fingerprint | `fingerprint` | `touchid` |
| FaceId | `familiar_face_and_zone` | `faceid` |
| OpticId | `eye_tracking` | `opticid` |
| KeyboardArrowRight | `keyboard_arrow_right` | `chevron.right` |
| Notifications | `notifications` | `bell.fill` |
| Warning | `warning` | `exclamationmark.triangle.fill` |
| SwapHoriz | `swap_horiz` | `arrow.left.arrow.right` |
| SwapVert | `swap_vert` | `arrow.up.arrow.down` |
| Receipt | `receipt` | `receipt` |
| ClockBorder | `schedule` (outlined) | `clock` |
| Visibility / VisibilityOff | `visibility` / `visibility_off` | `eye` / `eye.slash` |
| Nfc | `nfc` | `wave.3.right` |
| Lock | `lock` | `lock.fill` |
| Settings | `settings` | `gearshape.fill` |
| Add | `add` | `plus` |
| BarChart | `bar_chart` | `chart.bar` |
| AccountBalance / …Border | `account_balance` | `building.columns.fill` / `building.columns` |
| ArrowDownward / ArrowUpward | `arrow_downward` / `arrow_upward` | `arrow.down` / `arrow.up` |
| Check | `check` | `checkmark` |
| QrCode | `qr_code` | `qrcode` |
| Search | `search` | `magnifyingglass` |
| CalendarToday | `calendar_today` | `calendar` |
| Mail | `mail` | `envelope.fill` |
| Chat | `chat` | `bubble.left.fill` |
| Send | `send` | `paperplane.fill` |
| Language | `language` | `globe` |
| Info | `info` | `info.circle.fill` |
| Help | `help` | `questionmark.circle.fill` |
| Inbox | `inbox` | `tray.fill` |
| Close | `close` | `xmark` |
| ContentCopy | `content_copy` | `square.on.square` |
| AcUnit (freeze) | `ac_unit` | `snowflake` |
| Tune | `tune` | `slider.horizontal.3` |
| StarBorder | `star_border` | `star` |
| Bolt (electricity) | `bolt` | `bolt` |
| WaterDrop | `water_drop` | `drop` |
| Wifi (internet) | `wifi` | `wifi` |
| Smartphone | `smartphone` | `iphone` |
| Tv | `tv` | `tv` |
| Games | `sports_esports` | `gamecontroller` |
| Redeem | `redeem` | `gift.fill` |
| Stars | `stars` | `sparkles` |

---

## 9. Components

Specs for each shared component. Names are the app's (`NP…`); build React equivalents with the
same names minus the prefix if you like (`<Button variant="primary">`, …).

### 9.1 Buttons

All buttons are **pills**, label in `title-medium` (16/22, 600), press-scale 0.97.

| Size | Height (min) | Horizontal padding | Use |
|---|---|---|---|
| Large (default) | 52 px | 24 px | Full-width sheet/screen actions ("Pay", "Withdraw") |
| Medium | 44 px | 20 px | Paired actions inside a card ("Add money" / "Withdraw") |
| Small | 40 px | 16 px | Compact inline actions |

| Variant | Background | Label | Disabled |
|---|---|---|---|
| **Primary** | `primary` | `on-primary` | bg `on-surface` @ 12 %, label `on-surface` @ 38 % |
| **Secondary** (tonal) | `surface-container` | `on-surface` | bg `surface-container` @ 50 %, label `on-surface` @ 38 % |
| **Destructive** | `error-container` | `on-error-container` | same as secondary |
| **Text** | transparent | `primary` | — |

Paired buttons sit side by side with 8 px gap, each `flex: 1`.

### 9.2 Card

- Default (on canvas): `surface-container-lowest`, 1 px `outline-variant` border, radius 18 px,
  padding 16 px vertical / 20 px horizontal, no shadow. Text `on-surface`.
- Tonal (on a raised sheet): `surface-container-low`, **no border**.
- Clickable cards get press-scale 0.97.

### 9.3 Summary tile

Full-width tonal card: title (`title-medium`) + optional one-line subtitle (`body-medium`,
`on-surface-variant`, 2 px below) + trailing element (count badge or circle icon button) with 12 px
gap. Padding: start 20, end 16, top/bottom 16. Text truncates with ellipsis.
Example: "Payment requests · Lina Haddad and Omar Nasser, 230,000 SYP" + count badge "2".

### 9.4 Icon tile

Compact tonal card for category grids (Electricity / Water / Internet): 24 px icon centered,
8 px gap, label in `title-small` centered, single line. Padding 16 px vertical / 8 px horizontal.
Laid out in rows with `flex: 1` and 12 px gap.

### 9.5 Grouped list (settings-style)

- Optional title above: small section header (`label-large` at 500, `on-surface-variant`, 4 px start
  inset), then 8 px gap.
- Container: a default Card with **zero padding**.
- **Row:** min-height 56 px, padding 10 px vertical / 16 px horizontal.
  - Optional icon square: 32 × 32 px, radius 8 px, `surface-container` fill, 20 px icon in
    `on-surface`; 16 px gap after it.
  - Title `body-large` (`on-surface`), optional subtitle `body-medium` (`on-surface-variant`),
    2 px between, single-line ellipsis.
  - Trailing: 12 px gap, then a 20 px chevron in `on-surface-variant` (mirrors in RTL) or custom.
  - Divider: 1 px `outline-variant`, **inset to start where the title starts** (iOS-style), omitted
    on the last row.
  - Press: highlight only, no scale.

### 9.6 Section header

| Style | Text style | Color | Use |
|---|---|---|---|
| Large (default) | `headline-medium` | `on-surface` | "Bills", "More for you", "Today" |
| Small | `label-large` @ 500 | `on-surface-variant`, 4 px start inset | "Spend", "Manage" above grouped lists |

Optional trailing action ("See all") with 8 px gap. Mark as a heading (`<h2>`/`role="heading"`).

### 9.7 Chip (filter / quick amount)

Pill, min-height 48 px, padding 8 px vertical / 16 px horizontal, label `title-small`, single line.
Selected: `primary` bg / `on-primary` label. Unselected: `surface-container` / `on-surface`.
Press-scale 0.97.

### 9.8 Badges

- **Status badge:** radius 8 px, padding 2 px vertical / 8 px horizontal, label `label-medium` at
  600. Colors from the status family: bg `{status}-container`, text `on-{status}-container`.
  Examples: Paid → success, Failed → error, Pending → pending.
- **Count badge:** lime pill, min 28 × 28 px (circle for 1 digit, grows into a pill),
  padding 0 6 px, `title-small` at 600, bg `brand`, text `on-brand-accent`. Counts > 99 show
  `99+`.
- **Dot:** 9 px circle, `notification-dot` red, optionally ringed (ring width = 18 % of size) in the
  color it sits on. Placed at the top-end of an icon.

### 9.9 Icon badge (transaction / notification row icon)

Circle, 44 px default; icon at 50 % of the circle (22 px). Neutral: icon `on-surface`, circle =
icon color @ 10 %. Incoming money: icon `secondary`, circle `secondary-container`.

### 9.10 Circle icon button

40 px circle, `surface-container-lowest` fill, 1 px `outline-variant` border, icon 24 px in
`on-surface`, press-scale 0.97. Optional red dot at top-end, inset 12 % of the size, ringed in the
button fill. Used for top-bar actions (bell, profile, back), close/copy/lock on the card screen,
exchange on tiles. In top bars each has 4 px horizontal margin.

### 9.11 Avatar

Circle with up to 2 initials (first letter of first + last word, uppercase). Default 40 px, large
56 px, hero 72 px. Initials style by size: ≥ 72 → `headline-medium`; ≥ 56 → `title-large`;
≥ 40 → `title-small` @ 600; smaller → `label-medium` @ 600. Tone per section 2.4.
Optional presence dot: lime, 30 % of avatar size, bottom-end, ringed in the background color.

### 9.12 Text field

- Filled, borderless: bg `surface-container`, radius 18 px, min-height 48 px, max-width 700 px,
  padding 12 px vertical / 16 px horizontal.
- Input text `body-large` in `on-surface`; placeholder and leading/trailing icons in
  `on-surface-variant`; caret `on-surface`.
- Label **above** the field (not floating), `body-small`, 8 px gap.
- Focused: 2 px border in `on-surface` (ink). Unfocused: no border. Error: border `error`.
  Disabled: bg `surface-container` @ 50 %.
- Password variant: same look with a visibility toggle (`visibility` / `visibility_off`).

### 9.13 Amount input / display

- Centered, `amount-display` (64/72, 600, −0.03em). Placeholder `0` in `outline`; typed amount in
  `on-surface`, grouped with commas.
- Currency **below** (default, `title-medium`, `on-surface-variant`, 4 px gap) or **beside**
  (8 px gap).
- Optional supporting line ("Available 1,250,000 SYP") in `body-medium`, `on-surface-variant`.
- Amount "pops" to 1.02× while it has digits (see Motion).
- **Balance (`NPAmount`)**: start-aligned, `amount-hero` + `currency` style beside it, sharing a
  baseline, 8 px gap; hidden shows `••••••`.

### 9.14 Bottom sheet (→ web: bottom sheet on mobile, centered modal on desktop)

- Surface `surface-container-lowest`, top corners 24 px, bottom corners 0.
- Drag handle: 36 × 5 px pill in `outline`.
- Scrim: black @ 32 %.
- Padding: 4 px top, 16 px sides and bottom. Content scrolls if taller than the viewport.
- Optional title: `headline-small`, `on-surface`, 16 px below it.
- On desktop, suggest a centered dialog with radius 32 px (`radius-xl`) and the same surface.

### 9.15 Promo card ("More for you")

- Radius 24 px, min-height 160 px, padding 24 px, 8 px between items.
- Eyebrow (`label-large` @ 500) over headline (`headline-medium`, 80 % width), optional content
  (code chip) 8 px below.
- **Brand variant** (invite a friend): bg `brand` lime, text `on-brand-accent`, eyebrow
  `on-brand-accent` @ 75 %, no border.
- **Ink variant** (scratch card): bg `ink-surface` (dark in both themes), text `on-ink-surface`,
  eyebrow `on-ink-surface-variant`, border 1 px `outline-variant` @ 50 %. Decorated with a
  **180 px lime circle** bleeding off the bottom-end corner (offset 40 px right and down,
  clipped by the card).
- Clickable → press-scale 0.97.
- **Code chip:** pill, black @ 8 % fill, padding 8 / 16 px, `code` style, color `on-brand-accent`.

### 9.16 Top bar

- Transparent background (content shows the canvas). Title centered, `title-large`, `on-background`.
- Start: back button (circle icon button with `arrow_back`, mirrors in RTL) and/or custom actions.
- End: notifications circle button (red dot when unread) + profile circle button.

### 9.17 Floating navigation bar (mobile web)

- A **floating pill** at the bottom, centered, max-width 700 px, margin 16 px horizontal / 12 px
  vertical from the viewport edges (plus `env(safe-area-inset-bottom)`).
- Height 58 px (48 px item + 5 px padding top and bottom). Fill `surface-container-lowest` @ 95 %
  (content scrolling under shows faintly), 1 px `outline-variant` border, **no shadow**.
- Items: 48 px tall, min-width 64 px, 10 px gap, 24 px icon, **icons only, no labels** (give each an
  `aria-label`).
- Selected item: pill indicator in `surface-container-high`, icon `on-surface`, filled icon.
  Unselected: no indicator, icon `on-surface-variant`, outlined icon. Disabled: @ 38 %.
- Page content scrolls under the bar; give the last item bottom padding equal to the bar's
  footprint so it can scroll clear.
- On desktop widths, a side rail is the natural equivalent (same colors; indicator
  `primary-container`, selected `on-primary-container`, unselected `on-surface-variant`).

### 9.18 Dot progress indicator (PIN entry)

Row of 16 px circles, 12 px gap. Filled up to the progress: `primary`; remaining: `outline`;
all `error` when the entry is wrong. Color animates.

---

## 10. RTL and Arabic

- Set `dir="rtl"` on `<html>` for Arabic and use **logical CSS properties** everywhere
  (`margin-inline-start`, `padding-inline-end`, `inset-inline-end`, `text-align: start`). Every
  "start/end" in this document means logical start/end.
- Mirrored: layout, chevrons, back arrows, swap/send/backspace icons (section 8), screen-transition
  direction, the promo circle and card glow corner (they sit at the **end** corner).
- **Never apply letter-spacing to text that may be Arabic.** Only the Latin-only styles in 3.3
  (amounts, codes, card numbers) carry tracking.
- Amounts, card numbers and codes stay in Latin digits, left-to-right (wrap them in
  `<bdi>` / `dir="ltr"` inside RTL text).

---

## 11. Accessibility

- Minimum touch target 48 × 48 px (chips, nav items, list rows meet it; pad smaller visuals).
- Disabled states use the alpha rules in 2.5 (38 % content) — never rely on color alone.
- Section headers are headings; icon-only buttons need `aria-label`s; decorative icons are
  `aria-hidden`.
- Avatars expose the person's full name as their accessible name.
- Support `prefers-reduced-motion` and `prefers-color-scheme`.

---

## 12. Tokens as TypeScript

A starting point for a typed token module (light values shown; mirror for dark, or just reference
the CSS variables).

```ts
export const font = {
  display: 'var(--np-font-display)',
  body: 'var(--np-font-body)',
  mono: 'var(--np-font-mono)',
} as const;

type TextStyle = { fontFamily: string; fontSize: number; lineHeight: number; fontWeight: number; letterSpacing?: string };

export const typography: Record<string, TextStyle> = {
  displayLarge:   { fontFamily: font.display, fontSize: 56, lineHeight: 64, fontWeight: 600 },
  displayMedium:  { fontFamily: font.display, fontSize: 48, lineHeight: 56, fontWeight: 600 },
  displaySmall:   { fontFamily: font.display, fontSize: 36, lineHeight: 44, fontWeight: 600 },
  headlineLarge:  { fontFamily: font.display, fontSize: 30, lineHeight: 38, fontWeight: 600 },
  headlineMedium: { fontFamily: font.display, fontSize: 26, lineHeight: 32, fontWeight: 600 },
  headlineSmall:  { fontFamily: font.display, fontSize: 22, lineHeight: 28, fontWeight: 600 },
  titleLarge:     { fontFamily: font.display, fontSize: 18, lineHeight: 24, fontWeight: 600 },
  titleMedium:    { fontFamily: font.display, fontSize: 16, lineHeight: 22, fontWeight: 600 },
  titleSmall:     { fontFamily: font.display, fontSize: 14, lineHeight: 20, fontWeight: 500 },
  bodyLarge:      { fontFamily: font.body,    fontSize: 16, lineHeight: 24, fontWeight: 400 },
  bodyMedium:     { fontFamily: font.body,    fontSize: 14, lineHeight: 20, fontWeight: 400 },
  bodySmall:      { fontFamily: font.body,    fontSize: 12, lineHeight: 18, fontWeight: 400 },
  labelLarge:     { fontFamily: font.body,    fontSize: 14, lineHeight: 20, fontWeight: 500 },
  labelMedium:    { fontFamily: font.body,    fontSize: 12, lineHeight: 16, fontWeight: 500 },
  labelSmall:     { fontFamily: font.body,    fontSize: 11, lineHeight: 16, fontWeight: 500 },
  // Latin-only
  amountDisplay:     { fontFamily: font.display, fontSize: 64, lineHeight: 72, fontWeight: 600, letterSpacing: '-0.03em' },
  amountHero:        { fontFamily: font.display, fontSize: 52, lineHeight: 60, fontWeight: 600, letterSpacing: '-0.03em' },
  currency:          { fontFamily: font.display, fontSize: 22, lineHeight: 28, fontWeight: 500 },
  code:              { fontFamily: font.display, fontSize: 14, lineHeight: 20, fontWeight: 700, letterSpacing: '0.25em' },
  codeLarge:         { fontFamily: font.display, fontSize: 26, lineHeight: 32, fontWeight: 700, letterSpacing: '0.15em' },
  cardNumber:        { fontFamily: font.mono,    fontSize: 22, lineHeight: 28, fontWeight: 500, letterSpacing: '0.05em' },
  cardNumberCompact: { fontFamily: font.mono,    fontSize: 16, lineHeight: 22, fontWeight: 600, letterSpacing: '0.125em' },
  cardDetail:        { fontFamily: font.mono,    fontSize: 16, lineHeight: 24, fontWeight: 500 },
  cardMicroLabel:    { fontFamily: font.body,    fontSize: 9,  lineHeight: 12, fontWeight: 400 },
};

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
```

---

*Source: `shared/src/commonMain/kotlin/com/myvaq/navapay/shared/core/designsystem` (theme/Color.kt,
Type.kt, Shape.kt, Dimen.kt, Theme.kt, animation/, component/, Icon.kt) as of 2026-11-30.*
