/**
 * Bidi helpers for Latin numbers inside Arabic (RTL) text (design system section 10).
 *
 * `.font-numbers` and <bdi> isolate a value, but the isolate still has an RTL base when it holds no
 * strong Latin letter, so a leading sign moves to the right of the digits ("1,000-", "963…+").
 */

/**
 * U+200E LEFT-TO-RIGHT MARK. Put it before a leading +/- so the sign stays on the left of the
 * Latin digits: `{LRM}{sign}{formatCurrency(x)}` renders "ل.س +1,000" in RTL (CLDR does the same).
 */
export const LRM = '‎';

/**
 * Wrap a value in FIRST STRONG ISOLATE … POP DIRECTIONAL ISOLATE for plain strings (toasts, template
 * literals), where a <bdi> element can't be used: "إلى +963…" keeps the "+" on the left.
 */
export function isolate(text: string | number | null | undefined): string {
  return `⁨${text ?? ''}⁩`;
}
