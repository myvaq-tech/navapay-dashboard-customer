/**
 * Payroll / bulk-transfer helpers shared by the create modal, the details page and the bulk
 * adjustment dialog. The server is the authority for every rule here; these mirror it so the
 * merchant sees problems and previews instantly.
 */
import type { AdjustDirection, AdjustKind, ImportErrorCode, ImportPreview } from '../services/payroll.service';

/** Same limits as the API (bulk-transfer.constants.ts). */
export const BULK_MAX_ITEM_AMOUNT = 1_000_000_000;
export const BULK_MAX_ITEMS = 5_000;
export const BULK_IMPORT_MAX_FILE_BYTES = 5 * 1024 * 1024;

const ARABIC_DIGITS = /[٠-٩۰-۹]/g;

export function toLatinDigits(text: string): string {
  return text.replace(ARABIC_DIGITS, (d) => {
    const code = d.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

/**
 * Syrian mobile in the API's stored form (+9639XXXXXXXX), or null when the input is not one.
 * Mirrors normalizePhone() on the server: 09…, 9… (9 digits), 963…, 00963…, +963….
 */
export function normalizeSyrianMobile(input: string): string | null {
  const text = toLatinDigits(input).replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(text)) return null;
  let digits = text.replace(/\D/g, '');
  if (!text.startsWith('+')) {
    if (digits.startsWith('00')) digits = digits.slice(2);
    else if (digits.startsWith('963')) { /* has country code */ }
    else if (digits.startsWith('0')) digits = '963' + digits.slice(1);
    else if (digits.length === 9) digits = '963' + digits;
  }
  const phone = '+' + digits;
  return /^\+9639\d{8}$/.test(phone) ? phone : null;
}

/** 0933 123 456 style for display of a stored +9639XXXXXXXX number. */
export function formatSyrianMobile(phone: string): string {
  return /^\+9639\d{8}$/.test(phone) ? '0' + phone.slice(4) : phone;
}

/** Whole SYP amount entered by the merchant, or null. Accepts Arabic digits and thousands separators. */
export function parseWholeAmount(input: string | number): number | null {
  const text = toLatinDigits(String(input)).replace(/[\s,٬]/g, '');
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return value >= 1 && value <= BULK_MAX_ITEM_AMOUNT ? value : null;
}

/** Validation message for one recipient (manual entry / inline edit), or null when valid. */
export function recipientError(r: { name: string; phone: string; amount: number | string }): string | null {
  if (!r.name.trim()) return 'الاسم مطلوب';
  if (r.name.trim().length > 255) return 'الاسم أطول من 255 حرفاً';
  if (!normalizeSyrianMobile(r.phone)) return 'رقم الجوال يجب أن يكون رقم جوال سوري (09xxxxxxxx)';
  const amount = parseWholeAmount(r.amount);
  if (amount === null) return 'المبلغ يجب أن يكون رقماً صحيحاً أكبر من صفر بالليرة السورية';
  return null;
}

/** Phones that appear more than once (normalized), for duplicate warnings. */
export function duplicatePhones(phones: string[]): Set<string> {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const raw of phones) {
    const phone = normalizeSyrianMobile(raw) ?? raw;
    if (seen.has(phone)) dup.add(phone);
    seen.add(phone);
  }
  return dup;
}

/** Import mode state of the create modal: server preview + the (editable) accepted rows */
export interface ImportRow {
  key: string;
  rowNumber: number;
  name: string;
  phone: string;
  amount: string;
}

export interface ImportState {
  preview: ImportPreview | null;
  rows: ImportRow[];
  /** The merchant confirmed creating the batch without the rows that failed validation */
  ignoreInvalid: boolean;
}

export const EMPTY_IMPORT_STATE: ImportState = { preview: null, rows: [], ignoreInvalid: false };

export const IMPORT_ERROR_LABELS: Record<ImportErrorCode, string> = {
  NAME_REQUIRED: 'الاسم مطلوب',
  NAME_TOO_LONG: 'الاسم أطول من 255 حرفاً',
  PHONE_REQUIRED: 'رقم الجوال مطلوب',
  PHONE_INVALID: 'رقم جوال سوري غير صالح',
  PHONE_SCIENTIFIC: 'رقم الجوال بصيغة علمية (مثل 9.33E+08): نسّق العمود كنص',
  AMOUNT_REQUIRED: 'المبلغ مطلوب',
  AMOUNT_NOT_NUMBER: 'المبلغ ليس رقماً',
  AMOUNT_NOT_POSITIVE: 'المبلغ يجب أن يكون أكبر من صفر',
  AMOUNT_NOT_WHOLE: 'المبلغ يجب أن يكون بدون كسور',
  AMOUNT_TOO_LARGE: 'المبلغ أكبر من الحد المسموح',
  INVALID: 'قيمة غير صالحة',
};

// ============================================
// Bulk adjustment mirror (integer math only)
// ============================================

export interface LocalAdjustRow {
  itemId: string;
  before: number;
  after: number;
  blocked: boolean;
}

/** a / b rounded half away from zero (matches decimal.js ROUND_HALF_UP on the server). */
function divRoundHalfUp(a: bigint, b: bigint): bigint {
  const negative = a < 0n !== b < 0n;
  const absA = a < 0n ? -a : a;
  const absB = b < 0n ? -b : b;
  const q = (absA * 2n + absB) / (absB * 2n);
  return negative ? -q : q;
}

/** "10.5" → 1050 (hundredths), or null when not a positive number with ≤ 2 decimals. */
function toHundredths(value: string): bigint | null {
  const m = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(toLatinDigits(value.trim()));
  if (!m) return null;
  const v = BigInt(m[1]) * 100n + BigInt((m[2] ?? '').padEnd(2, '0'));
  return v > 0n ? v : null;
}

/** Validation message for the adjustment value, or null. */
export function adjustValueError(kind: AdjustKind, direction: AdjustDirection, value: string): string | null {
  if (!value.trim()) return 'أدخل قيمة التعديل';
  const hundredths = toHundredths(value);
  if (hundredths === null) return kind === 'percent' ? 'أدخل نسبة موجبة بخانتين عشريتين كحد أقصى' : 'أدخل مبلغاً موجباً';
  if (kind === 'fixed' && hundredths % 100n !== 0n) return 'المبلغ الثابت يجب أن يكون بدون كسور';
  if (kind === 'fixed' && hundredths > BigInt(BULK_MAX_ITEM_AMOUNT) * 100n) return 'المبلغ أكبر من الحد المسموح';
  if (kind === 'percent' && direction === 'decrease' && hundredths > 10000n) return 'لا يمكن أن يتجاوز النقصان 100%';
  if (kind === 'percent' && direction === 'increase' && hundredths > 100000n) return 'لا يمكن أن تتجاوز الزيادة 1000%';
  return null;
}

/**
 * Instant client preview. Amounts are converted to integer piastres and the result rounded half-up
 * to whole SYP with BigInt, so no floating-point step can disagree with the server.
 */
export function adjustLocally(
  items: Array<{ id: string; amount: number }>,
  kind: AdjustKind,
  direction: AdjustDirection,
  value: string,
): LocalAdjustRow[] | null {
  if (adjustValueError(kind, direction, value)) return null;
  const v = toHundredths(value)!;
  const sign = direction === 'increase' ? 1n : -1n;
  return items.map((item) => {
    const beforeCents = BigInt(Math.round(item.amount * 100));
    const after = kind === 'fixed'
      ? divRoundHalfUp(beforeCents + sign * v, 100n)
      : divRoundHalfUp(beforeCents * (10000n + sign * v), 1_000_000n);
    const afterNumber = Number(after);
    return {
      itemId: item.id,
      before: item.amount,
      after: afterNumber,
      blocked: afterNumber <= 0 || afterNumber > BULK_MAX_ITEM_AMOUNT,
    };
  });
}
