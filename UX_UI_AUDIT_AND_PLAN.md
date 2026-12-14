# UX_UI_AUDIT_AND_PLAN.md — NavaPay Merchant Dashboard

## Context

**Why this audit.** You asked for a read-only audit of the whole React frontend (`src/react-app`), checked against the NavaPay design system (`design-system-web.md`, the "DS"). It covers four known problems:

1. The sidebar stops halfway down the page.
2. Sub-pages are dead ends.
3. Raw emojis are used as icons.
4. UX friction in general.

**What it produces.** One actionable plan.

**Constraints.**
- Every existing element and feature stays.
- No git operations.
- No backend or API changes.
- Every change cites a DS token or rule.

**Plan mode.** Plan mode only allows writing this file. The **first execution step after approval** is therefore to copy this document, unchanged, to `UX_UI_AUDIT_AND_PLAN.md` at the project root. No application code changes until you approve each phase.

> **Scope revision (2026-12-12):** You set a strictly surgical, zero-regression scope.
> - §2 is the complete audit and is kept as the record of findings.
> - **Only the items listed in §3 "Approved execution scope" will be implemented.** Every other item in §2 is **deferred**: documented, not executed.
> - Where an approved item's text in §2 mentions `PageHeader`, stripping header cards, or renaming labels, §3's overrides win.

**How it was built.**
- Every route in `App.tsx` was read, along with every page, every shared component and the token files (`styles/tokens.css`, `tailwind.config.js`, `index.css`).
- Repo-wide greps checked emojis, raw type utilities and palette, shadow and radius violations.

**Good news: the token layer is already correct.**
- `tailwind.config.js` replaces the colour palette with DS roles only.
- `tokens.css` mirrors DS §2.6 exactly.
- `scripts/check-design-system.mjs` blocks hex values, shadows, legacy radii and physical left/right.

**Most problems sit above the token layer.** They are layout, navigation, raw glyphs, about 1,300 raw `text-*`/`font-*` utilities that bypass the DS type scale, and shared components that exist but are not used.

**Conventions.**
- "start/end" are logical (RTL).
- Paths are relative to `src/react-app/`.
- Line numbers are approximate (working tree as of 2026-12-12).

---

## 1. Audit scope and route inventory

### 1.1 Routes (`App.tsx`, basename `/merchant`)

| Route | Page | Layout | Reached from (inbound) |
|---|---|---|---|
| `/login` | Login | none | redirect, Register/LoginPin/ForgotPassword links |
| `/login/pin` | LoginPin | none | Login |
| `/register` | Register | none | Login "سجل الآن" |
| `/forgot-password` | ForgotPassword | none | **no inbound link (orphaned)** |
| `/pos/customer-display` | CustomerDisplay | none | `window.open` from POS |
| `/` | Dashboard | Main | Sidebar, FloatingNavBar |
| `/pos` | POS (+ in-state sub-screens Unified / QRScan / Phone) | Main | Sidebar, FloatingNavBar, Dashboard |
| `/pos/success` | POSSuccess | Main | POS (navigate with state) |
| `/pos/history` | POSHistory | Main | POS header icon |
| `/invoices` | Invoices | Main | Sidebar, FloatingNavBar, Dashboard |
| `/invoices/create`, `/invoices/:id/edit` | CreateInvoice | Main | Invoices, InvoiceDetails |
| `/invoices/:id` | InvoiceDetails | Main | Invoices rows |
| `/invoices/recurring`, `/invoices/recurring/:id` | RecurringInvoices | Main | Invoices sub-tab only |
| `/invoices/payment-links` | PaymentLinks | Main | Invoices sub-tab only |
| `/wallet` | Wallet | Main | Sidebar, FloatingNavBar, Dashboard |
| `/wallet/history` | WalletHistory | Main | Wallet "عرض الكل" |
| `/notifications` | Notifications | Main | Header bell dropdown only |
| `/transactions`, `/transactions/:id` | Transactions (+ detail dialog) | Main | Sidebar, POS, POSHistory, Dashboard |
| `/reports` | Reports | Main | Sidebar |
| `/reports/sales`, `/daily`, `/monthly`, `/yearly`, `/employees`, `/branches` | Sales/Daily/Monthly/Yearly/Employee/BranchReport | Main | Reports tiles, Dashboard |
| `/customers`, `/customers/:id` | Customers, CustomerDetails | Main | Sidebar, Dashboard |
| `/employees`, `/employees/:id` | Employees, EmployeeDetails | Main | **Customers sub-tab (Enterprise) and BranchDetails only** |
| `/payroll`, `/payroll/:id` | Payroll, PayrollDetails | Main | **Customers sub-tab and Dashboard "تحويل" only** |
| `/branches`, `/branches/:id` | Branches, BranchDetails | Main | **Customers sub-tab only** |
| `/developers` | Developers | Main | **Customers sub-tab only** |
| `/settings` (`?tab=profile/store/security/notifications/billing/receipt`) | Settings | Main | Sidebar, Header user menu, Sidebar "ترقية" |
| `/reminders`, `/categories`, `/activity` | Reminders, TransactionCategories, ActivityLog | Main | Sidebar |
| *(none)* | `pages/Home.tsx` | — | Not routed (left untouched) |
| `*` | — | — | **No catch-all route.** Unknown URLs (e.g. POS "QR ثابت" → `/pos/qr`) render a blank page |

### 1.2 Layouts and chrome

- `components/MainLayout.tsx`
- `Sidebar.tsx`
- `Header.tsx`
- `ui/FloatingNavBar.tsx`
- `BackButton.tsx`
- `contexts/ToastContext.tsx`
- `PageLoader.tsx`
- `LoadingOverlay.tsx`

### 1.3 Shared components inspected

| Group | Components |
|---|---|
| `components/ui/` | `Amount`, `AmountInput`, `Avatar`, `Badge` (StatusBadge, CountBadge, Dot), `Card`, `Chip`, `CircleIconButton`, `Dialog`, `Field`, `FloatingNavBar`, `GroupedList`, `Icon` + `icon-names.ts`, `IconBadge`, `Select`, `Table`, `Textarea`, `ThemeToggle`, `bidi`, `cx`, `field-styles` |
| `components/` | `Button`, `Input`, `EmptyState`, `StatCard`, `LoadingSpinner` (+ Skeleton*) |
| Modals | `AddBranchModal`, `AddCustomerModal`, `AddEmployeeModal`, `CreateBulkTransferModal`, `BulkAdjustDialog`, `BulkImportPanel` |
| Styles and tooling | `styles/tokens.css`, `styles/tokens.ts`, `styles/chart.ts`, `index.css`, `tailwind.config.js`, `index.html`, `scripts/check-design-system.mjs` |

### 1.4 Repo-wide metrics

| Check | Result |
|---|---|
| Raw `text-xs…7xl` / `font-bold\|semibold\|medium` | **1,305 uses in 41 files.** Not caught by `check:ds`. |
| Raw emoji and glyph icons | 🔄 🔒 🔗 🎉 💰 💸 ↩️ ⚠️ ⏰ ❌, about 40 × `✓`/`✗`/`✕`, arrows `↓ ↑ → ↩ ←`, `−` |
| Default palette, shadows, `tracking-*`, legacy radius, physical left/right | **0** (already enforced) |
| Shared component adoption | `StatusBadge` used in 3 files. `DataTable` in 2. `Avatar` only in Header. Everywhere else they are hand-rolled. |

---

## 2. Findings and change plan

Each item lists:
- **Location**
- **Current**
- **Change** (with the DS token or rule it applies)
- **Preserved**

Priorities:
- **Critical** — broken layout or navigation, hidden content, an irreversible action without confirmation.
- **High** — confusion or dead ends, DS violations visible on every page.
- **Medium** — consistency.
- **Low** — polish.

### New shared building blocks (derived strictly from DS tokens)

Sections A–D reference these.

| Name | File (new) | Spec |
|---|---|---|
| `PageHeader` | `components/PageHeader.tsx` | `<h1>` in `type-headline-large text-on-surface` (DS 3.2 "Screen titles"). Optional subtitle in `type-body-medium text-on-surface-variant`. Actions slot at the end with `gap-[var(--np-space-inline)]` (8px, DS 5.1). `flex flex-col md:flex-row md:items-center md:justify-between gap-3`. Optional `breadcrumbs` and `tabs` slots. **No card wrapper**: the title sits on the canvas (DS 9.16 top bar is transparent). |
| `Breadcrumbs` | `components/Breadcrumbs.tsx` | `<nav aria-label="مسار التنقل"><ol>`. Ancestor links in `type-label-large text-on-surface-variant hover:text-on-surface`. Current page in `type-title-small text-on-surface` with `aria-current="page"`. Separator: `<Icon name="keyboard_arrow_right" size={20}>`, which mirrors in RTL (DS 8), in `text-on-surface-variant`, `aria-hidden`. Labels truncate with ellipsis, 8px inline gap. Entity labels (invoice number) wrapped in `<bdi>` (DS 10). |
| `routeMeta` | `navigation/routes.ts` | Single map: path pattern → `{ label, icon, parent }`. It drives Sidebar items, Header back target, breadcrumbs and the active section. It replaces the three hard-coded lists in `Sidebar.tsx:13`, `MainLayout.tsx:13` and `Header.tsx:79`. |
| `SectionTabs` | `components/SectionTabs.tsx` | Route-backed tab row built from `ui/Chip`: pill, min-height 48px, `type-title-small`. Selected is `primary`/`on-primary`; unselected is `surface-container`/`on-surface` (DS 9.7). `role="tablist"`, `aria-current="page"`. Horizontal scroll on overflow (`overflow-x-auto`, no wrap). |
| `ComingSoon` treatment | `components/ui/ComingSoon.tsx` (badge + helper) | Control keeps its real label and gets DS 2.5 disabled alpha (filled: `bg-on-surface/12 text-on-surface/38`; tonal: `bg-surface-container/50 text-on-surface/38`). Next to it: `StatusBadge status="neutral"` "قريباً" (DS 9.8). Below it: a visible hint in `type-body-small text-on-surface-variant` linked with `aria-describedby`. Never `title=` only, never `opacity-50`. |
| `Banner` | `components/ui/Banner.tsx` | Inline alert. Status family container/on-container (DS 2.3: `error-status-container`/`on-error-status-container`, `pending-*`, `info-*`, `success-*`), `rounded-np-md`, `px-4 py-3`, a 24px leading Icon (`error`/`warning`/`info`/`check_circle`), `type-body-medium`, optional trailing "إعادة المحاولة" `Button variant="ghost" size="sm"`, `role="alert"`. |
| `ConfirmDialog` | `components/ui/ConfirmDialog.tsx` | Wraps `ui/Dialog size="sm"`. Footer `[إلغاء (secondary)] [confirm (danger or primary)]`, `isLoading`, `dismissible={!loading}`. Replaces `window.confirm`/`alert`. |
| `EnterpriseUpsell` | `components/EnterpriseUpsell.tsx` | One upsell screen: `PageHeader` h1, `IconBadge icon="workspace_premium"`, feature list as `GroupedList` rows with `<Icon name="check" size={20}>`, CTA `Button` primary to `/settings?tab=billing` with the ComingSoon treatment where upgrade is unavailable. |

---

### Section A: Global layout and sidebar architecture

#### [UX-A01] Critical: Sidebar stops below the plan badge and scrolls away with the page

- **Location:** `components/Sidebar.tsx:52-60` (`<aside>` classes); `components/MainLayout.tsx:30`.

