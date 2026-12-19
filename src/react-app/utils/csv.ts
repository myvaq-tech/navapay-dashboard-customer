/**
 * CSV helpers shared by the payroll and reports exports.
 */

/** UTF-8 BOM so Excel opens Arabic text correctly */
export const CSV_BOM = '﻿';

/**
 * One CSV cell. With `guardFormula`, a value starting with = + - @ (or tab / CR) is prefixed with ' so
 * Excel does not run it as a formula. Only use it for free-text columns: numbers and dates must stay untouched.
 */
export const toCsvCell = (value: unknown, guardFormula = false): string => {
  let text = value === null || value === undefined ? '' : String(value);
  if (guardFormula && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
