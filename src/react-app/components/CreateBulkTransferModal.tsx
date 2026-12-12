import { useState } from 'react';
import Button from './Button';
import Input from './Input';
import Amount from './ui/Amount';
import Card from './ui/Card';
import Chip from './ui/Chip';
import Dialog from './ui/Dialog';
import { Icon } from './ui/Icon';
import Select from './ui/Select';
import BulkImportPanel from './BulkImportPanel';
import type { BulkTransferSource, BulkTransferType } from '../services/payroll.service';
import {
  BULK_MAX_ITEMS,
  EMPTY_IMPORT_STATE,
  type ImportState,
  duplicatePhones,
  normalizeSyrianMobile,
  parseWholeAmount,
  recipientError,
} from '../utils/bulkPayroll';

interface ManualRecipient {
  id: string;
  name: string;
  phone: string;
  amount: string;
}

export interface NewBulkTransfer {
  name: string;
  type: BulkTransferType;
  source: BulkTransferSource;
  recipients: Array<{ name: string; phone: string; amount: number }>;
}

interface CreateBulkTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (transfer: NewBulkTransfer) => void | Promise<void>;
}

type Mode = 'manual' | 'import';

const emptyRecipient = (): ManualRecipient => ({ id: Date.now().toString() + Math.random(), name: '', phone: '', amount: '' });
const isBlank = (r: ManualRecipient) => !r.name.trim() && !r.phone.trim() && !r.amount.trim();

const typeLabels: Record<BulkTransferType, string> = {
  payroll: 'رواتب الموظفين',
  suppliers: 'دفعات الموردين',
  refunds: 'استرجاعات',
  other: 'أخرى',
};