- **Current:**
  - The `<aside>` is `fixed inset-y-0 … h-full … lg:static`.
  - At `lg` and up it becomes a static flex child of `div.min-h-screen.flex`. Its `h-full` (height: 100%) resolves against a parent that only has `min-height`, so it is indefinite.
  - An explicit percentage height disables `align-self: stretch`. The aside therefore collapses to its content height and ends right under the "Enterprise/POS" tile, with bare canvas below.
  - Because it is `static`, the entire rail scrolls out of view on long pages, while the Header (`sticky top-0`) stays. That is the inconsistent sticky behaviour.

- **Change:**
  - Desktop: replace `h-full … lg:static` with `lg:sticky lg:top-0 lg:h-dvh lg:self-start lg:shrink-0`.
  - Mobile drawer: keep `fixed inset-y-0` with `h-dvh` (fallback `h-screen`).
  - The rail is then exactly viewport-high at every scroll position and pinned. Its existing internal `nav.flex-1.overflow-y-auto` (line 77) scrolls the item list when the viewport is short, and the footer tile stays at the bottom.
  - The rail keeps `bg-surface-container-lowest` + `border-e border-outline-variant`, the DS 9.17 rail on the 2.2 layering rule ("raised" surface + 1px hairline, no shadow).

- **Preserved:** Logo mark, store name, all 11 nav items, close button, mobile drawer and scrim, plan tile with "ترقية" link, theme colours, RTL slide direction.

#### [UX-A02] High: Header and rail heights are not aligned; there is no top-bar hairline

- **Location:** `Header.tsx:99-100`; `Sidebar.tsx:63`.

- **Current:**
  - The Header is `py-2.5` (variable height, about 60px).
  - The rail's logo block is `p-5` + store name (about 100px), so their bottom borders do not line up.
  - The Header has no separation from content when scrolled. Content slides under a same-tone bar with no edge.

- **Change:**
  - Give the Header a fixed `min-h-[64px]` (8px grid; holds a 40px circle button + 2 × 12px).
  - Add `border-b border-outline-variant` once the page is scrolled (a scroll listener toggles a `data-scrolled` attribute). This uses DS 6's "tone + 1px outline-variant" depth rule instead of shadow.
  - Set the rail logo block to the same 64px height (`h-16 px-5 flex items-center`) and move the store name into a second row below that border (`px-5 py-3 type-label-large`).

- **Preserved:** All Header controls (theme toggle, bell + dropdown, user menu, menu button); logo and store name content.

#### [UX-A03] High: Double page gutters and a second canvas tone on many pages

- **Location:** `MainLayout.tsx:37` already pads with `--np-space-screen-x/y`. Pages add `mx-4 md:mx-6 mt-4 p-6` and wrap themselves in `bg-surface-container-low`, e.g.:
  - `Reports.tsx:164-171`
  - `SalesReport.tsx:122-124,165`
  - Invoices, POSHistory, WalletHistory and Notifications header cards
  - `Notifications.tsx:144` `max-w-4xl mx-auto`

- **Current:**
  - Gutters reach 32–48px on some pages and 16–24px on others.
  - Some pages sit on `surface-container-low` (a different tone from `background`), so the canvas colour changes between pages.

- **Change:**
  - Pages render directly in `<main>`: remove the per-page outer margins and wrappers and use `space-y-[var(--np-space-section)]` (32px, DS 5.1) between sections.
  - Canvas is always `background` (DS 2.2 "Screen canvas").
  - Content cards follow the layering rule: card = `Card variant="raised"`; tile on a card = `variant="tile"`.

- **Preserved:** Every section, card and control on those pages. Only wrapper spacing and background classes change.

#### [UX-A04] High: Three hard-coded navigation lists drift apart

- **Location:** `Sidebar.tsx:13-25`, `MainLayout.tsx:13-18`, `Header.tsx:79-83`.

- **Current:**
  - The sidebar has 11 items.
  - The Header's "top-level" set has 16 paths, including 5 that are in no menu: `/employees`, `/branches`, `/payroll`, `/developers`, `/notifications`.
  - The floating bar has 4 items.

- **Change:** Introduce `navigation/routes.ts` (`routeMeta`, see the building blocks above). Sidebar, FloatingNavBar, Header back button and Breadcrumbs all read from it.

- **Preserved:** Every current label, icon and path, and the bottom-bar selection of 4.

#### [UX-A05] Medium: Mobile bottom padding is a magic number

- **Location:** `MainLayout.tsx:37` `pb-[calc(58px+2rem+env(safe-area-inset-bottom))]`.

- **Change:** Use the DS 9.17 footprint: `pb-[calc(var(--np-nav-bar,58px)+var(--np-space-item)*2+env(safe-area-inset-bottom))]`, i.e. 58px bar + 12px margin, per DS ("give the last item bottom padding equal to the bar's footprint"). Add `--np-nav-bar: 58px` in `tokens.css` next to the existing size tokens.

- **Preserved:** Same visual result; FloatingNavBar unchanged.

#### [UX-A06] Medium: No catch-all route; unknown URLs render blank

- **Location:** `App.tsx:75-115`.

- **Change:** Add `<Route path="*">` inside the protected layout rendering `EmptyState icon="search" title="الصفحة غير موجودة"` with action "العودة للرئيسية" (DS 9 `EmptyState` + primary Button).

- **Preserved:** All existing routes. This only adds a fallback.

#### [UX-A07] Low: Branding metadata is a template leftover

- **Location:** `index.html:6-39`.

- **Current:** `og:*`/`twitter:*` meta, favicon and apple-touch-icon point at `static.getmocha.com` and "Mocha".

- **Change:** Point them at NavaPay assets (lime `brand` logo mark, DS 2.4). This is frontend-only and needs the brand assets from the mobile team.

- **Preserved:** Title, fonts, theme pre-paint script.

---

### Section B: Navigation flows, back controls and breadcrumbs

#### [UX-B01] Critical: Fixed `BackButton` overlaps the Header's bell and avatar, and duplicates its back button

- **Location:** `components/BackButton.tsx:27` (`fixed top-4 end-4 z-50`). Rendered inside MainLayout by:
  - CreateInvoice:190
  - InvoiceDetails:232
  - RecurringInvoices:595
  - POS:126
  - POSSuccess:65
  - POSHistory:172
  - CustomerDetails:212
  - EmployeeDetails:155
  - PayrollDetails:405
  - BranchDetails:204

- **Current:**
  - In RTL, `end` is the left edge, where the Header's ThemeToggle, bell and avatar sit (`Header.tsx:116`). The z-50 pill covers them.
  - The Header also renders its own "رجوع". Users see two back controls that sometimes disagree: on `/invoices/:id/edit` the Header goes to `/invoices/:id` and BackButton goes to `/invoices`.
  - On `/pos` (top level) the pill appears with "الرئيسية" and covers the header controls.

- **Change:**
  - **One back control per screen, located in the Header start slot** (DS 9.16: "Start: back button (circle icon button with `arrow_back`, mirrors in RTL)").
  - `Header` reads `routeMeta` to get the parent route and label.
  - It renders `CircleIconButton icon="arrow_back" label={"رجوع إلى " + parentLabel}`, followed by `Breadcrumbs` (UX-B02).
  - Inside MainLayout pages, `BackButton` is no longer rendered as a fixed overlay. Its destination and label move into `routeMeta` (the same targets: `/invoices`, `/customers`, `/employees`, `/payroll`, `/branches`, `/pos`, `/invoices/recurring`), so the same back action still exists, in the Header.
  - `BackButton` itself remains for the layout-less pages (auth, CustomerDisplay). There it is rendered inline at the top of the card (not `fixed`), as a `CircleIconButton` + label, so it never overlaps content.

- **Preserved:** Every back destination currently offered, the Header's back behaviour and all Header controls. On top-level pages (e.g. `/pos`) the "الرئيسية" target stays reachable through the breadcrumb root and the sidebar.

#### [UX-B02] High: No breadcrumbs anywhere; users lose their place on nested pages

- **Location:** `Header.tsx` start section; all nested routes (`/invoices/*`, `/pos/*`, `/wallet/history`, `/reports/*`, `/customers/:id`, `/employees/:id`, `/payroll/:id`, `/branches/:id`, `/transactions/:id`).

- **Current:**
  - The Header shows only "رجوع" (text hidden below `sm`).
  - Detail pages show only an entity number as `h1` (e.g. InvoiceDetails `INV-…`), with no parent context.

- **Change:**
  - Render `Breadcrumbs` (spec above) in the Header start slot after the back circle button, from `md` up.
  - Below `md`, show only the immediate parent label as the back button's visible text (`type-title-small`), so the trail does not crowd the 375px top bar.
  - Detail pages pass their entity label (invoice number, customer name) via a small `useBreadcrumbLabel(label)` context hook.
  - Examples:
    - `الفواتير › الفواتير الدورية`
    - `الفواتير › INV-1042 › تعديل`
    - `التقارير › تقرير المبيعات`
    - `العملاء › الموظفين › أحمد`

- **Preserved:** Header layout and controls; page titles unchanged.

#### [UX-B03] Critical: Employees, Branches, Payroll and Developers are hidden and become dead ends

- **Location:**
  - `Customers.tsx:17-22,177-193` (the only sub-tab bar)
  - `Sidebar.tsx:13-38`
  - `Header.tsx:82`
  - `Dashboard.tsx:87`

- **Current:**
  - These four sections are reachable only through a sub-tab bar on the Customers page (Enterprise only) and one Dashboard quick action labelled "تحويل".
  - On arrival there is no sub-tab bar, no sidebar highlight (`isActive` matches nothing) and no Header back button (they are listed as top-level). The user is stranded.

- **Change:**
  - Extract the Customers sub-tabs into `SectionTabs` (DS 9.7 chips) and render it via `PageHeader tabs` on all five pages: Customers, Employees, Branches, Payroll, Developers.
  - In `routeMeta`, give `/employees*`, `/branches*`, `/payroll*` and `/developers` `section: '/customers'`, so the sidebar "العملاء" item shows its active state (`bg-primary-container text-on-primary-container`, filled icon; DS 9.17 rail).
  - Breadcrumbs show `العملاء › الموظفين` (B02).
  - **Decision for you (§4):** optionally also add these four as sidebar items under a "الأعمال" group for Enterprise users. This only adds entries.

- **Preserved:** The existing sub-tab set and its Enterprise gating, and every page.

#### [UX-B04] High: Invoice sub-sections (Recurring, Payment links) cannot be switched between

- **Location:** `Invoices.tsx:16-20,221-235` (sub-tabs exist only here); `RecurringInvoices.tsx:138-162`; `PaymentLinks.tsx:68-76`.

- **Current:**
  - "كل الفواتير / الدورية / روابط الدفع" are real routes, but the segmented bar renders only on `/invoices`.
  - From Recurring or Payment links the only way out is the Header's text "رجوع". This is exactly the reported dead end.
  - Tab items are `px-4 py-2 text-sm`, under the 48px target.

- **Change:**
  - Render the same `SectionTabs` (from `routeMeta` children of `/invoices`) in the `PageHeader` of all three pages, with the current one selected (`primary`/`on-primary`, DS 9.7).
  - Breadcrumb: `الفواتير › الفواتير الدورية`.
  - Tabs get `min-h-touch` (48px, DS 5.2 / 11).

- **Preserved:** All three pages, the tab labels, and the Recurring details view (`/invoices/recurring/:id`).

