import { useState } from 'react';
import Button from './Button';
import Input from './Input';
import Amount from './ui/Amount';
import Card from './ui/Card';
import Dialog from './ui/Dialog';
import { Icon } from './ui/Icon';
import Select from './ui/Select';

interface Recipient {
  id: string;
  name: string;
  phone: string;
  amount: number;
}

interface CreateBulkTransferModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (transfer: {
    name: string;
    type: 'payroll' | 'suppliers' | 'refunds' | 'other';
    recipients: Recipient[];
  }) => void | Promise<void>;
}

export default function CreateBulkTransferModal({ isOpen, onClose, onSubmit }: CreateBulkTransferModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    type: 'payroll' as 'payroll' | 'suppliers' | 'refunds' | 'other'
  });

  const [recipients, setRecipients] = useState<Recipient[]>([
    { id: '1', name: '', phone: '', amount: 0 }
  ]);

  const [errors, setErrors] = useState({
    name: '',
    recipients: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const addRecipient = () => {
    setRecipients([
      ...recipients,
      { id: Date.now().toString(), name: '', phone: '', amount: 0 }
    ]);
  };

  const removeRecipient = (id: string) => {
    if (recipients.length > 1) {
      setRecipients(recipients.filter(r => r.id !== id));
    }
  };

  const updateRecipient = (id: string, field: keyof Recipient, value: string | number) => {
    setRecipients(recipients.map(r =>
      r.id === id ? { ...r, [field]: value } : r
    ));
  };

  const validateForm = () => {
    const newErrors = {
      name: '',
      recipients: ''
    };

    if (!formData.name.trim()) {
      newErrors.name = 'اسم الدفعة مطلوب';
    }

    const validRecipients = recipients.filter(r =>
      r.name.trim() && r.phone.trim() && r.amount > 0
    );

    if (validRecipients.length === 0) {
      newErrors.recipients = 'يجب إضافة مستلم واحد على الأقل بمعلومات صحيحة';
    } else if (validRecipients.some(r => !/^[0-9+]+$/.test(r.phone) || r.phone.length > 20 || r.amount < 0.01)) {
      newErrors.recipients = 'رقم هاتف المستلم يجب أن يحتوي أرقاماً و + فقط، والمبلغ لا يقل عن 0.01';
    }

    setErrors(newErrors);
    return !newErrors.name && !newErrors.recipients;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (validateForm()) {
      const validRecipients = recipients.filter(r =>
        r.name.trim() && r.phone.trim() && r.amount > 0
      );

      // ننتظر نتيجة الطلب: النافذة تُغلق عند النجاح فقط، وعند الفشل تبقى البيانات (رسالة الخطأ يعرضها onSubmit)
      setIsSubmitting(true);
      try {
        await onSubmit({
          name: formData.name,
          type: formData.type,
          recipients: validRecipients
        });
      } catch {
        return;
      } finally {
        setIsSubmitting(false);
      }

      setFormData({ name: '', type: 'payroll' });
      setRecipients([{ id: '1', name: '', phone: '', amount: 0 }]);
      setErrors({ name: '', recipients: '' });
      onClose();
    }
  };

  const handleClose = () => {
    setFormData({ name: '', type: 'payroll' });
    setRecipients([{ id: '1', name: '', phone: '', amount: 0 }]);
    setErrors({ name: '', recipients: '' });
    onClose();
  };

  const totalAmount = recipients.reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  // Same formatting as before (Intl, ar-SY with Latin digits); Amount only isolates it from the Arabic text.
  const formatNumber = (amount: number) => new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount);

  const typeLabels = {
    payroll: 'رواتب الموظفين',
    suppliers: 'دفعات الموردين',
    refunds: 'استرجاعات',
    other: 'أخرى'
  };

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
            onChange={(e) => setFormData({ ...formData, type: e.target.value as 'payroll' | 'suppliers' | 'refunds' | 'other' })}
          >
            <option value="payroll">{typeLabels.payroll}</option>
            <option value="suppliers">{typeLabels.suppliers}</option>
            <option value="refunds">{typeLabels.refunds}</option>
            <option value="other">{typeLabels.other}</option>
          </Select>
        </div>

        {/* Recipients */}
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

          {errors.recipients && (
            <p className="type-body-medium text-error mb-3">{errors.recipients}</p>
          )}

          <div className="space-y-3">
            {recipients.map((recipient, index) => (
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
                    maxLength={10}
                  />

                  <Input
                    label="المبلغ (ل.س)"
                    type="number"
                    dir="ltr"
                    value={recipient.amount || ''}
                    onChange={(e) => updateRecipient(recipient.id, 'amount', Number(e.target.value))}
                    className="font-numbers"
                    placeholder="0"
                    min="0"
                  />
                </div>
              </Card>
            ))}
          </div>
        </div>

        {/* Summary */}
        <Card variant="tile" padding="none" className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
            <div>
              <p className="type-body-medium text-on-surface-variant mb-1">عدد المستلمين</p>
              <p className="type-headline-medium text-on-surface">
                <bdi>{recipients.filter(r => r.name.trim() && r.phone.trim() && r.amount > 0).length}</bdi>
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
                <Amount value={formatNumber(recipients.length > 0 ? totalAmount / recipients.length : 0)} currency="ل.س" />
              </p>
            </div>
          </div>
        </Card>

        {/* Warning */}
        <div className="bg-pending-container text-on-pending-container rounded-np-md p-4">
          <p className="type-body-medium">
            <strong>تنبيه:</strong> تُنشأ الدفعة كمسودة ولا يُخصم أي مبلغ عند الإنشاء؛ يُخصم المبلغ الإجمالي من رصيدك عند تنفيذ الدفعة بعد الموافقة عليها.
            تأكد من صحة البيانات قبل المتابعة.
          </p>
        </div>

        {/* Buttons */}
        <div className="flex gap-2 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} fullWidth disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button type="submit" fullWidth disabled={isSubmitting}>
            {isSubmitting ? 'جاري الإنشاء...' : 'إنشاء الدفعة'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