export default function CreateBulkTransferModal({ isOpen, onClose, onSubmit }: CreateBulkTransferModalProps) {
  const [formData, setFormData] = useState<{ name: string; type: BulkTransferType }>({ name: '', type: 'payroll' });
  const [mode, setMode] = useState<Mode>('manual');
  const [recipients, setRecipients] = useState<ManualRecipient[]>([emptyRecipient()]);
  const [importState, setImportState] = useState<ImportState>(EMPTY_IMPORT_STATE);
  const [errors, setErrors] = useState({ name: '', recipients: '' });
  // Per-card errors are shown only after the first submit attempt
  const [showRowErrors, setShowRowErrors] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const addRecipient = () => setRecipients([...recipients, emptyRecipient()]);
  const removeRecipient = (id: string) => {
    if (recipients.length > 1) setRecipients(recipients.filter(r => r.id !== id));
  };
  const updateRecipient = (id: string, field: keyof ManualRecipient, value: string) =>
    setRecipients(recipients.map(r => (r.id === id ? { ...r, [field]: value } : r)));

  // Rows the merchant started filling count; a fully empty card is ignored (never a half-filled one)
  const filledManual = recipients.filter(r => !isBlank(r));
  const manualRowError = (r: ManualRecipient) => (isBlank(r) ? null : recipientError(r));
  const manualDuplicates = duplicatePhones(filledManual.map(r => r.phone));

  const importRows = importState.rows;
  const importDuplicates = duplicatePhones(importRows.map(r => r.phone));

  // Rows that will be sent, with their parsed amount (null = invalid)
  const activeRows = (mode === 'manual' ? filledManual : importRows).map(r => ({
    name: r.name.trim(),
    phone: normalizeSyrianMobile(r.phone),
    amount: parseWholeAmount(r.amount),
    error: recipientError(r),
  }));
  const validRows = activeRows.filter(r => !r.error);
  const totalAmount = validRows.reduce((sum, r) => sum + (r.amount ?? 0), 0);
  const averageAmount = validRows.length > 0 ? Math.round(totalAmount / validRows.length) : 0;
  const duplicateCount = mode === 'manual' ? manualDuplicates.size : importDuplicates.size;

  const validateForm = (): boolean => {
    const next = { name: '', recipients: '' };
    if (!formData.name.trim()) next.name = 'اسم الدفعة مطلوب';

    if (activeRows.length === 0) {
      next.recipients = mode === 'manual' ? 'يجب إضافة مستلم واحد على الأقل' : 'ارفع ملفاً يحتوي على مستلم صالح واحد على الأقل';
    } else if (activeRows.some(r => r.error)) {
      next.recipients = `يوجد ${activeRows.filter(r => r.error).length} مستلم ببيانات غير صحيحة، صحّحها أو احذفها`;
    } else if (activeRows.length > BULK_MAX_ITEMS) {
      next.recipients = `الحد الأقصى ${BULK_MAX_ITEMS} مستلم في الدفعة الواحدة`;
    } else if (mode === 'import' && (importState.preview?.invalidRows.length ?? 0) > 0 && !importState.ignoreInvalid) {
      next.recipients = 'يحتوي الملف على صفوف غير صالحة: أكّد تجاهلها أو صحّح الملف وارفعه مجدداً';
    }
    setErrors(next);
    setShowRowErrors(true);
    return !next.name && !next.recipients;
  };

  const reset = () => {
    setFormData({ name: '', type: 'payroll' });
    setMode('manual');
    setRecipients([emptyRecipient()]);
    setImportState(EMPTY_IMPORT_STATE);
    setErrors({ name: '', recipients: '' });
    setShowRowErrors(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !validateForm()) return;

    // ننتظر نتيجة الطلب: النافذة تُغلق عند النجاح فقط، وعند الفشل تبقى البيانات (رسالة الخطأ يعرضها onSubmit)
    setIsSubmitting(true);
    try {
      await onSubmit({
        name: formData.name.trim(),
        type: formData.type,
        source: mode === 'import' ? 'import' : 'manual',
        recipients: validRows.map(r => ({ name: r.name, phone: r.phone!, amount: r.amount! })),
      });
    } catch {
      return;
    } finally {
      setIsSubmitting(false);
    }
    reset();
    onClose();
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  // Same formatting as before (Intl, ar-SY with Latin digits); Amount only isolates it from the Arabic text.
  const formatNumber = (amount: number) => new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount);

  return (
    <Dialog
      open={isOpen}
      onClose={handleClose}
      title="إنشاء دفعة جماعية"
      description="أرسل دفعات متعددة في عملية واحدة"
      size="xl"
    >
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Basic Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label={<>اسم الدفعة <span className="text-error">*</span></>}
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={errors.name}
            placeholder="مثال: رواتب يناير 2026"
          />

          <Select
            label={<>نوع الدفعة <span className="text-error">*</span></>}
            value={formData.type}
            onChange={(e) => setFormData({ ...formData, type: e.target.value as BulkTransferType })}
          >
            {(Object.keys(typeLabels) as BulkTransferType[]).map(t => (
              <option key={t} value={t}>{typeLabels[t]}</option>
            ))}
          </Select>
        </div>
        <p className="type-body-small text-on-surface-variant -mt-3">
          كل المستلمين في الدفعة يتبعون النوع المختار: لا يمكن خلط أنواع مختلفة في دفعة واحدة.
        </p>

        {/* Entry mode */}
        <div aria-label="طريقة إدخال المستلمين" className="flex flex-wrap gap-2">
          <Chip selected={mode === 'manual'} onClick={() => setMode('manual')} disabled={isSubmitting}>
            <Icon name="edit" size={18} className="me-2" />
            إدخال يدوي
          </Chip>
          <Chip selected={mode === 'import'} onClick={() => setMode('import')} disabled={isSubmitting}>
            <Icon name="upload_file" size={18} className="me-2" />
            استيراد من ملف Excel / CSV
          </Chip>
        </div>

        {errors.recipients && (
          <p role="alert" className="type-body-medium text-error">{errors.recipients}</p>
        )}

        {mode === 'import' ? (
          <BulkImportPanel type={formData.type} state={importState} onChange={setImportState} disabled={isSubmitting} />
        ) : (
          <div>
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="type-title-large text-on-surface">المستلمون</h3>
                <p className="type-body-medium text-on-surface-variant">أضف الأشخاص أو الجهات التي ستستلم الدفعات</p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                leftIcon={<Icon name="add" size={20} />}
                onClick={addRecipient}
              >
                إضافة مستلم
              </Button>
            </div>

            <div className="space-y-3">
              {recipients.map((recipient, index) => {
                const rowError = showRowErrors ? manualRowError(recipient) : null;
                const normalized = normalizeSyrianMobile(recipient.phone);
                const duplicate = normalized !== null && manualDuplicates.has(normalized);
                return (
                  <Card key={recipient.id} variant="tile">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="type-title-small text-on-surface">مستلم #<bdi>{index + 1}</bdi></h4>
                      {recipients.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRecipient(recipient.id)}
                          aria-label="حذف المستلم"
                          className="press flex h-10 w-10 items-center justify-center rounded-full text-error hover:bg-error-container"
                        >
                          <Icon name="delete" size={20} />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <Input
                        label="الاسم"
                        type="text"
                        value={recipient.name}
                        onChange={(e) => updateRecipient(recipient.id, 'name', e.target.value)}
                        placeholder="أدخل الاسم"
                      />

                      <Input
                        label="رقم الجوال"
                        type="tel"
                        dir="ltr"
                        value={recipient.phone}
                        onChange={(e) => updateRecipient(recipient.id, 'phone', e.target.value)}
                        className="font-numbers"
                        placeholder="09xxxxxxxx"
                        maxLength={16}
                      />

                      <Input
                        label="المبلغ (ل.س)"
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={recipient.amount}
                        onChange={(e) => updateRecipient(recipient.id, 'amount', e.target.value)}
                        className="font-numbers"
                        placeholder="0"
                      />
                    </div>
                    {rowError && <p className="type-body-small text-error mt-2">{rowError}</p>}
                    {duplicate && (
                      <p className="type-body-small text-on-pending-container mt-2 flex items-center gap-1">
                        <Icon name="warning" size={16} />
                        هذا الرقم مكرر في الدفعة
                      </p>
                    )}
                  </Card>
                );
              })}
            </div>
          </div>
        )}

        {/* Summary */}
        <Card variant="tile" padding="none" className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
            <div>
              <p className="type-body-medium text-on-surface-variant mb-1">عدد المستلمين</p>
              <p className="type-headline-medium text-on-surface">
                <bdi>{validRows.length}</bdi>
              </p>
            </div>
            <div>
              <p className="type-body-medium text-on-surface-variant mb-1">إجمالي المبلغ</p>
              <p className="type-headline-medium text-on-surface">
                <Amount value={formatNumber(totalAmount)} currency="ل.س" />
              </p>
            </div>
            <div>
              <p className="type-body-medium text-on-surface-variant mb-1">متوسط المبلغ</p>
              <p className="type-headline-medium text-on-surface">
                <Amount value={formatNumber(averageAmount)} currency="ل.س" />
              </p>
            </div>
          </div>
          {duplicateCount > 0 && (
            <p className="type-body-small text-on-pending-container mt-4 text-center">
              تنبيه: يوجد <bdi>{duplicateCount}</bdi> رقم جوال مكرر. تأكد أن تكرار الدفع مقصود.
            </p>
          )}
        </Card>

        {/* Warning */}
        <div className="bg-pending-container text-on-pending-container rounded-np-md p-4">
          <p className="type-body-medium">
            <strong>تنبيه:</strong> تُنشأ الدفعة كمسودة ولا يُخصم أي مبلغ عند الإنشاء؛ يُخصم المبلغ الإجمالي من رصيدك عند تنفيذ الدفعة بعد الموافقة عليها.
            يمكنك تعديل المستلمين والمبالغ ما دامت الدفعة مسودة.
          </p>
        </div>

        {/* Buttons */}
        <div className="flex gap-2 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} fullWidth disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button type="submit" fullWidth disabled={isSubmitting}>
            {isSubmitting ? 'جاري الإنشاء...' : validRows.length > 0 ? `إنشاء الدفعة (${validRows.length} مستلم)` : 'إنشاء الدفعة'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
