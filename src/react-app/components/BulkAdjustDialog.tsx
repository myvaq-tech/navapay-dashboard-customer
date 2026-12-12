import { useEffect, useMemo, useRef, useState } from 'react';
import Button from './Button';
import Input from './Input';
import Amount from './ui/Amount';
import Card from './ui/Card';
import Chip from './ui/Chip';
import Dialog from './ui/Dialog';
import { Icon } from './ui/Icon';
import { StatusBadge } from './ui/Badge';
import { DataTable, THead, Th, Tr, Td } from './ui/Table';
import { getErrorMessage, payrollService } from '../services';
import {
  isBulkConflict,
  isFloorViolation,
  type AdjustDirection,
  type AdjustKind,
  type AdjustPreview,
} from '../services/payroll.service';
import { useToast } from '../contexts/ToastContext';
import { adjustLocally, adjustValueError } from '../utils/bulkPayroll';

export interface AdjustableRecipient {
  id: string;
  name: string;
  amount: number;
}

export interface AppliedAdjustment {
  /** Amounts before the change, for undo */
  previous: Array<{ itemId: string; amount: number }>;
  description: string;
}

interface BulkAdjustDialogProps {
  open: boolean;
  onClose: () => void;
  transferId: string;
  version: number;
  recipients: AdjustableRecipient[];
  selectedIds: ReadonlySet<string>;
  onApplied: (result: AppliedAdjustment) => void | Promise<void>;
  /** 409: the batch changed elsewhere or is no longer a draft; the page reloads it */
  onConflict: () => void | Promise<void>;
}

const MAX_ROWS = 200;
const formatNumber = (n: number) => new Intl.NumberFormat('ar-SY-u-nu-latn').format(n);
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + formatNumber(Math.abs(n));

