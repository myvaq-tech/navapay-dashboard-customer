import { useState, useEffect } from 'react';
import ConfirmDialog from '@/react-app/components/ui/ConfirmDialog';

import { useToast } from '@/react-app/contexts/ToastContext';
import { remindersService } from '@/react-app/services/reminders.service';
import { getErrorMessage } from '@/react-app/services';
import type { Reminder, CreateReminderDto } from '@/react-app/services/reminders.service';
import { Icon } from '@/react-app/components/ui/Icon';
import Button from '@/react-app/components/Button';
import Dialog from '@/react-app/components/ui/Dialog';
import Chip from '@/react-app/components/ui/Chip';

export default function Reminders() {
  const { showToast } = useToast();
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('all');
  // Confirmed in a dialog (was window.confirm)
  const [reminderToCancel, setReminderToCancel] = useState<string | null>(null);
  const [form, setForm] = useState<CreateReminderDto>({
    customerPhone: '',
    amount: 0,
    message: '',
  });

  const fetchReminders = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await remindersService.list({ limit: 50, status: filter !== 'all' ? filter : undefined });
      if (res && res.reminders) {
        setReminders(res.reminders);
      } else if (Array.isArray(res)) {
        setReminders(res);
      }
    } catch (err) {
      setError(getErrorMessage(err, 'فشل في جلب التذكيرات'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReminders();
  }, [filter]);

  const handleCreate = async () => {
    if (!form.customerPhone || !form.amount) return;
    // Match backend validation before submitting
    if (!/^[0-9+]+$/.test(form.customerPhone) || form.customerPhone.length > 20) {
      showToast('error', 'رقم الهاتف يجب أن يحتوي أرقاماً و + فقط');
      return;
    }
    if (form.amount < 0.01) {
      showToast('error', 'المبلغ يجب ألا يقل عن 0.01');
      return;
    }
    setCreating(true);
    try {
      await remindersService.create(form);
      setShowCreate(false);
      setForm({ customerPhone: '', amount: 0, message: '' });
      fetchReminders();
    } catch (err) {
      showToast('error', getErrorMessage(err, 'فشل في إنشاء التذكير'), 6000);
    } finally {
      setCreating(false);
    }
  };

  const handleCancel = (id: string) => setReminderToCancel(id);

  const cancelConfirmed = async (id: string) => {
    try {
      await remindersService.cancel(id);
      // The backend keeps the reminder with status "cancelled"
      setReminders(prev => prev.map(r => (r.id === id ? { ...r, status: 'cancelled' } : r)));
    } catch (err) {
      showToast('error', getErrorMessage(err, 'فشل في إلغاء التذكير'), 6000);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateTime = (dateStr: string) =>
    new Date(dateStr).toLocaleString('ar-SY-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending': return <span className="px-2 py-1 bg-pending-container text-on-pending-container rounded-np-sm text-xs font-medium">قيد الانتظار</span>;
      case 'sent': return <span className="px-2 py-1 bg-info-container text-on-info-container rounded-np-sm text-xs font-medium">تم الإرسال</span>;
      case 'cancelled': return <span className="px-2 py-1 bg-error-container text-error rounded-np-sm text-xs font-medium">ملغى</span>;
      case 'failed': return <span className="px-2 py-1 bg-error-container text-error rounded-np-sm text-xs font-medium">فشل الإرسال</span>;
      default: return <span className="px-2 py-1 bg-surface-container text-on-surface rounded-np-sm text-xs font-medium">{status}</span>;
    }
  };

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-on-surface flex items-center gap-3">
              <Icon name="notifications" className="w-7 h-7 text-primary" />
              تذكيرات الدفع
            </h1>
            <p className="text-on-surface-variant mt-1">إرسال تذكيرات للعملاء بالمبالغ المستحقة</p>
          </div>
          <Button onClick={() => setShowCreate(true)} leftIcon={<Icon name="add" size={20} />}>
            تذكير جديد
          </Button>
        </div>

        {/* Filters */}
        <div className="flex gap-2">
          {['all', 'pending', 'sent', 'failed', 'cancelled'].map(s => (
            <Chip selected={filter === s}
              key={s}
              onClick={() => setFilter(s)}>
              {s === 'all' ? 'الكل' : s === 'pending' ? 'قيد الانتظار' : s === 'sent' ? 'مرسل' : s === 'failed' ? 'فشل الإرسال' : 'ملغى'}
            </Chip>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="p-4 bg-error-container border border-error/30 rounded-np-md text-error text-sm">{error}</div>
        )}

        {/* List */}
        {loading ? (
          <div className="flex items-center justify-center p-12">
            <Icon name="progress_activity" className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : reminders.length === 0 ? (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-12 text-center">
            <Icon name="notifications" className="w-12 h-12 text-outline mx-auto mb-4" />
            <p className="text-on-surface-variant">لا توجد تذكيرات</p>
          </div>
        ) : (
          <div className="space-y-3">
            {reminders.map(r => (
              <div key={r.id} className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-surface-container rounded-full flex items-center justify-center">
                      <Icon name="call" className="w-5 h-5 text-primary" />
                    </div>
                    <div>
                      <p className="font-bold text-on-surface"><bdi>{r.customerName || r.customerPhone}</bdi></p>
                      <p className="text-sm text-on-surface-variant"><bdi>{r.customerPhone}</bdi></p>
                      {r.message && <p className="text-xs text-on-surface-variant mt-1">{r.message}</p>}
                      {r.status === 'pending' && r.sendAt && (
                        <p className="text-xs text-on-surface-variant mt-1">موعد الإرسال: {formatDateTime(r.sendAt)}</p>
                      )}
                      {r.sentAt && (
                        <p className="text-xs text-on-surface-variant mt-1">أُرسل في: {formatDateTime(r.sentAt)}</p>
                      )}
                      {r.errorMessage && (
                        <p className="text-xs text-error mt-1">سبب الفشل: {r.errorMessage}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-end">
                      <p className="font-bold text-on-surface font-numbers">{formatCurrency(r.amount)}</p>
                      <p className="text-xs text-on-surface-variant">{new Date(r.createdAt).toLocaleDateString('ar-SY-u-nu-latn')}</p>
                    </div>
                    {getStatusBadge(r.status)}
                    {/* The backend cancels scheduled reminders only */}
                    {r.status === 'pending' && (
                      <button
                        onClick={() => handleCancel(r.id)}
                        className="p-2 hover:bg-error-container rounded-full transition"
                        title="إلغاء"
                      >
                        <Icon name="delete" className="w-4 h-4 text-error" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create Modal */}
        {showCreate && (
          <Dialog open onClose={() => setShowCreate(false)} title="تذكير دفع جديد" size="md" dismissible={false} footer={<>                <Button
                  onClick={handleCreate}
                  disabled={!form.customerPhone || !form.amount || creating}
                  className="flex-1"
                  leftIcon={creating ? <Icon name="progress_activity" size={20} className="animate-spin" /> : undefined}
                >
                  إرسال التذكير
                </Button>
                <Button variant="secondary" onClick={() => setShowCreate(false)}>
                  إلغاء
                </Button>
        </>}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">رقم هاتف العميل</label>
                  <div className="relative">
                    <Icon name="call" className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type="tel"
                      value={form.customerPhone}
                      onChange={e => setForm({ ...form, customerPhone: e.target.value })}
                      placeholder="09xxxxxxxx"
                      className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
                      dir="ltr"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">المبلغ (ل.س)</label>
                  <div className="relative">
                    <Icon name="attach_money" className="absolute start-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-variant" />
                    <input
                      type="number"
                      value={form.amount || ''}
                      onChange={e => setForm({ ...form, amount: Number(e.target.value) })}
                      placeholder="0"
                      className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
                      dir="ltr"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">رسالة (اختياري)</label>
                  <textarea
                    value={form.message || ''}
                    onChange={e => setForm({ ...form, message: e.target.value })}
                    placeholder="رسالة للعميل..."
                    rows={3}
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 resize-none"
                  />
                </div>
              </div>
          </Dialog>
        )}
      </div>
      <ConfirmDialog
        open={!!reminderToCancel}
        onClose={() => setReminderToCancel(null)}
        title="إلغاء التذكير"
        description="هل أنت متأكد من إلغاء هذا التذكير؟"
        confirmLabel="إلغاء التذكير"
        cancelLabel="تراجع"
        onConfirm={() => reminderToCancel && cancelConfirmed(reminderToCancel)}
      />
    </>
  );
}