#### [UX-B05] High: Back actions that use `window.history.back()` can leave the app

- **Location:**
  - `RecurringInvoices.tsx:743`
  - `EmployeeReport.tsx:169`
  - `BranchReport.tsx` upsell "العودة"

- **Current:** On a deep link or a new tab, history back exits the app or does nothing.

- **Change:** Use `navigate(routeMeta parent)`, i.e. `/invoices` or `/reports`.

- **Preserved:** The "العودة" buttons themselves.

#### [UX-B06] High: Notifications page has no navigation anchor

- **Location:** `Notifications.tsx`; `Header.tsx:120-126`.

- **Current:**
  - The page has no sidebar item, so nothing is highlighted.
  - The list items do not lead anywhere.

- **Change:**
  - When the route is `/notifications`, the Header bell `CircleIconButton` gets the selected look: `bg-surface-container-high`, the DS 9.17 selected-indicator tone, with `aria-current="page"`.
  - Breadcrumb root: "الإشعارات".
  - Items whose payload carries an entity link (invoice or transaction id, if present in the existing data) navigate there on click. Otherwise they keep their current behaviour.

- **Preserved:** Mark-read, delete, filters and the "تحديد الكل كمقروء" button.

#### [UX-B07] Medium: POS payment sub-screens are not routes; browser back exits POS mid-payment

- **Location:** `POS.tsx:102-122`.

- **Change:**
  - While a payment sub-screen is open, push a history entry (`navigate('/pos?step=unified', { state })`). Browser back then returns to the keypad and runs the existing cancel logic.
  - Each sub-screen shows a `PageHeader` title ("الدفع", "مسح QR", "الدفع برقم الهاتف").

- **Preserved:** The three payment methods, session polling and the customer-display link.

#### [UX-B08] Medium: Links that lead to a different context or a nonexistent route

- **Location and change:**

| Location | Current | Change |
|---|---|---|
| `POS.tsx:219` "QR ثابت" | Goes to `/pos/qr`, which does not exist | Keep the tile; apply the `ComingSoon` treatment until a route exists (A06 also catches it). |
| `POS.tsx:220` "آخر عملية" | Goes to `/transactions` | Go to `/transactions/:lastId` when known. |
| `Dashboard.tsx:340` | Links to `/invoices?status=pending`, which Invoices ignores | Invoices reads `?status=` into its status-chip filter. |
| `Dashboard.tsx:440` recent rows | Go to `/transactions` | Go to `/transactions/:id`. |
| `Dashboard.tsx:87` quick action "تحويل" | Goes to `/payroll` | Relabel "الرواتب" (same icon `send`). For POS plans, point to the existing upsell. |
| `POSHistory.tsx:307` row | Opens `/transactions/:id` and loses the POS context | Append `?from=pos-history`; `routeMeta` uses it so back and breadcrumbs return to `نقطة البيع › السجل`. |
| `BranchDetails.tsx:467` "إضافة موظف" | Opens the Employees list | Open `AddEmployeeModal` with the branch preselected. |
| `EmployeeReport` / `BranchReport` rows | Do not link to their entity | Link names to `/employees/:id` / `/branches/:id`. |

- **Preserved:** Every link and button. Only destinations are corrected.

#### [UX-B09] Medium: Auth navigation gaps

- **Location:**
  - `Login.tsx:194`, `Register.tsx:75`: `<BackButton />` defaults to `/`, which is protected, so it bounces back to `/login`.
  - `/forgot-password` has no inbound link.
  - `LoginPin.tsx:86,162` and `ForgotPassword.tsx:140,189` have two back controls each.

- **Change:**
  - On Login and Register, keep the button but give it a meaningful target: Register → `/login` "تسجيل الدخول". On Login, target the public site if one exists, otherwise render it as described in B01 (inline, not fixed). See decision §4.
  - Add a "نسيت رمز PIN؟" text link (`Button variant="ghost" size="sm"`, DS 9.1 Text) under the Login password / PIN step, linking `/forgot-password`.
  - On LoginPin and ForgotPassword, keep both affordances but make the in-card link the visual primary back. The top control becomes the inline `CircleIconButton` (B01), so the two no longer overlap.

- **Preserved:** All buttons and links.

#### [UX-B10] Medium: Tab state for Settings and Developers

- **Location:** `Settings.tsx:16-21`; `Developers.tsx:20`.

- **Current:**
  - Settings writes `?tab=` with push, so every tab click adds a history step. An invalid tab renders nothing.
  - Developers' tab is local state and not deep-linkable.

- **Change:**
  - Use `setSearchParams(..., { replace: true })`.
  - Fall back to `profile` for unknown values.
  - Developers adopts `?tab=` the same way.

- **Preserved:** All tabs and content.

---

### Section C: Emojis, iconography and visual consistency

Rule applied throughout:
- DS 8: Material Symbols, 24px default, 20px in list rows and chevrons, single colour inheriting `currentColor`.
- Mirrored only via the `Icon` component's list.
- New glyph names are added to `components/ui/icon-names.ts` (the bundling plugin needs them); no new dependency.
- Icons to add: `autorenew`, `link_off`, `lock_open`, `remove`, `block`, `undo` (already present), `smartphone` → use the existing `mobile`.

#### [UX-C01] Critical: Raw emojis as icons or decoration

| Location | Current | Change (DS token / component) |
|---|---|---|
| `RecurringInvoices.tsx:182` | `<div class="text-6xl">🔄</div>` empty state ("لا توجد فواتير متوقفة" etc.) | `EmptyState icon="autorenew"` (DS 9 EmptyState: 80px `surface-container` square, `rounded-np-lg`, 40px icon `on-surface`), title and description unchanged, plus the existing create action. |
| `RecurringInvoices.tsx:206` | `🔄` row glyph | `IconBadge icon="autorenew"` (DS 9.9: 44px circle, icon @10% tint). |
| `RecurringInvoices.tsx:696` | `🔒` upsell | `IconBadge icon="lock"` (part of `EnterpriseUpsell`). |
| `PaymentLinks.tsx:174` | `🔗` empty state | `EmptyState icon="link"` + "إنشاء رابط جديد" action. |
| `InvoiceDetails.tsx:305-315` | `⚠️ / ⏰ / ❌` inside due banners | `Banner` with `Icon` `warning` (pending family), `schedule` (info family), `error` (error-status family) (DS 2.3). |
| `CustomerDetails.tsx:185-187,412` | `💰 ↩️ 💸` transaction icons | `IconBadge`: payment → `arrow_downward` with `secondary`/`secondary-container` (DS 9.9 "incoming money"); refund → `undo` neutral; other → `swap_horiz` neutral (mirrors). |
| `EmployeeDetails.tsx:422` | `'💰 دفع' / '↩️ استرجاع'` | `StatusBadge` text only ("دفع"/"استرجاع") plus the same IconBadge rule. |
| `POSSuccess.tsx:77` | "تم الدفع بنجاح! 🎉" | Text kept; emoji replaced by nothing (the 64px `check` success circle already carries the meaning, DS 1 monochrome). |
| `CustomerDisplay.tsx:136` | "شكراً لك! 🎉" | Same as POSSuccess. |

- **Preserved:** All copy, states and actions. Only the glyph changes.

#### [UX-C02] High: Typographic glyphs used as icons

| Location | Current | Change |
|---|---|---|
| `Transactions.tsx:201-205,382-384` | `↓ ↩ →` in text circles | `IconBadge` with `arrow_downward` / `undo` / `swap_horiz` (DS 9.9). Fixes RTL mirroring. |
| `Dashboard.tsx:444-448` | `↓ ↑` in `text-lg` circle | `IconBadge size 44, icon 22`, incoming = `secondary` on `secondary-container`. |
| Upsells: `Employees:128-140`, `Payroll:143-155`, `Branches:135-147`, `EmployeeReport:111-156`, `BranchReport:122-167`, `RecurringInvoices:712-733` | about 30 × `✓` / `✗` text | `<Icon name="check" size={20} className="text-success">` / `<Icon name="close" size={20} className="text-on-surface-variant">` inside `EnterpriseUpsell` rows. |
| `Register.tsx:187-199` | `✓/✗` password rules | Same `check`/`close` 20px icons, `text-success` / `text-on-surface-variant`. |
| `EmployeeDetails.tsx:559` | `✕` permission denied | `<Icon name="close" size={20}>`. |
| `BulkAdjustDialog.tsx:227` | `−` beside `<Icon name="add">` | `<Icon name="remove">` (add to registry). |
| `BulkAdjustDialog.tsx:320` | `←` column | `<Icon name="arrow_back" size={20}>` (auto-mirrors). |
| `Wallet.tsx:243` | "عرض الكل ←" | Text + `<Icon name="keyboard_arrow_right" size={20}>` (DS 9.6 trailing "See all", chevron mirrors). |

- **Preserved:** Meanings and all copy.
- **Kept as text:** `•` separators and `••••` masks; they are DS 3.4 conventions.

#### [UX-C03] High: Inline SVGs and hand-made spinners instead of `Icon`

- **Location:**
  - `InvoiceDetails.tsx:252-256` inline kebab SVG
  - `Button.tsx:65-68` inline spinner SVG
  - Pages passing `leftIcon={<Icon name="progress_activity" className="animate-spin"/>}` (CreateInvoice:195,386; SalesReport:143; CreateBulkTransferModal:329; EmployeeDetails:629; Wallet:412/494/579 with the wrong colour `text-on-ink-surface`)

- **Change:**
  - The kebab becomes `CircleIconButton icon="more_vert" label="المزيد"` (DS 9.10).
  - `Button` `isLoading` renders `<Icon name="progress_activity" size={20} className="animate-spin">` and **keeps the button's own label**, instead of the generic "جاري التحميل…". Width no longer jumps and context is kept.
  - All pages use `isLoading`.

- **Preserved:** All buttons and their loading behaviour.

#### [UX-C04] Medium: Icon sizes and semantics are inconsistent

- **Location and current:**
  - Sizes 12/14/16/18/22/28/32/64/80 across pages.
  - `className="w-4 h-4"` sizing in Reminders, TransactionCategories, ActivityLog.
  - Wrong-meaning glyphs:
    - `download` used for print (Invoices:400, InvoiceDetails:276,513, Transactions:610, CustomerDetails:568)
    - `download` used for share (Transactions:613)
    - `error` icon for "pending" (Payroll:200, PayrollDetails:361,373,517)
    - `error` icon for "disabled" (Developers:410,537)
    - `send` icon for info (Developers:1086)
    - `trending_up` shown for negative growth (YearlyReport:199,267,332)
    - The same `lock` icon for suspend and activate (EmployeeDetails:206-224)
    - Header and sidebar icon mismatch (Reminders `notifications` vs `notifications_active`; ActivityLog `show_chart` vs `history`)

- **Change:**
  - Sizes: only 24 (default), 20 (rows, chevrons, inside buttons), 22 (inside 44px IconBadge, DS 9.9) and 40 (EmptyState). Always via the `size` prop.
  - Semantics: `print`, `share`, `schedule` (pending), `block` (disabled), `info`, `trending_down` when the value is below 0, `lock`/`lock_open`.
  - Page headers use the same icon as their sidebar item.

- **Preserved:** Every icon slot; only the glyph or size changes.

#### [UX-C05] High: Text styles bypass the DS type scale (1,305 occurrences)

- **Location:** All pages (top offenders: Developers 100, Settings 72, BranchDetails 69, PayrollDetails 65, EmployeeDetails 58, CustomerDetails 53, RecurringInvoices 51, BranchReport 50).