export default function BulkAdjustDialog({
  open,
  onClose,
  transferId,
  version,
  recipients,
  selectedIds,
  onApplied,
  onConflict,
}: BulkAdjustDialogProps) {
  const { showToast } = useToast();
  const [direction, setDirection] = useState<AdjustDirection>('increase');
  const [kind, setKind] = useState<AdjustKind>('percent');
  const [value, setValue] = useState('');
  const [scope, setScope] = useState<'all' | 'selected'>(selectedIds.size > 0 ? 'selected' : 'all');
  const [serverPreview, setServerPreview] = useState<{ key: string; data: AdjustPreview } | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const requestSeq = useRef(0);

  // Reset when reopened
  useEffect(() => {
    if (open) {
      setDirection('increase');
      setKind('percent');
      setValue('');
      setScope(selectedIds.size > 0 ? 'selected' : 'all');
      setServerPreview(null);
      setPreviewError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const targets = useMemo(
    () => (scope === 'selected' ? recipients.filter((r) => selectedIds.has(r.id)) : recipients),
    [scope, recipients, selectedIds],
  );
  const itemIds = scope === 'selected' ? targets.map((r) => r.id) : undefined;
  const valueError = value ? adjustValueError(kind, direction, value) : null;
  const paramsKey = JSON.stringify({ direction, kind, value, itemIds, version });

  // Instant local preview (integer math), replaced by the server's numbers once they arrive
  const localRows = useMemo(() => adjustLocally(targets, kind, direction, value), [targets, kind, direction, value]);

  // Debounced server preview: the server is the authority for what will be saved
  useEffect(() => {
    const seq = ++requestSeq.current;
    if (!open || !value || valueError || targets.length === 0) {
      setIsPreviewing(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      setIsPreviewing(true);
      setPreviewError(null);
      try {
        const data = await payrollService.previewAdjustment(transferId, {
          direction,
          mode: kind,
          value,
          itemIds,
          expectedVersion: version,
        });
        if (seq === requestSeq.current) setServerPreview({ key: paramsKey, data });
      } catch (error) {
        if (seq !== requestSeq.current) return;
        if (isBulkConflict(error)) {
          showToast('warning', 'تم تعديل الدفعة من مكان آخر أو تغيّرت حالتها، تم تحديث البيانات', 6000);
          await onConflict();
          return;
        }
        setPreviewError(getErrorMessage(error, 'تعذّرت معاينة التعديل'));
      } finally {
        if (seq === requestSeq.current) setIsPreviewing(false);
      }
    }, 400);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, paramsKey]);

  const serverFresh = serverPreview?.key === paramsKey ? serverPreview.data : null;

  // Rows shown: server rows when fresh, local otherwise
  const rows = useMemo(() => {
    const names = new Map(recipients.map((r) => [r.id, r.name]));
    const list = serverFresh
      ? serverFresh.rows.map((r) => ({ itemId: r.itemId, name: r.recipientName ?? names.get(r.itemId) ?? '', before: r.before, after: r.after, blocked: r.blocked }))
      : (localRows ?? []).map((r) => ({ ...r, name: names.get(r.itemId) ?? '' }));
    // Blocked rows first so they cannot be missed
    return [...list].sort((a, b) => Number(b.blocked) - Number(a.blocked));
  }, [serverFresh, localRows, recipients]);

  const blockedCount = rows.filter((r) => r.blocked).length;

  // Whole-batch summary before → after
  const summary = useMemo(() => {
    if (serverFresh) return serverFresh.summary;
    const before = recipients.reduce((s, r) => s + r.amount, 0);
    const afterById = new Map((localRows ?? []).map((r) => [r.itemId, r.after]));
    const after = recipients.reduce((s, r) => s + (afterById.get(r.id) ?? r.amount), 0);
    const n = recipients.length;
    return {
      before: { count: n, total: before, average: n ? before / n : 0 },
      after: { count: n, total: after, average: n ? after / n : 0 },
      delta: after - before,
    };
  }, [serverFresh, localRows, recipients]);

  const canApply =
    !!serverFresh && !isPreviewing && !isApplying && blockedCount === 0 && targets.length > 0 && !valueError;

  const describe = () =>
    `${direction === 'increase' ? 'زيادة' : 'نقصان'} ${kind === 'percent' ? `${value}%` : `${formatNumber(Number(value))} ل.س`} على ${targets.length} مستلم`;

  const handleApply = async () => {
    if (!canApply) return;
    setIsApplying(true);
    const previous = targets.map((r) => ({ itemId: r.id, amount: r.amount }));
    try {
      await payrollService.applyAdjustment(transferId, { direction, mode: kind, value, itemIds, expectedVersion: version });
      showToast('success', `تم تطبيق التعديل: ${describe()}`);
      await onApplied({ previous, description: describe() });
      onClose();
    } catch (error) {
      if (isBulkConflict(error)) {
        showToast('warning', 'تم تعديل الدفعة من مكان آخر أو تغيّرت حالتها، لم يُحفظ التعديل وتم تحديث البيانات', 6000);
        await onConflict();
        onClose();
      } else if (isFloorViolation(error)) {
        setServerPreview(null);
        showToast('error', 'بعض المبالغ ستصبح صفراً أو سالبة، راجع الصفوف المميزة', 6000);
      } else {
        showToast('error', getErrorMessage(error, 'فشل تطبيق التعديل'), 6000);
      }
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => { if (!isApplying) onClose(); }}
      title="تعديل جماعي للمبالغ"
      description="زيادة أو نقصان بمبلغ ثابت أو نسبة مئوية، مع معاينة قبل الحفظ"
      size="xl"
      dismissible={!isApplying}
      footer={<>
        <Button variant="outline" fullWidth onClick={onClose} disabled={isApplying}>إلغاء</Button>
        <Button fullWidth onClick={handleApply} isLoading={isApplying} disabled={!canApply}>
          {blockedCount > 0 ? `لا يمكن التطبيق (${blockedCount} صف محجوب)` : 'تأكيد وتطبيق التعديل'}
        </Button>
      </>}
    >
      <div className="space-y-5">
        {/* Scope */}
        <div className="space-y-2">
          <p className="type-label-large text-on-surface-variant">النطاق</p>
          <div className="flex flex-wrap gap-2">
            <Chip selected={scope === 'all'} onClick={() => setScope('all')}>
              كل المستلمين (<bdi>{recipients.length}</bdi>)
            </Chip>
            <Chip selected={scope === 'selected'} onClick={() => setScope('selected')} disabled={selectedIds.size === 0}>
              المحددون (<bdi>{selectedIds.size}</bdi>)
            </Chip>
          </div>
        </div>

        {/* Direction + type + value */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
          <div className="space-y-2">
            <p className="type-label-large text-on-surface-variant">الاتجاه</p>
            <div className="flex gap-2">
              <Chip selected={direction === 'increase'} onClick={() => setDirection('increase')}>
                <Icon name="add" size={18} className="me-1" />زيادة
              </Chip>
              <Chip selected={direction === 'decrease'} onClick={() => setDirection('decrease')}>
                <span aria-hidden className="me-1">−</span>نقصان
              </Chip>
            </div>
          </div>
          <div className="space-y-2">
            <p className="type-label-large text-on-surface-variant">نوع التعديل</p>
            <div className="flex gap-2">
              <Chip selected={kind === 'percent'} onClick={() => setKind('percent')}>
                <Icon name="percent" size={18} className="me-1" />نسبة
              </Chip>
              <Chip selected={kind === 'fixed'} onClick={() => setKind('fixed')}>مبلغ ثابت</Chip>
            </div>
          </div>
          <Input
            label={kind === 'percent' ? 'النسبة (%)' : 'المبلغ (ل.س)'}
            dir="ltr"
            inputMode="decimal"
            className="font-numbers"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={kind === 'percent' ? '10' : '5000'}
            error={valueError ?? undefined}
            hint={kind === 'percent' ? 'تُقرَّب النتيجة إلى أقرب ليرة (0.5 تُقرَّب للأعلى)' : undefined}
          />
        </div>

        {/* Summary before → after */}
        {value && !valueError && (
          <Card variant="tile" padding="none" className="p-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-center">
              <div>
                <p className="type-body-medium text-on-surface-variant mb-1">عدد المستلمين</p>
                <p className="type-title-large text-on-surface"><bdi>{summary.after.count}</bdi></p>
              </div>
              {(['total', 'average'] as const).map((k) => (
                <div key={k}>
                  <p className="type-body-medium text-on-surface-variant mb-1">{k === 'total' ? 'إجمالي المبلغ' : 'متوسط المبلغ'}</p>
                  <p className="type-body-medium text-on-surface-variant line-through">
                    <Amount value={formatNumber(Math.round(summary.before[k]))} currency="ل.س" />
                  </p>
                  <p className="type-title-large text-on-surface">
                    <Amount value={formatNumber(Math.round(summary.after[k]))} currency="ل.س" />
                  </p>
                </div>
              ))}
              <div>
                <p className="type-body-medium text-on-surface-variant mb-1">فرق الإجمالي</p>
                <p className={`type-title-large ${summary.delta < 0 ? 'text-error' : 'text-success'}`}>
                  <bdi dir="ltr">{signed(summary.delta)}</bdi> <span className="type-body-medium">ل.س</span>
                </p>
              </div>
            </div>
            <p className="type-body-small text-on-surface-variant mt-3 text-center flex items-center justify-center gap-2">
              {isPreviewing ? 'جارٍ التحقق من الأرقام على الخادم…' : serverFresh ? (
                <><Icon name="check" size={16} className="text-success" /> الأرقام مؤكدة من الخادم وهي ما سيُحفظ</>
              ) : 'معاينة فورية'}
            </p>
          </Card>
        )}

        {previewError && <p role="alert" className="type-body-medium text-error">{previewError}</p>}

        {blockedCount > 0 && (
          <div role="alert" className="flex items-start gap-3 p-4 bg-error-container rounded-np-md">
            <Icon name="error" size={20} className="text-error flex-shrink-0 mt-0.5" />
            <p className="type-body-medium text-on-surface">
              سيصبح مبلغ <bdi className="font-numbers">{blockedCount}</bdi> مستلم صفراً أو سالباً (أو أكبر من الحد المسموح).
              غيّر القيمة، أو اختر «المحددون» واستبعد هذه الصفوف.
            </p>
          </div>
        )}

        {/* Per-row diff */}
        {rows.length > 0 && (
          <div className="max-h-80 overflow-y-auto rounded-np-md">
            <DataTable>
              <THead>
                <tr>
                  <Th>الاسم</Th>
                  <Th>المبلغ الحالي</Th>
                  <Th><span className="sr-only">إلى</span></Th>
                  <Th>المبلغ الجديد</Th>
                  <Th>الفرق</Th>
                </tr>
              </THead>
              <tbody>
                {rows.slice(0, MAX_ROWS).map((r) => (
                  <Tr key={r.itemId} className={r.blocked ? 'bg-error-container/40' : undefined}>
                    <Td>
                      {r.name}
                      {r.blocked && <StatusBadge status="error" className="ms-2">سيصبح ≤ 0</StatusBadge>}
                    </Td>
                    <Td className="font-numbers">{formatNumber(r.before)}</Td>
                    <Td aria-hidden className="text-on-surface-variant">←</Td>
                    <Td className={`font-numbers font-bold ${r.blocked ? 'text-error' : ''}`}>{formatNumber(r.after)}</Td>
                    <Td className={`font-numbers ${r.after - r.before < 0 ? 'text-error' : 'text-success'}`}>
                      <bdi dir="ltr">{signed(r.after - r.before)}</bdi>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </DataTable>
          </div>
        )}
        {rows.length > MAX_ROWS && (
          <p className="type-body-small text-on-surface-variant">
            يُعرض أول {MAX_ROWS} صف (المحجوبة أولاً)؛ الإجماليات أعلاه تشمل كل المستلمين.
          </p>
        )}
      </div>
    </Dialog>
  );
}