- **Current:**
  - Headings mix `text-2xl/3xl font-bold`. `font-sans` is the body font, so headings render in Readex Pro at 700 instead of IBM Plex Sans at 600.
  - Labels are `text-sm font-medium`.
  - Table headers are `text-xs uppercase`, which does nothing for Arabic.
  - `italic` is used on Arabic (CreateInvoice:423).

- **Change:** Mechanical mapping to DS 3.2/3.3 classes:

| Current | Replacement |
|---|---|
| Page `h1` | `type-headline-large` (via PageHeader) |
| Section `h2` on canvas | `type-headline-medium` (DS 9.6 Large) |
| Card titles | `type-title-large` |
| Row titles | `type-title-medium` |
| Small section labels | `type-label-large text-on-surface-variant ps-1` (9.6 Small) |
| Body | `type-body-medium` |
| Field labels and captions | `type-body-small` |
| Badges | `type-label-medium font-semibold` |
| Big numbers | `type-headline-large font-numbers` |
| Hero amounts | `Amount` (`type-amount-hero` + `type-currency`) |
| Typed amounts | `type-amount-display` |
| `uppercase`, `italic` on Arabic | Dropped |

- **Preserved:** All text content and hierarchy intent.

#### [UX-C06] High: Shared components are re-implemented by hand

- **Location and current:**
  - Status pills: most pages, at `rounded-np-sm`, with `text-success` on a container where `on-success-container` belongs.
  - Raw `<table>`: all list pages except the Bulk components.
  - Avatars: Customers:307, CustomerDetails:220, Employees:348, EmployeeDetails:163, BranchDetails:476, Settings:145.
  - Stat tiles: Transactions:309, POSHistory:253, Developers:240, Reports:194, Customers:197, report pages.
  - Form fields: about 30× copy-pasted class strings in Settings, Developers, CreateInvoice, InvoiceDetails, Reminders, TransactionCategories, PaymentLinks, Wallet, Login; labels without `htmlFor`.
  - Search fields.
  - Icon-only buttons: `p-1`/`p-2` with `title=` and no `aria-label`, about 24–36px.

- **Change:** Replace with the existing DS components:

| Element | Component and spec |
|---|---|
| Status pills | `StatusBadge` (DS 9.8: radius 8, `label-medium`@600, `{status}-container`/`on-{status}-container`). Mapping: paid/active → success; overdue/failed → error; pending/processing → pending; draft/cancelled/inactive → neutral; admin role → info (not error). |
| Tables | `DataTable`/`THead`/`Th`/`Tr`/`Td` (`ui/Table.tsx`) |
| Avatars | `Avatar` (DS 9.11 tone hash, sizes 40/56/72) |
| Stat tiles | `StatCard` (DS 9.2 raised card; at most one `ink` per row) |
| Form fields | `Input`/`Field`/`Select`/`Textarea`/`AmountInput` (DS 9.12: label above in `body-small`, 2px `on-surface` focus border, `error` border + `aria-invalid`) |
| Icon-only buttons | `CircleIconButton` (DS 9.10, 40px; parent row ≥48px) with Arabic `label` |

- **Preserved:** Every field, badge, table column, avatar and button.

#### [UX-C07] High: Theme contrast bugs (invisible content)

| Location | Current | Change |
|---|---|---|
| `Reports.tsx:313-314,359-360` | `text-on-ink-surface` (#F2F3EA) on `bg-surface-container-low` (#F3F3EE), invisible in light mode | `IconBadge` neutral (`on-surface` @10% circle). |
| `BranchDetails.tsx:432-433`, `Developers.tsx:914,1072` | `text-on-ink-surface` on `bg-primary`, invisible in dark mode (both #F2F3EA) | `text-on-primary` (DS 2.2 "Text/icons on primary"). |
| `Wallet.tsx:329`, `BranchDetails.tsx:391,404,419` | Icon tile `surface-container-low` on a `surface-container-low` card | `bg-surface-container` (DS 2.2 tonal fill). |
| `TransactionCategories.tsx:211-218` | Light check on light swatches | Check icon colour picked per swatch luminance (`on-surface` vs `on-primary`). |
| `BranchDetails.tsx:320-321` chart axes | Recharts default grey | `stroke={chart.axis} tick={chart.tick}` (`styles/chart.ts`). |
| `InvoiceDetails.tsx:459` timeline line | `surface-container` on lowest (almost invisible) | `bg-outline-variant`. |

- **Preserved:** All elements.

#### [UX-C08] Medium: Arbitrary values, `border-2` and non-DS motion

- **Location and current:**
  - `h-[280px]` and `style={{fontSize:'12px'}}` in charts (Reports:224-236, Dashboard:349-369, DailyReport:235, YearlyReport:238 at 11px)
  - `text-[10px]` (POS:462)
  - `min-w-[45px]` (EmployeeReport:354, BranchReport:409)
  - `border-2` (CreateInvoice:404,483, InvoiceDetails:377,483, RecurringInvoices:709,721, EmployeeDetails:550, Developers:388)
  - Tinted borders `border-success/20` etc.
  - `hover:-translate-y-0.5` / `group-hover:scale-105` (Reports:311, Dashboard:401, POS:225)
  - Stray `transition-shadow` (PaymentLinks:101, RecurringInvoices:200)
  - No-op hovers (`hover:text-primary` on `text-primary`, `hover:border-outline-variant` on the same border)
  - `opacity-50` / `opacity-60` disabled

- **Change:**

| Current | Replacement |
|---|---|
| Chart height and tick font | `chart.height` / `chart.tick` constants in `styles/chart.ts` (`type-label-medium` = 12px) |
| `text-[10px]` | `type-label-small` (11px, DS floor) |
| `min-w-[45px]` | `min-w-12` |
| `border-2`, tinted borders | 1px `border-outline-variant` (DS 6). Status shown by `StatusBadge`, not tinted borders. |
| Lift and scale hovers | `press` (scale .97, `--np-ease-bouncy`, DS 7) + `hover:bg-surface-container` |
| `transition-shadow` | Removed (no shadow exists) |
| No-op hovers | Real hover: `hover:bg-surface-container` or `underline` |
| `opacity-50` / `opacity-60` disabled | `/38` (DS 2.5) |

- **Preserved:** Charts, cards and controls.

#### [UX-C09] Medium: Lint guard so the problems do not return

- **Location:** `scripts/check-design-system.mjs`.

- **Change:** Add rules that flag:
  1. Raw `text-(xs|sm|base|lg|[2-9]?xl)` and `font-(bold|semibold|medium|light)` in `.tsx` (allow `font-numbers`, `font-mono` only in the `card-*` styles)
  2. Emoji and pictograph Unicode ranges in JSX text
  3. `opacity-50` on disabled states
  4. `fixed` on `BackButton`

  Each rule gets the existing `ds-allow:` escape. This is a dev-tool script, not application code.

- **Preserved:** All existing rules.

---

### Section D: Page-by-page UX and visual polish

Unless noted, every page also receives:
- `PageHeader` (A03 / C05)
- Breadcrumbs (B02)
- C05 type mapping
- C06 component substitutions

Only page-specific items are listed below.

#### D1. Shared and global states

- **[UX-D01] High: Loading, empty and error states are inconsistent.**
  - *Location:* See the state table in the reports audit: Branches spinner, Reminders/Categories/ActivityLog spinners, hand-rolled empties in about 20 places, no error state in Notifications/Reminders/Categories (the empty state shows instead of the error).
  - *Change:* One pattern on every page:
    - The `PageHeader` always renders, including during loading and errors (EmployeeReport, BranchReport, Wallet:154-174, the details pages).
    - Then the content: `SkeletonList` for card lists, `SkeletonTable` for tables, and `EmptyState` with an action for empty data.
    - `EmptyState icon="search"` for "no results with filters", with action "مسح الفلاتر".
    - `EmptyState icon="error"` with "إعادة المحاولة" for full failures.
    - `Banner tone="error"` for partial or refresh failures (ActivityLog, Dashboard sections, Notifications).
    - Compact empty rows inside half-width cards (Wallet:249,309) use `type-body-medium text-on-surface-variant` plus a ghost action instead of the 64px-padded EmptyState.
  - *Preserved:* All existing messages and retry actions.

- **[UX-D02] Critical: Irreversible actions without confirmation.**
  - *Location:*
    - Transactions:616 refund
    - PaymentLinks:148 cancel link
    - Developers:463 revoke key, :626 delete webhook
    - Notifications:256 delete
    - EmployeeDetails:206 suspend
    - RecurringInvoices:66 / Reminders:72 / TransactionCategories:72 `window.confirm`
    - Register:43 `alert()`
  - *Change:* `ConfirmDialog` naming the object and amount (e.g. "استرجاع 125,000 ل.س لـ أحمد؟"). The confirm button is `danger` for destructive actions (DS 9.1 Destructive).
  - *Preserved:* All actions; they now ask first.

- **[UX-D03] High: Three different "coming soon" treatments.**
  - *Location:*
    - Label-suffix "(قريباً)": Settings:159,318,1186,1227, Wallet:214-233, RecurringInvoices:746, upsells
    - Silent disable: Settings:151,1193,1220, PaymentLinks:336, Developers submit, CreateInvoice:507 inert "ادفع الآن" preview
    - Text "غير متاح حالياً" (often bold, in success/error colours): DailyReport:198-225,313, Employees:233-248,382, EmployeeDetails:230-252,379-390, BranchDetails:373-441,491-499, CreateInvoice:354-366
    - `title="قريباً"` (invisible on touch): EmployeeDetails:361,371, Wallet
    - Reports locked tiles at `opacity-50`
  - *Change:* `ComingSoon` treatment everywhere (spec above). "غير متاح حالياً" content blocks use neutral `type-body-medium text-on-surface-variant` with a neutral icon, never `text-success`/`text-error`. The CreateInvoice preview "ادفع الآن" stays visible but is made inert (`aria-hidden`, `tabIndex=-1`).
  - *Preserved:* Every coming-soon control, its label and position.

- **[UX-D04] Medium: Modal conventions.**
  - *Location:*
    - Footers inside the scrolling body: AddBranch:177, AddCustomer:113, AddEmployee:210, CreateBulkTransfer:324, CustomerDetails:567, EmployeeDetails:720, Transactions:535 (no footer at all)
    - Button order flips: EmployeeDetails:465,496, BranchDetails:592, Reminders:191, Categories:173
    - `dismissible={false}` on read-only dialogs: Transactions, CustomerDetails:506, EmployeeDetails:684, PaymentLinks QR:452
    - No submit guard: AddEmployeeModal, CreateBulkTransferModal
    - Edit dialogs close on failure: EmployeeDetails:476, BranchDetails:603
  - *Change:*
    - Always use the `footer` prop (pinned, DS 9.14 bottom sheet / centered dialog).
    - Order is `[إلغاء secondary] [primary]`.
    - Read-only dialogs are dismissible.
    - Forms use `dismissible={!isSubmitting}` + `isLoading`.
    - Keep the dialog open with an inline `Field error` on failure.
  - *Preserved:* All dialogs and their buttons.

- **[UX-D05] Medium: Responsive overflow.**
  - *Location:* Header rows without `flex-wrap` (SalesReport:125, Daily/Monthly/Yearly:113-130, CustomerDetails:218, EmployeeDetails:161, BranchDetails:210, PayrollDetails:411-467, Reminders:103, Categories:91, Settings:865) and others:

| Location | Problem |
|---|---|
| CreateInvoice:253-289 | Item rows |
| RecurringInvoices:202-245 | Rows |
| PaymentLinks:111 | URL |
| Settings:399 | Store ID |
| Developers:557 | Secret |
| Reminders:117 | Chips |
| Dashboard:312 | `grid-cols-2` StatCards on 375px |
| Login/Register/ForgotPassword | 6 × 48px OTP inside `p-8` at 320px |
| Developers:440,594 | `grid-cols-3` |
| InvoiceDetails:375,438; CreateInvoice:438 | Tables lack `overflow-x-auto` |

  - *Change:*
    - `PageHeader` handles wrapping.
    - Rows: `flex-wrap gap-x-6 gap-y-1`, `min-w-0 truncate`.
    - Long codes: `break-all` + `<bdi dir="ltr">`.
    - Card padding `p-4 sm:p-8` on auth cards; OTP boxes `flex-1 max-w-12`.
    - Grids: `grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`.
    - Every table goes through `DataTable` (which scrolls).
  - *Preserved:* All content.

- **[UX-D06] Medium: Touch-target and accessibility gaps.**
  - *Location:*
    - Kebab triggers (Invoices:367, etc.) about 34px with no label
    - Hover-only actions (Notifications:245, invisible on touch and keyboard)
    - Clickable `<div>`/`<tr>` without keyboard access (Dashboard:438, POSHistory:304)
    - Custom toggle without `role="switch"` (Settings:1457)
    - `<Link><Button>` nesting (Invoices:213,360,382, Login:294,359, CustomerDetails:111, EmployeeDetails:97, PayrollDetails:316, BranchDetails:145,455,467,500, Branches:379)
    - Error banners without `role="alert"` (auth pages)
    - Code samples rendered RTL (Developers:733-789, 545, 559, 1038)
    - OTP `dir-ltr` (not a real class; Login:395)
  - *Change:*
    - 48px rows (DS 11).
    - `CircleIconButton` with labels.
    - Actions always visible (or `group-focus-within`).
    - `Card onClick` / `Tr onClick` (keyboard-enabled) or explicit buttons.
    - `role="switch" aria-checked`.
    - Add a `to` prop to `Button` that renders a `Link`.
    - `Banner` has `role="alert"`.
    - `dir="ltr"` on code, URLs, secrets and OTP rows (DS 10 "Latin digits stay LTR").
  - *Preserved:* All controls.

#### D2. Dashboard (`pages/Dashboard.tsx`)

- **[UX-D10] Medium: Two ink surfaces compete.**
  - *Current:* The ink hero (273) and the ink wallet `StatCard` (317) are stacked, while DS uses ink for one emphasized card.
  - *Change:* The hero becomes the canvas `PageHeader` (greeting h1 + date subtitle + "آخر تحديث"); the wallet StatCard stays `ink`.
  - *Preserved:* Greeting, update time, all stats.

- **[UX-D11] Low: Quick actions.**
  - *Current:* Quick actions (85-88, 401-406) use meaningless colour fills.
  - *Change:* DS 9.4 icon tile (`Card variant="raised"`, 24px icon, `type-title-small`, `press`).
  - *Preserved:* All four actions.

- **[UX-D12] Low: "مساء الخير" for night.**
  - *Change:* Add a distinct night greeting (240-241).
  - *Preserved:* The greeting.

- **[UX-D13] Low: "عرض الكل" links.**
  - *Change:* Use the Header's `type-label-large underline underline-offset-4` link style (419, 483).

#### D3. POS, POSSuccess, POSHistory, CustomerDisplay

- **[UX-D20] High: POS keypad typography and decoration.**
  - *Current:* `text-4xl/5xl/6xl` amount (160-166); keys `text-2xl` with `active:scale-[0.97]`; the C key uses an error fill with a same-colour hover; arbitrary decorative circle (155, 378); NFC badge physically offset (419, `translate-x-[42px]`).
  - *Change:*
    - Amount → `type-amount-display` + 1.02 pop (DS 9.13 / 7), placeholder `0` in `outline`.
    - Currency → `type-title-medium` on `on-ink-surface-variant`.
    - Keys → `press` + `type-headline-small`.
    - C key → tonal (`surface-container`).
    - Decorative circle → DS 9.15 promo spec (180px, offset 40px at the end corner).
    - NFC badge → logical `end-0 top-0`, using the `nfc` icon.
  - *Preserved:* All keys, quick actions and the decoration.

- **[UX-D21] Medium: POS header and sub-screens.**
  - *Current:* POS header icon buttons (132-145) use `title` and an invisible hover. The QR-scan sub-screen (520-565) is a mock viewfinder whose entry looks live. "فتح شاشة العميل" and "إلغاء" have equal weight (496-509).
  - *Change:*
    - `CircleIconButton`s labelled "شاشة العميل" / "السجل".
    - QR-scan entry gets the `ComingSoon` treatment.
    - Cancel becomes `variant="ghost"`; the display button stays `secondary`.
  - *Preserved:* All.

- **[UX-D22] Medium: POSSuccess receipt.**
  - *Current:* A direct visit renders a fake receipt ("عميل", 0). Share-copy gives no toast. There is no link to the transaction.
  - *Change:*
    - Guard: no state → `EmptyState` with "العودة لنقطة البيع".
    - Amount → `Amount size="hero"`.
    - Key/value rows → `GroupedList`.
    - Copy toast.
    - Add a secondary "عرض العملية" → `/transactions/:id`.
    - The "عملية جديدة" icon becomes `add`.
  - *Preserved:* Print, share, "عملية جديدة".

- **[UX-D23] Medium: POSHistory header and filters.**
  - *Current:* Conflicting `rounded-none` full-bleed header and a leftover `w-20` spacer (174-178). Export is primary here but secondary elsewhere. Empty state is `<p>` only (285).
  - *Change:* `PageHeader`; export becomes `secondary` (aligned app-wide); `EmptyState icon="receipt"`; summary uses `StatCard` in `grid-cols-2 md:grid-cols-4`.
  - *Preserved:* All filters, the custom range and export.

- **[UX-D24] High: CustomerDisplay is customer-facing.**
  - *Current:* The BackButton (72) lets a customer navigate into the dashboard. The "QR" is a static icon placeholder (99-101). A transient network error shows "فشل الدفع".
  - *Change:*
    - The back control is kept but de-emphasised: a small `CircleIconButton icon="close" label="إغلاق شاشة العميل"` at the top-end that calls `window.close()` (falling back to `/pos`).
    - Render the real `QRCodeSVG` from the session (already available to POS), kept on the fixed white background (existing `ds-allow`).
    - Show "فشل" only for a real `failed`/`expired` status.
    - `text-6xl/7xl` → `type-display-large` / `type-amount-display`.
    - `bg-error` → `bg-error-status`.
  - *Preserved:* All states and the exit path.

#### D4. Invoices family

- **[UX-D30] Medium: Invoices list.**
  - *Current:*
    - Stale list with no loading indicator on refilter (274).
    - "طباعة" in the row menu prints the whole list page (397).
    - "نسخ رابط الدفع" disabled at 50% with no reason (390).
    - Amount and title not truncated (312-347).
  - *Change:*
    - Dim the list (`opacity-38`) with a top progress `LoadingSpinner sm` during refetch.
    - Row "طباعة" navigates to `/invoices/:id?print=1`, which triggers print there.
    - ComingSoon-style hint "لا يوجد رابط".
    - `min-w-0 truncate`.
    - Read `?status=` (B08).
  - *Preserved:* All row actions, filters, export.

- **[UX-D31] High: CreateInvoice.**
  - *Current:*
    - Edit mode shows empty editable fields while loading (195).
    - Primary label "إنشاء وإرسال" is static (380-395).
    - No cancel action.
    - Sticky preview slides under the Header (400).
    - Item rows collapse below 420px.
  - *Change:*
    - Skeleton until loaded.
    - Dynamic label: "إنشاء" / "إنشاء وإرسال" / "حفظ" / "حفظ وإرسال".
    - Add a `ghost` "إلغاء" → back target (added control).
    - `sticky top-[calc(64px+var(--np-space-screen-y))]`.
    - Item rows become a 2-row grid below `sm`.
    - "إضافة بند" → `Button variant="ghost" size="sm" leftIcon=add`.
    - Row delete → `CircleIconButton icon="delete"`.
    - Due-date box `text-on-pending-container`.
  - *Preserved:* Every field, the preview, draft save, the reminder checkbox (ComingSoon).

- **[UX-D32] High: InvoiceDetails.**
  - *Current:*
    - Actions are split between the kebab and the sidebar card. "إرسال للعميل" for drafts is buried in the kebab.
    - "Not found" is a raw `h2`.
    - Invented "أُرسلت" timeline timestamp (147).
    - Fixed `w-64` totals.
    - Cancel dialog `size` differs from Invoices.
  - *Change:*
    - The sidebar "إجراءات" card gets a state-dependent **primary** (draft → "إرسال للعميل"; pending → "إرسال تذكير"). The kebab keeps every item as overflow, so both entry points remain.
    - `EmptyState` not-found.
    - Hide the time on synthesized events.
    - `w-full sm:w-64`.
    - Unify the cancel dialog (`ConfirmDialog`, same label "إلغاء الفاتورة").
    - Banners per C01.
  - *Preserved:* All actions.

- **[UX-D33] High: RecurringInvoices.**
  - *Current:*
    - Hand-built empty state.
    - Rows overflow on mobile (202-245).
    - Pause/resume give no toast.
    - Section error uses a deprecated `outline` button.
    - Raw checkboxes (512-529).
    - Frequency chips squeezed into `grid-cols-4` (471).
  - *Change:*
    - `EmptyState icon="autorenew"` (C01).
    - Rows `flex-wrap`, actions stack under `md`.
    - Success toasts.
    - `Button secondary sm`.
    - `ListRow` + switch (48px).
    - Chips `flex flex-wrap gap-2`.
    - Details "not found" gets an action "العودة للفواتير الدورية".
    - Upsell → `EnterpriseUpsell`.
  - *Preserved:* All row buttons (pause/resume, "عرض", kebab), the create dialog, the details view.

- **[UX-D34] Medium: PaymentLinks.**
  - *Current:*
    - Icon buttons are 24–36px (114-163).
    - The QR dialog has three exits and is non-dismissible (452-486).
    - The URL overflows.
    - The "مبلغ مفتوح" radio is disabled with no reason (336).
  - *Change:*
    - `CircleIconButton`s ("نسخ الرابط", "عرض QR", "إلغاء الرابط" with icon `link_off`; toast wording matched).
    - QR dialog dismissible, actions in the footer. The ghost "إغلاق" stays in the footer as secondary.
    - `truncate` + `dir="ltr"`.
    - ComingSoon hint.
  - *Preserved:* All.

#### D5. Wallet and transactions

- **[UX-D40] Medium: Wallet.**
  - *Current:*
    - Hand-built balance card (200-235, `text-4xl/5xl`).
    - "سحب/إيداع (قريباً)" explained only via `title`.
    - Empty-accounts copy promises withdrawal.
    - Raw selects in dialogs.
  - *Change:*
    - `Card variant="ink"` + `Amount size="hero"` (DS 9.13 amount-hero + currency, baseline-aligned).
    - ComingSoon hint line under the buttons.
    - Copy aligned ("لتتمكن من السحب عند تفعيله").
    - `Select`.
    - "إضافة حساب" → ghost Button.
    - Default pill → `StatusBadge success`.
  - *Preserved:* Withdraw, deposit, add-account dialogs and all buttons.

- **[UX-D41] Medium: WalletHistory.**
  - *Current:*
    - The "فلاتر" toggle swaps to primary.
    - The no-results message sits under an empty table header and uses the `error` icon.
    - Empty export is silent.
  - *Change:*
    - Inline type `Chip`s (الكل/وارد/صادر) visible at all times. The "فلاتر" button stays and toggles their visibility as before, but in `secondary` only.
    - `EmptyState icon="search"` replaces the table when empty.
    - Warning toast on empty export (same as Invoices).
  - *Preserved:* Filter, export, details dialog.

- **[UX-D42] High: Transactions.**
  - *Current:*
    - The detail dialog has no footer and is non-dismissible.
    - Refund has no confirmation (D02).
    - The search box is squeezed to 1/5 width (266).
    - Pagination shows for 1 page.
    - The method filter lacks "رابط دفع".
    - A failed deep-link load leaves an orphan URL.
  - *Change:*
    - Footer `[إغلاق] [طباعة] [مشاركة] [استرجاع danger → ConfirmDialog]`.
    - Dismissible.
    - Search on its own row (`lg:col-span-2` grid).
    - Hide pagination when `totalPages<=1`.
    - Add the `link` option.
    - On deep-link failure, show `Banner` and `replace` to `/transactions`.
  - *Preserved:* All actions and filters.

- **[UX-D43] Medium: Notifications.**
  - *Current:*
    - No error state (D01).
    - Custom segmented control (172-193).
    - Unread not distinguished (233).
    - Colours disagree with the Header dropdown dots.
    - Hover-only actions (D06).
    - Ink avatar beside the h1.
    - Only 100 loaded.
  - *Change:*
    - Filters → `Chip`s.
    - Unread → `type-title-medium` + `surface-container-low` fill (matching Header:161).
    - One type → status-family map shared with `Header.notificationDotClass`.
    - `IconBadge`s.
    - "تحميل المزيد" `Button secondary` (added control) when total > loaded.
  - *Preserved:* Mark-all, per-item mark-read and delete.

#### D6. Reports family

- **[UX-D50] High: Reports hub.**
  - *Current:*
    - Invisible tile icons (C07).
    - Locked tiles inconsistent between plans (302 vs 347).
    - `h1`→`h3` jump.
    - Blank pie when empty.
  - *Change:*
    - `IconBadge`.
    - Every non-available tile gets the `ComingSoon` badge or a lock `Icon` + `opacity-38` the same way for both plans.
    - Section headers `h2` (`type-headline-medium`).
    - `EmptyState` inside charts with no data.
    - First summary card `StatCard variant="ink"`, others raised.
  - *Preserved:* All six tiles, both grids, charts.

- **[UX-D51] Medium: Sales, Daily, Monthly and Yearly reports.**
  - *Current:*
    - SalesReport "تاريخ مخصص" option has no picker (140).
    - Summary cards show 0 while loading.
    - Export is primary here but outline elsewhere and lacks loading.
    - Previous/next chevrons mix glyph families (`chevron_right` vs `keyboard_arrow_right`) at 36px.
    - Always-empty sections ("المنتجات الأكثر مبيعاً", "المبيعات حسب الفئة") with no empty state.
    - Header icons differ (ink vs success).
    - Yearly uses `trending_up` for negative values and never shows error badges.
  - *Change:*
    - Custom option: add two `Input type="date"` fields when selected. If deferred, show the option with "(قريباً)" via ComingSoon.
    - Skeleton summary cards.
    - Export `secondary` + `isLoading`.
    - Chevrons → `CircleIconButton` `keyboard_arrow_right` / its mirrored `arrow_back` pair.
    - Empty sections → compact empty rows "لا توجد بيانات بعد".
    - Header icon neutral `IconBadge`.
    - Yearly growth icon/badge mirrors MonthlyReport:349.
  - *Preserved:* Every section, chart, control.

- **[UX-D52] Medium: EmployeeReport and BranchReport.**
  - *Current:*
    - No header in loading/error states.
    - Upsell variant B.
    - Blank "أفضل موظف" when empty.
    - "M" number abbreviations.
    - Pie labels clip.
  - *Change:*
    - PageHeader always.
    - `EnterpriseUpsell`.
    - `EmptyState`.
    - `formatCurrency` (DS 3.4 comma grouping).
    - Legend instead of outer labels.
    - Rows link to entities (B08).
  - *Preserved:* All.

#### D7. Customers, Employees, Payroll, Branches, Developers

- **[UX-D60] Medium: Customers.**
  - *Current:*
    - Stats computed from 20 rows but labelled as totals (197-228).
    - No refetch indicator.
    - No-op link hover; 16px chevron.
  - *Change:*
    - Label suffix "(الصفحة الحالية)" on page-derived stats.
    - Refetch dimming as in D30.
    - Chevron 20px (DS 8).
    - Sub-tabs → `SectionTabs` (B03).
  - *Preserved:* Stats, filters, sub-tabs, pagination. Customers' `EmptyState` usage is the model for other pages.

- **[UX-D61] Medium: CustomerDetails.**
  - *Change:*
    - Header wraps.
    - Tonal tiles without border (DS 9.2 tonal).
    - Period stats as `StatCard`s.
    - Transaction dialog per D04 (print icon `print`).
    - Emoji fix per C01.
  - *Preserved:* Export, filters, transaction list and dialog.

- **[UX-D62] Medium: Employees and EmployeeDetails.**
  - *Current:*
    - Placeholder "الإحصائيات" column shows `-` on every row.
    - Admin role in red.
    - Suspend and activate share the `lock` icon, with no confirm.
    - "تعديل البيانات" edits only the name.
  - *Change:*
    - The column header gets the ComingSoon badge (column kept).
    - Admin → `StatusBadge info`.
    - `lock` / `lock_open` + ConfirmDialog for suspend.
    - Relabel "تعديل الاسم".
    - Permission cards 1px border.
    - `Input` in the edit/PIN dialogs.
  - *Preserved:* All columns, actions and dialogs.

- **[UX-D63] High: Payroll and PayrollDetails.**
  - *Current:*
    - Up to 7 header buttons in a non-wrapping row (PayrollDetails:435-467).
    - Pending status uses the `error` icon.
    - Native checkboxes.
    - The empty state ignores active filters (Payroll:338).
    - BackButton label "الدفعات الجماعية" differs from the page title.
    - "نموذج Excel" duplicates the BulkImportPanel label.
  - *Change:*
    - `PageHeader` actions:
      - one primary state action (approve/execute/retry);
      - `Button secondary` "تصدير" opening a small menu with CSV and JSON (both kept);
      - "تعديل جماعي" secondary;
      - "حذف" `danger` last;
      - wraps under `md`.
    - `schedule` icon for pending.
    - Checkbox styled `accent-primary w-5 h-5` inside a 48px cell.
    - Filtered `EmptyState icon="search"`.
    - `routeMeta` label "الرواتب والدفعات الجماعية".
    - Both template buttons labelled "تنزيل نموذج Excel".
  - *Preserved:* Every action, both exports, both template buttons.

- **[UX-D64] Medium: Branches and BranchDetails.**
  - *Current:*
    - Spinner loading.
    - The card's chevron is on the leading side.
    - Mixed "—" / "-".
    - The search sits in a heavy card.
    - Phone renders when empty.
    - The edit dialog closes on failure.
  - *Change:*
    - Skeleton cards.
    - Whole card clickable (`Card onClick`, `press`) with the existing "عرض" button kept, chevron at the end (`rightIcon`, 20px, DS 9.5).
    - "—" everywhere.
    - Bare `Input` search.
    - Hide the empty phone row.
    - D04 dialog rules.
    - Chart axis tokens (C07).
  - *Preserved:* All.

- **[UX-D65] High: Developers.**
  - *Current:*
    - A third tab style (underline).
    - Code samples rendered RTL.
    - Active key/webhook cards fully filled with `success-container` + `border-2`.
    - Coloured stat numbers.
    - `grid-cols-3` on mobile.
    - Non-Enterprise users see three error states with retry.
    - Docs `prose` does nothing.
  - *Change:*
    - `SectionTabs`-style chips with `?tab=` (B10).
    - `dir="ltr"` code blocks on `surface-container-low`, `font-mono` (allowed for code), `rounded-np-md`, `overflow-x-auto`.
    - Raised cards + `StatusBadge`.
    - `StatCard` neutral.
    - `grid-cols-1 sm:grid-cols-3`.
    - Plan-gate with `EnterpriseUpsell` (same data shown to Enterprise).
    - Docs headings mapped to the type scale.
    - Revoke and delete via ConfirmDialog (D02).
    - URL validation inline via `Field error`.
  - *Preserved:* Keys, webhooks, docs, logs tab, all actions.

#### D8. Settings and utility pages

- **[UX-D70] High: Settings internal sub-navigation vs the main sidebar.**
  - *Current:*
    - Active item is `bg-primary text-on-primary` (ink fill), stronger than the main rail.
    - `px-4 py-3`, no `min-h-touch`, `font-medium`, `rounded-full`.
    - No `aria-current`.
    - On mobile six rows stack above the content (about 330px).
  - *Change:*
    - From `lg`, use the same rail look as `Sidebar`: `bg-primary-container text-on-primary-container`, filled icon when active, `min-h-touch`, `type-title-small`, `rounded-np-pill` (DS 9.17 rail note).
    - Below `lg`, use a horizontally scrolling `SectionTabs` chip row.
    - Panel headers share one `SectionCardHeader` (h2 `type-title-large` + subtitle `type-body-medium`) so heights match. Add the missing subtitles for "طريقة الدفع" and "سجل الفواتير".
  - *Preserved:* All six tabs and their content.

- **[UX-D71] Medium: Settings forms and fields.**
  - *Current:*
    - About 13 raw inputs with unlinked labels and toast-only validation.
    - Read-only phone and business-type fields look editable.
    - Custom toggle (D06).
    - Avatar is a hand-made 96px circle.
    - Store ID in `font-mono text-lg`.
    - Receipt preview in mono for Arabic.
    - Notifications and Receipt panels have no loading state.
    - Billing has fake "—" rows with hover.
    - "إنهاء الكل" is tonal.
  - *Change:*
    - `Input`/`Field` with inline errors.
    - Read-only fields use the DS 9.12 disabled look (`bg-surface-container/50`, `text-on-surface/38`) + a `lock` icon + the existing hint.
    - Toggles in `GroupedList` rows with `role="switch"`.
    - `Avatar size={72}` (hero, DS 9.11).
    - Store ID `type-title-medium font-numbers` in `<bdi>`.
    - Receipt preview `type-body-medium`, `font-numbers` on values only.
    - Skeletons for loading panels.
    - Billing history → `EmptyState` "سجل الفواتير غير متاح حالياً" (no hover).
    - "إنهاء الكل" → `variant="danger"` + `isLoading`.
  - *Preserved:* Every field, toggle, button and panel.

- **[UX-D72] Medium: Reminders.**
  - *Current:*
    - Error and empty states shown together.
    - The field icon overlaps text (`dir="ltr"` inputs with a start icon, 207-228).
    - Chips overflow.
    - Badge "cancelled" in red.
    - Filter label "مرسل" ≠ badge "تم الإرسال".
  - *Change:*
    - D01 states.
    - `Input` with `dir="ltr"` on the input only (icon stays logical start).
    - `AmountInput` for the amount.
    - Chips `overflow-x-auto`.
    - Cancelled → `neutral`.
    - Unify the wording to "تم الإرسال".
    - Header icon `notifications_active` (same as sidebar).
  - *Preserved:* All.

- **[UX-D73] Medium: TransactionCategories.**
  - *Current:*
    - Hex-alpha string concatenation (120, 147).
    - 32px unlabeled swatches.
    - Icon buttons without labels.
    - Stacked cards.
  - *Change:*
    - `color-mix(in srgb, c 10%, transparent)` (DS 9.9 @10%).
    - Swatches wrapped in 48px buttons with `aria-label` + `aria-pressed`.
    - `CircleIconButton`s.
    - Custom list as `GroupedList`.
    - Section headers DS 9.6 Small.
    - Mark the preset palette line `ds-allow` (user-chosen data).
  - *Preserved:* Presets, all CRUD.

- **[UX-D74] Low: ActivityLog.**
  - *Current:* Silent refresh errors; non-interactive rows have a hover; raw `entityType` in English; header icon mismatch.
  - *Change:*
    - `Banner` on refresh failure.
    - Remove the hover style only (rows unchanged).
    - Arabic label map with the raw value as fallback.
    - Header icon `history`.
    - IP in `<bdi class="font-numbers">`.
  - *Preserved:* All.

#### D9. Auth pages

- **[UX-D80] High: PIN entry ignores DS 9.18 and shows digits in clear.**
  - *Location:* `LoginPin.tsx:129-139`.
  - *Change:* A hidden numeric input plus a row of 16px dots, 12px gap: filled `primary`, remaining `outline`, all `error` on a wrong PIN, colour animated 200ms (DS 9.18/7).
  - *Preserved:* PIN length behaviour and the submit flow.
  - *Note:* The store code is collected but never sent (55, 65-68). That is a functional bug, listed in §4.

- **[UX-D81] Medium: Login, Register and ForgotPassword.**
  - *Current:*
    - Headings in body font at 700.
    - `text-lg` overrides `type-body-large` in fields.
    - The password field has no visibility toggle.
    - No `<form>` (Enter does not work on the phone step) and no `autocomplete`.
    - Logo mark differs from the sidebar mark.
    - Segmented control radius mismatch.
    - OTP has no paste support.
    - The ForgotPassword OTP step has no verify button.
    - Register stepper is unlabeled, uses a raw select and `max-w-2xl`.
  - *Change:*
    - `type-headline-large`/`type-title-large`.
    - Shared `Input` (password variant with visibility toggle, DS 9.12).
    - `<form onSubmit>` + `autocomplete="username|current-password|one-time-code"`.
    - Logo mark = the sidebar mark (40px `rounded-np-sm` lime, DS 2.4 brand moment), scaled 56px.
    - Login method switch → `Chip`s.
    - OTP paste fills all boxes; `dir="ltr"` row.
    - Add a primary "تحقق" button to ForgotPassword (added control; auto-submit kept).
    - Stepper with step labels + `aria-current="step"`.
    - `Select`.
    - Card width `max-w-md` for consistency.
  - *Preserved:* Every step and field.

- **[UX-D82] Medium: Test-OTP hints visible in the UI.**
  - *Location:* `Register.tsx:452-454`, `ForgotPassword.tsx:254-256` ("للاختبار، استخدم الرمز: 123456").
  - *Change:* Render only when `import.meta.env.DEV`. It stays available for development and is hidden from merchants. This needs your confirmation, since it changes production visibility (§4).

---

## 3. Approved execution scope (surgical, zero-regression)

### 3.0 Non-negotiable guardrails (apply to every phase)

1. **Zero backend or API impact.** Do not touch:
   - `src/react-app/services/*`
   - `src/worker/*`
   - `src/shared/*`
   - `contexts/AuthContext.tsx`
   - any endpoint, HTTP method, payload, query param sent to the server, response parsing, auth/CSRF logic, or form state/submit handler

   New UI may only call **existing** handlers with their **existing** arguments.
2. **Zero feature deletion or reordering.** Every button, input, tab, card and section stays in its current order. The page-header cards stay (A03 rejected). No buttons or labels are renamed.
   - The only removal is the **fixed overlay `BackButton` instance inside MainLayout pages** (B01, explicitly approved). Its destination moves to the Header's back button.
3. **Zero git operations.** No `add`, `commit`, `push`, `checkout`, `reset`, `stash` or any other state-changing command.
4. **Zero out-of-scope edits.** No dependency changes (`package.json` / lockfile untouched), no backend files, no `scripts/check-design-system.mjs`.
5. **One phase at a time, hard stop after each.**
   - Finish the phase.
   - Run `npm run build` (must pass with zero type/compile errors).
   - Deliver the verification guide (§3.3).
   - **Stop and wait for your explicit approval.**
6. **Fonts:** IBM Plex Sans (headings) and Readex Pro (body / Arabic), per DS 3.1 (confirmed).

### 3.1 Phases

#### Phase 0 + 0b: Gate (no `src/` changes)

- Write this document to `UX_UI_AUDIT_AND_PLAN.md` at the project root.
- Create `ux-preview.html` at the project root (spec §3.2).
- **Hard stop until you inspect the preview and approve Phase 1.**

#### Phase 1: Layout shell (safe only)

| Item | Files | Exact change |
|---|---|---|
| A01 | `components/Sidebar.tsx` | `<aside>`: replace `h-full … lg:static` with `h-dvh lg:sticky lg:top-0 lg:self-start lg:shrink-0`. Mobile drawer stays `fixed inset-y-0`. Nothing else in the rail changes. |
| A02 | `components/Header.tsx`, `components/Sidebar.tsx` | Header inner row `min-h-16` (64px); `border-b border-outline-variant` toggled by a passive scroll listener (`window.scrollY > 0`). Rail logo row `h-16 flex items-center px-5` with a bottom hairline. The store name moves to its own row directly under it, same text and style. |
| A05 | `styles/tokens.css`, `components/MainLayout.tsx` | Add `--np-nav-bar: 58px`. Replace the `58px+2rem` magic number with `var(--np-nav-bar) + 2 × var(--np-space-item)`, the same visual result. |
| A06 | `App.tsx`, new `pages/NotFound.tsx` | `<Route path="*">` inside the protected layout renders `EmptyState icon="search"` "الصفحة غير موجودة" + Button "العودة للرئيسية" → `/`. |

**Explicitly not done:** A03 (page wrappers and header cards unchanged), A04, A07.

#### Phase 2: Navigation and dead-ends (flows preserved)

**Shared pieces**

- **`navigation/routes.ts`: a read-only lookup** of `{ pattern, label, parent, section }` for every existing route.
  - Labels are exactly the existing sidebar and BackButton labels.
  - It is used only by the Header back button, `Breadcrumbs` and the sidebar `isActive`.
  - The Sidebar `navigation` array and FloatingNavBar `bottomTabs` stay as they are (no new sidebar items).

- **`SectionTabs`: extracted from the existing tab markup.**
  - Sources: `Customers.tsx:177-193` and `Invoices.tsx:221-235`.
  - Same labels, same order, same Enterprise gating (`getSubTabs`).
  - Restyled to DS 9.7 chip pills with `min-h-touch`.
  - Rendered **inside each page's existing header card**, in the same position Customers and Invoices use today.

**Items**

| Item | Files | Exact change |
|---|---|---|
| B01 | `Header.tsx`; the in-layout pages CreateInvoice, InvoiceDetails, RecurringInvoices (details view), POS, POSSuccess, POSHistory, CustomerDetails, EmployeeDetails, PayrollDetails, BranchDetails | The Header start slot shows one `CircleIconButton icon="arrow_back"` (DS 9.10/9.16, mirrored) whose target and label come from `routes.ts`, using the exact destinations the page BackButtons used. The `<BackButton>` element is removed from those 10 in-layout pages only. Auth pages and CustomerDisplay keep `BackButton`, changed from `fixed` to inline (see B09/D24). On `/pos` (top level) the Header shows no back button, as today; "الرئيسية" stays reachable via sidebar and breadcrumb root. |
| B02 | `components/Breadcrumbs.tsx` (new), `Header.tsx` | Breadcrumb trail after the back button from `md` up. Below `md` the back button shows only the parent label. Entity labels (invoice number, customer, employee, branch, batch names) come from data the page **already fetched**, through a tiny context setter; no new requests. |
| B03 | `Customers.tsx`, `Employees.tsx`, `Branches.tsx`, `Payroll.tsx`, `Developers.tsx`, `Sidebar.tsx` (`isActive` only) | `SectionTabs` inside each page's header card. `isActive('/customers')` also matches `/employees*`, `/branches*`, `/payroll*`, `/developers`. No new sidebar items. |
| B04 | `Invoices.tsx`, `RecurringInvoices.tsx` (list view), `PaymentLinks.tsx` | Same `SectionTabs` (كل الفواتير / الفواتير الدورية / روابط الدفع) inside each header card. |
| B05 | `RecurringInvoices.tsx:743`, `EmployeeReport.tsx:169`, `BranchReport.tsx` upsell | `window.history.back()` → `navigate('/invoices')` / `navigate('/reports')`. Buttons unchanged. |
| B06 | `Header.tsx` | When the path is `/notifications`, the bell button gets `bg-surface-container-high` + `aria-current="page"`. Notification click behaviour unchanged. |
| B07 | `POS.tsx` | When a payment sub-screen opens, push one history entry. A `popstate` listener calls the **existing** cancel/back handler of that sub-screen (the same function its "إلغاء"/"رجوع" button calls). No new API calls and no changes to session logic. |
| B08 (limited) | `POS.tsx:219`, `Invoices.tsx` | "QR ثابت": `ComingSoon` treatment instead of navigating to the nonexistent `/pos/qr` (tile kept, label unchanged). Invoices: on mount, read `?status=` into the **existing** status-filter state. The request is then identical to the one sent when the user clicks that status chip. **Nothing else in B08.** |
| B09 | `Login.tsx`, `Register.tsx`, `LoginPin.tsx`, `ForgotPassword.tsx`, `BackButton.tsx` | `BackButton` becomes inline (not `fixed`), at the top of the card, as a `CircleIconButton`-style pill. Login stays pointing to `/`; all other targets and labels are unchanged. The in-card links stay. |
| B10 | `Settings.tsx`, `Developers.tsx` | Settings: `setSearchParams({tab}, { replace: true })`; unknown `?tab=` falls back to `profile`. Developers: tab mirrored to `?tab=` the same way (client-only URL; not sent to the server). |

**Not done:** B08 relabels and retargets ("تحويل", "آخر عملية", Dashboard rows, POSHistory `from`, BranchDetails "إضافة موظف", report row links), the optional sidebar items.

#### Phase 3: Icons, emojis and contrast

| Item | Files | Exact change |
|---|---|---|
| Registry | `components/ui/icon-names.ts` | Add `autorenew`, `link_off`, `lock_open`, `remove`, `block`, `print`/`share` (both already present; verified at implementation). Build-time only, no new dependency. |
| C01 | RecurringInvoices 182,206,696; PaymentLinks 174; InvoiceDetails 305-315; CustomerDetails 185-187,412; EmployeeDetails 422; POSSuccess 77; CustomerDisplay 136 | Emoji → `EmptyState` / `IconBadge` / `Icon` as tabled in C01. Text copy unchanged; 🎉 removed from the two headings (text kept). |
| C02 | Transactions 201-205; Dashboard 444-448; upsell lists in Employees, Payroll, Branches, EmployeeReport, BranchReport, RecurringInvoices; Register 187-199; EmployeeDetails 559; BulkAdjustDialog 227,320; Wallet 243 | Glyph → `Icon` / `IconBadge` as tabled in C02. Same positions, same text. |
| C03 | `Button.tsx`; InvoiceDetails 252-256 | `isLoading` keeps `children` visible and prepends `<Icon name="progress_activity" size={20} className="animate-spin">` (no more generic "جاري التحميل..."). Inline kebab SVG → `CircleIconButton icon="more_vert" label="المزيد"` with the same menu. |
| C04 | Invoices 400; InvoiceDetails 276,513; Transactions 610,613; CustomerDetails 568; Payroll 200; PayrollDetails 361,373,517; Developers 410,537,1086; YearlyReport 199,267,332; EmployeeDetails 206-224 | Glyph swaps only: `print`, `share`, `schedule`, `block`, `info`, `trending_down` when the value is below 0, `lock_open`. |
| C07 | Reports 313-314,359-360; BranchDetails 391,404,419,432-433,320-321; Developers 914,1072; Wallet 329; InvoiceDetails 459; TransactionCategories 211-218 | Colour-class fixes only, as tabled in C07. |

**Not done:** C05, C06, C08, C09.

#### Phase 4: Critical UX safety fixes

- **`components/ui/ConfirmDialog.tsx` (new).** Wraps the shared `Dialog`.

- **D02: confirmation before an existing action runs.** The confirm button calls the **existing** handler unchanged.

| Location | Action confirmed |
|---|---|
| Transactions 616-626 | Refund (amount + customer in the text) |
| PaymentLinks 148-163 | Cancel link |
| Developers 463 | Revoke key |
| Developers 626 | Delete webhook |
| Notifications 256 | Delete |
| EmployeeDetails 206 | Suspend only |

- **D02: replacing native dialogs.**
  - `window.confirm` in RecurringInvoices:66, Reminders:72 and TransactionCategories:72 → `ConfirmDialog`.
  - `alert()` in Register:43 → the existing `showToast('error', …)`.

- **D24 (`CustomerDisplay.tsx`).**
  - BackButton → inline `CircleIconButton icon="close" label="إغلاق شاشة العميل"`. It calls `window.close()` and falls back to `navigate('/pos')`.
  - Render `QRCodeSVG` (already a dependency, used in POS) **only if the session data the page already polls contains a QR payload**. Otherwise keep the current placeholder. No new requests.

- **D30 (limited).** In the invoice row menu, "طباعة" navigates to `/invoices/:id?print=1`. `InvoiceDetails` calls `window.print()` once its existing data load finishes. The menu item and label are unchanged.

- **D31 (limited).** CreateInvoice preview `sticky top-6` → `sticky top-[calc(64px+var(--np-space-screen-y))]`, so it clears the 64px Header.

- **D82.** Wrap the test-OTP hint in `import.meta.env.DEV` (Register:452-454, ForgotPassword:254-256).

- **Unify ComingSoon and EmptyState styling, without layout changes.**
  - Add the `ComingSoon` helper and apply it to existing coming-soon controls **in place**:
    - DS 2.5 disabled alpha (`/38`) instead of `opacity-50`/`opacity-60`.
    - A visible `type-body-small text-on-surface-variant` hint where today's reason is only in `title=`: Wallet 214-233, EmployeeDetails 361,371.
    - "غير متاح حالياً" text recoloured to neutral `text-on-surface-variant` (DS 2.2) where it currently uses success/error colours.
  - Existing labels, including "(قريباً)", are **not renamed**.
  - Hand-rolled empty blocks are swapped for `EmptyState` with the same title, description and action, in the same position:
    - RecurringInvoices 180-192
    - PaymentLinks 172-181
    - POSHistory 285
    - Notifications 200-212
    - Branches 283-296
    - Employees 310-323
    - Payroll 338-351
    - CustomerDetails 381-385
    - PayrollDetails 594-598
    - SalesReport 202-205

**Explicitly dropped or deferred:**
- C05, C06, C09
- A03, A04, A07
- B08 (rest)
- D01 (beyond the empty-state swap), D03 (beyond the above), D04, D05, D06
- D10, D11, D12, D13
- D20, D21, D22, D23
- D32, D33, D34
- D40, D41, D42, D43
- D50, D51, D52
- D60, D61, D62, D63, D64, D65
- D70, D71, D72, D73, D74
- D80, D81

### 3.2 `ux-preview.html` specification (Phase 0b)

**File and dependencies**
- `ux-preview.html` at the project root: a single file with inline CSS and vanilla JS.
- External requests: Google Fonts (the same URL as `index.html`) and Material Symbols (Rounded/Outlined, `FILL` axis for filled vs outlined).
- `<html lang="ar" dir="rtl">`.

**Tokens and type**
- `:root`, `[data-theme="dark"]` and the size/radius/motion token blocks are copied verbatim from `src/react-app/styles/tokens.css`.
- The `type-*` classes are generated from the `tailwind.config.js` `typeScale` values.
- No other colour literals, apart from the fixed white/black QR exception already marked `ds-allow` in the app.

**Switcher**
- A floating pill at the bottom-start: `surface-container-lowest`@95% + 1px `outline-variant`.
- Controls:
  - theme: فاتح / داكن;
  - screen: الإعدادات / الفواتير الدورية / العملاء / الحوارات والتنبيهات;
  - a قبل / بعد toggle.
- **"بعد" shows exactly what the approved phases produce, nothing from deferred items.**

**Shell**
- The real rail: 11 items, store name, plan tile.
- Header with back, breadcrumbs, theme toggle, bell, avatar.
- Long content so sticky and full height can be checked.
- "قبل" reproduces today's half-height static rail, the text "رجوع" and the fixed overlapping BackButton.

**Screen 1: الإعدادات**
- *After:*
  - Full-height sticky rail (A01).
  - 64px aligned Header + scroll hairline (A02).
  - Settings sub-nav and read-only fields **unchanged** (D70/D71 deferred).
  - "تغيير الصورة (قريباً)" / "رفع شعار (قريباً)" with the unified ComingSoon look: 38% alpha + visible hint, same labels.
- *Before:* the current look.

**Screen 2: الفواتير الدورية**
- *After:*
  - Header back circle + breadcrumbs `الفواتير › الفواتير الدورية` (B01/B02).
  - Existing white header card with its title, subtitle and "فاتورة دورية جديدة" button, plus `SectionTabs` inside the card (B04).
  - `EmptyState` with the `autorenew` icon replacing 🔄, with the original copy and action (C01).
- *Before:* the emoji, no tabs, double back controls.

**Screen 3: العملاء / الموظفين / الرواتب**
- The sidebar "العملاء" item is active on every tab (B03).
- Existing header card with `SectionTabs` (العملاء / الموظفين / الفروع / الرواتب / المطورين). Clicking a tab switches the title, breadcrumb and sample table.
- Upsell feature lists use `check` icons instead of ✓ (C02).

**Screen 4: الحوارات والتنبيهات**
- Live `ConfirmDialog`: refund (danger) and delete link.
- `Button` `isLoading` with its label kept (C03).
- `StatusBadge` × 5 and the `CountBadge`/`Dot` (existing components, for reference).
- `ComingSoon` on filled and tonal buttons.
- `EmptyState`.
- Toast samples (existing styling).
- The `Banner` component is not part of the approved scope, so it is shown as "مؤجل" (deferred), clearly labelled.

**Responsive**
- Below 1024px: drawer + floating nav bar.
- `prefers-reduced-motion` respected.

**Verification**
- Open the file in the browser pane at 375 and 1280 widths, in both themes, and check every switcher state.

### 3.3 Verification guide delivered after every phase ("How to Verify / كيفية معاينة التعديلات")

After each phase, the report contains:

1. **Files modified.** The exact paths, and confirmation that no file under `services/`, `contexts/AuthContext.tsx`, `src/worker`, `src/shared` or `package.json` changed, checked with a read-only `git status --porcelain` / `git diff --stat`.
2. **Build result.** `npm run build` output (pass/fail).
3. **One block per affected screen:**
   - **Screen name (Arabic)**
   - **URL:** `http://localhost:<port>/merchant/...`
   - **Click path:** for example Sidebar «الفواتير» → tab «الفواتير الدورية» → (empty list) …
   - **What to verify:** the exact visual or behavioural change, plus "API unchanged". In DevTools → Network, the same requests fire with the same method, URL and payload as before.

The per-phase screen lists are pre-drafted below and finalised with the real port at the end of each phase.

**Phase 1**

| Screen | URL | What to verify |
|---|---|---|
| الإعدادات | `/merchant/settings` | Scroll: the rail stays full height and pinned; the hairline appears under the Header. |
| العمليات | `/merchant/transactions` | Long page, the same rail check. |
| Mobile | 375px | The drawer opens from «القائمة»; the last item clears the floating bar. |
| 404 | `/merchant/xyz` | Not-found screen with a button back to home. |

**Phase 2**

| Screen | URL | What to verify |
|---|---|---|
| الفواتير الدورية | `/merchant/invoices/recurring` | Tabs and breadcrumb. |
| روابط الدفع | `/merchant/invoices/payment-links` | Tabs. |
| إنشاء فاتورة | `/merchant/invoices/create` | One back button, nothing overlapping the bell. |
| تفاصيل الفاتورة | `/merchant/invoices/:id` | Breadcrumb shows the invoice number. |
| الموظفين | `/merchant/employees` | Tabs; «العملاء» highlighted. |
| الفروع | `/merchant/branches` | Tabs; «العملاء» highlighted. |
| الرواتب | `/merchant/payroll` | Tabs; «العملاء» highlighted. |
| المطورين | `/merchant/developers` | Tabs; «العملاء» highlighted. |
| الإشعارات | `/merchant/notifications` | Bell active. |
| نقطة البيع | `/merchant/pos` | Enter amount → payment → browser back returns to the keypad. |
| الإعدادات | `/merchant/settings?tab=security` | Back button leaves Settings in one step. |
| تسجيل الدخول | `/merchant/login` | Inline back button. |
| الفواتير | `/merchant/invoices?status=pending` | The «معلقة» chip is preselected. |

**Phase 3**
- Every location in C01/C02: no emoji or glyph left.
- Reports tiles in light mode; BranchDetails and Developers checkboxes in dark mode.
- Every button spinner keeps its label.

**Phase 4**
- Each confirm dialog: Cancel does nothing and sends no network request; Confirm sends exactly the original request.
- CustomerDisplay: close button.
- Invoice row print.
- CreateInvoice preview below the Header.
- Register/ForgotPassword in a production build (`npm run build && npm run preview`): no test-code hint.
- ComingSoon controls in Wallet, Settings, EmployeeDetails.
- Each swapped EmptyState.

---

## 4. Decisions and notes

**Decisions resolved by you:**
- Fonts: IBM Plex Sans + Readex Pro.
- No new sidebar items.
- Login back button stays pointing to `/`.
- Test-OTP hint is DEV-only.
- Header cards kept.

**Functional bugs noticed** (outside this scope; not fixed unless you ask):
- LoginPin collects a store code it never sends.
- The Register resend timer freezes after one use (`useState(setInterval)`, 287-300).
- ForgotPassword interval is not cleared on unmount.
- InvoiceDetails timeline fabricates a "sent" timestamp.

**Untouched:** `pages/Home.tsx`, which is unrouted.

