import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Send, Copy, FileDown, X, Check, CheckCircle } from 'lucide-react';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { invoicesService, Invoice, toAbsoluteApiUrl, getErrorMessage, MarkInvoicePaidDto } from '../services';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export default function InvoiceDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { merchant } = useAuth();
  const { showToast } = useToast();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showMarkPaidModal, setShowMarkPaidModal] = useState(false);
  const [isMarkingPaid, setIsMarkingPaid] = useState(false);
  const [markPaidForm, setMarkPaidForm] = useState<MarkInvoicePaidDto>({ method: 'cash', reference: '', note: '' });
  // Payment date (YYYY-MM-DD) for manual mark-paid; empty = now (backend default)
  const [markPaidDate, setMarkPaidDate] = useState('');
  const [showActionsMenu, setShowActionsMenu] = useState(false);
  const [isSending, setIsSending] = useState(false);

  // Load invoice
  useEffect(() => {
    const loadInvoice = async () => {
      if (!id) return;

      setIsLoading(true);
      try {
        const data = await invoicesService.getById(id);
        setInvoice(data);
      } catch (error) {
        console.error('Failed to load invoice:', error);
        showToast('error', getErrorMessage(error, 'فشل في تحميل الفاتورة'));
        setInvoice(null);
      } finally {
        setIsLoading(false);
      }
    };

    loadInvoice();
  }, [id, showToast]);

  if (isLoading) {
    return (
      <div className="bg-surface flex items-center justify-center">
        <SkeletonTable rows={5} />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="bg-surface flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">الفاتورة غير موجودة</h2>
          <Button onClick={() => navigate('/invoices')}>العودة للفواتير</Button>
        </div>
      </div>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('ar-SY-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const getStatusBadge = (status: typeof invoice.status) => {
    const badges = {
      draft: { text: 'مسودة', class: 'bg-gray-100 text-gray-700' },
      pending: { text: 'معلقة', class: 'bg-warning/10 text-warning' },
      paid: { text: 'مدفوعة', class: 'bg-accent-50 text-accent-700' },
      overdue: { text: 'متأخرة', class: 'bg-error/10 text-error' },
      cancelled: { text: 'ملغاة', class: 'bg-gray-100 text-gray-500' }
    };
    return badges[status];
  };

  const getDaysUntilDue = () => {
    const due = new Date(invoice.dueDate);
    const today = new Date();
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const calculateTotals = () => {
    const subtotal = invoice.subtotal || invoice.items?.reduce((sum, item) => sum + (item.quantity * (item.unitPrice || item.price)), 0) || invoice.total;
    const tax = invoice.tax || 0;
    const discount = invoice.discount || 0;
    const total = invoice.total;
    return { subtotal, tax, discount, total };
  };

  const badge = getStatusBadge(invoice.status);
  const daysUntilDue = getDaysUntilDue();
  const { subtotal, tax, discount, total } = calculateTotals();

  // Activity timeline
  const activities = [
    { type: 'created', date: invoice.createdAt, text: 'أُنشئت الفاتورة' },
    ...(invoice.status !== 'draft' ? [{ type: 'sent', date: invoice.createdAt, text: 'أُرسلت للعميل' }] : []),
    ...(invoice.status === 'paid' && invoice.paidAt ? [{ type: 'paid', date: invoice.paidAt, text: 'تم الدفع' }] : []),
  ];

  const handleCopyLink = () => {
    const link = invoice.paymentLink ? toAbsoluteApiUrl(invoice.paymentLink) : `https://pay.navapay.com/invoice/${invoice.id}`;
    navigator.clipboard.writeText(link);
    showToast('success', 'تم نسخ رابط الدفع');
  };

  const handleCancel = async () => {
    setIsCancelling(true);
    try {
      await invoicesService.cancel(invoice.id);
      setShowCancelModal(false);
      showToast('warning', `تم إلغاء الفاتورة ${invoice.invoiceNumber || invoice.id}`);
      navigate('/invoices');
    } catch (error) {
      console.error('Failed to cancel invoice:', error);
      showToast('error', getErrorMessage(error, 'فشل في إلغاء الفاتورة'), 6000);
    } finally {
      setIsCancelling(false);
    }
  };

  // Mark the invoice as paid manually (cash / other); the backend rejects draft, paid and cancelled invoices
  const handleMarkPaid = async () => {
    // Backend rejects a future payment date
    const todayDate = new Date().toLocaleDateString('en-CA');
    if (markPaidDate && markPaidDate > todayDate) {
      showToast('error', 'تاريخ الدفع لا يمكن أن يكون في المستقبل');
      return;
    }
    setIsMarkingPaid(true);
    try {
      await invoicesService.markAsPaid(invoice.id, {
        ...markPaidForm,
        // Today = now; a past day = local noon of that day (never in the future)
        paidAt: markPaidDate && markPaidDate !== todayDate
          ? new Date(`${markPaidDate}T12:00:00`).toISOString()
          : undefined,
      });
      setShowMarkPaidModal(false);
      showToast('success', `تم تعليم الفاتورة ${invoice.invoiceNumber || invoice.id} كمدفوعة`);
      // Reload to get the items and the updated paid date
      setInvoice(await invoicesService.getById(invoice.id));
    } catch (error) {
      console.error('Failed to mark invoice as paid:', error);
      showToast('error', getErrorMessage(error, 'فشل في تعليم الفاتورة كمدفوعة'), 6000);
    } finally {
      setIsMarkingPaid(false);
    }
  };

  const handleSendReminder = async () => {
    try {
      await invoicesService.sendPaymentReminder(invoice);
      showToast('success', `تم جدولة تذكير إلى ${invoice.customerName || invoice.customerPhone}`);
    } catch (error) {
      console.error('Failed to send reminder:', error);
      showToast('error', getErrorMessage(error, 'فشل في إرسال التذكير'), 6000);
    }
  };

  // POST /merchant/invoices/:id/send (drafts only)
  const handleSendInvoice = async () => {
    setShowActionsMenu(false);
    setIsSending(true);
    try {
      await invoicesService.sendInvoice(invoice.id);
      showToast('success', `تم إرسال الفاتورة إلى ${invoice.customerName || invoice.customerPhone}`);
      setInvoice(await invoicesService.getById(invoice.id));
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إرسال الفاتورة'), 6000);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-surface">
      <BackButton to="/invoices" label="الفواتير" />
      {/* Header */}
      <div className="glass-card mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-3xl font-bold text-gray-900">{invoice.invoiceNumber || invoice.id}</h1>
            <span className={`px-3 py-1 rounded-lg text-sm font-medium ${badge.class}`}>
              {badge.text}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {invoice.status === 'draft' && (
              <Button variant="outline" onClick={() => navigate(`/invoices/${invoice.id}/edit`)}>تعديل</Button>
            )}
            <div className="relative">
              <button
                className="p-2 hover:bg-primary-50/20 rounded-xl transition-colors"
                onClick={() => setShowActionsMenu(!showActionsMenu)}
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="1" />
                  <circle cx="12" cy="5" r="1" />
                  <circle cx="12" cy="19" r="1" />
                </svg>
              </button>
              {showActionsMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowActionsMenu(false)} />
                  <div className="absolute left-0 top-full mt-1 glass-card py-2 z-20 min-w-48 animate-scaleIn">
                    {invoice.status === 'draft' && (
                      <button
                        onClick={handleSendInvoice}
                        disabled={isSending}
                        className="w-full px-4 py-2.5 text-right hover:bg-primary-50 transition-colors text-gray-600 flex items-center gap-2 text-sm disabled:opacity-50"
                      >
                        <Send size={16} />
                        إرسال للعميل
                      </button>
                    )}
                    <button
                      onClick={() => { setShowActionsMenu(false); window.print(); }}
                      className="w-full px-4 py-2.5 text-right hover:bg-primary-50 transition-colors text-gray-600 flex items-center gap-2 text-sm"
                    >
                      <FileDown size={16} />
                      طباعة الفاتورة
                    </button>
                    {invoice.status !== 'cancelled' && invoice.status !== 'paid' && (
                      <button
                        onClick={() => { setShowActionsMenu(false); setShowCancelModal(true); }}
                        className="w-full px-4 py-2.5 text-right hover:bg-red-50 transition-colors text-error flex items-center gap-2 text-sm"
                      >
                        <X size={16} />
                        إلغاء الفاتورة
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left: Invoice Details */}
          <div className="lg:col-span-2 space-y-6">
            {/* Status Alert */}
            {invoice.status === 'pending' && !!invoice.dueDate && daysUntilDue >= 0 && (
              <div className="bg-warning/10 border border-warning/20 rounded-xl p-4">
                <p className="text-warning font-medium">
                  {daysUntilDue === 0
                    ? '⚠️ هذه الفاتورة تستحق اليوم'
                    : `⏰ تستحق خلال ${daysUntilDue} يوم`
                  }
                </p>
              </div>
            )}

            {invoice.status === 'overdue' && !!invoice.dueDate && (
              <div className="bg-error/10 border border-error/20 rounded-xl p-4">
                <p className="text-error font-medium">
                  ❌ متأخرة {Math.abs(daysUntilDue)} يوم
                </p>
              </div>
            )}

            {/* Invoice Card */}
            <div className="glass-card p-8">
              {/* Header */}
              <div className="flex items-start justify-between mb-8 pb-6 border-b border-gray-100">
                <div>
                  {merchant?.logo ? (
                    <div className="w-16 h-16 rounded-xl overflow-hidden mb-3">
                      <img src={merchant.logo} alt="شعار المتجر" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mb-3">
                      <span className="text-2xl font-bold text-white">NP</span>
                    </div>
                  )}
                  <h3 className="font-bold text-gray-900 mb-1">{merchant?.name || 'NavaPay'}</h3>
                  <p className="text-sm text-gray-500">{merchant?.address || '-'}</p>
                  <p className="text-sm text-gray-500 font-numbers">{merchant?.phone || '-'}</p>
                </div>
                <div className="text-left">
                  <h2 className="text-2xl font-bold text-gray-900 mb-2">فاتورة</h2>
                  <p className="text-sm text-gray-500 font-mono">{invoice.invoiceNumber || invoice.id}</p>
                  <p className="text-sm text-gray-500">
                    {formatDate(invoice.createdAt)}
                  </p>
                </div>
              </div>

              {/* Invoice Info */}
              <div className="grid grid-cols-2 gap-6 mb-8">
                <div>
                  <h4 className="text-sm font-medium text-gray-500 mb-2">إلى:</h4>
                  <p className="font-medium text-gray-900">{invoice.customerName}</p>
                  <p className="text-sm text-gray-500 font-numbers">{invoice.customerPhone}</p>
                </div>
                <div>
                  <h4 className="text-sm font-medium text-gray-500 mb-2">تفاصيل الفاتورة:</h4>
                  <p className="text-sm text-gray-900">
                    <span className="text-gray-500">تاريخ الإنشاء: </span>
                    {formatDate(invoice.createdAt)}
                  </p>
                  <p className="text-sm text-gray-900">
                    <span className="text-gray-500">تاريخ الاستحقاق: </span>
                    {invoice.dueDate ? formatDate(invoice.dueDate) : 'بدون تاريخ استحقاق'}
                  </p>
                  {invoice.paidAt && (
                    <p className="text-sm text-accent-700">
                      <span className="text-gray-500">تاريخ الدفع: </span>
                      {formatDate(invoice.paidAt)}
                    </p>
                  )}
                </div>
              </div>

              {/* Items Table */}
              {invoice.items && invoice.items.length > 0 && (
                <table className="w-full mb-8">
                  <thead>
                    <tr className="border-b-2 border-gray-100">
                      <th className="text-right py-3 text-sm font-medium text-gray-700">الوصف</th>
                      <th className="text-center py-3 text-sm font-medium text-gray-700">الكمية</th>
                      <th className="text-left py-3 text-sm font-medium text-gray-700">السعر</th>
                      <th className="text-left py-3 text-sm font-medium text-gray-700">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, index) => (
                      <tr key={index} className="border-b border-gray-100">
                        <td className="py-4 text-sm text-gray-900">{item.description}</td>
                        <td className="py-4 text-sm text-gray-900 text-center font-numbers">
                          {item.quantity}
                        </td>
                        <td className="py-4 text-sm text-gray-900 text-left font-numbers">
                          {formatCurrency(item.unitPrice || item.price)}
                        </td>
                        <td className="py-4 text-sm text-gray-900 text-left font-numbers">
                          {formatCurrency(item.amount || item.quantity * (item.unitPrice || item.price))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Totals */}
              <div className="flex justify-end mb-8">
                <div className="w-64 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">المجموع:</span>
                    <span className="font-numbers text-gray-900">{formatCurrency(subtotal)}</span>
                  </div>
                  {tax > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">الضريبة:</span>
                      <span className="font-numbers text-gray-900">{formatCurrency(tax)}</span>
                    </div>
                  )}
                  {discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-500">الخصم:</span>
                      <span className="font-numbers text-error">-{formatCurrency(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-3 border-t-2 border-gray-300">
                    <span className="font-bold text-gray-900">الإجمالي:</span>
                    <span className="text-xl font-bold text-primary font-numbers">
                      {formatCurrency(total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Notes */}
              {invoice.notes && (
                <div className="p-4 bg-surface rounded-xl">
                  <p className="text-sm font-medium text-gray-700 mb-1">ملاحظات:</p>
                  <p className="text-sm text-gray-500">{invoice.notes}</p>
                </div>
              )}
            </div>

            {/* Activity Timeline */}
            <div className="glass-card p-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">سجل النشاط</h3>
              <div className="space-y-4">
                {activities.map((activity, index) => (
                  <div key={index} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        activity.type === 'paid' ? 'bg-success' :
                        activity.type === 'sent' ? 'bg-primary' :
                        'bg-gray-300'
                      }`}>
                        {activity.type === 'paid' ? (
                          <Check size={16} className="text-white" />
                        ) : (
                          <div className="w-2 h-2 bg-white rounded-full" />
                        )}
                      </div>
                      {index < activities.length - 1 && (
                        <div className="w-0.5 h-12 bg-gray-100 mt-1" />
                      )}
                    </div>
                    <div className="flex-1 pb-8">
                      <p className="font-medium text-gray-900">{activity.text}</p>
                      <p className="text-sm text-gray-500 font-numbers">
                        {formatDateTime(activity.date)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Actions */}
          <div className="space-y-4">
            <div className="glass-card p-6 sticky top-6">
              <h3 className="text-lg font-bold text-gray-900 mb-4">إجراءات</h3>
              <div className="space-y-3">
                {(invoice.status === 'pending' || invoice.status === 'overdue') && (
                  <Button
                    fullWidth
                    leftIcon={<Send size={20} />}
                    onClick={handleSendReminder}
                  >
                    إرسال تذكير
                  </Button>
                )}

                {(invoice.status === 'pending' || invoice.status === 'overdue') && (
                  <Button
                    fullWidth
                    variant="outline"
                    leftIcon={<CheckCircle size={20} />}
                    onClick={() => setShowMarkPaidModal(true)}
                  >
                    تعليم كمدفوعة
                  </Button>
                )}

                <Button
                  fullWidth
                  variant="outline"
                  leftIcon={<Copy size={20} />}
                  onClick={handleCopyLink}
                >
                  نسخ رابط الدفع
                </Button>

                <Button
                  fullWidth
                  variant="outline"
                  leftIcon={<FileDown size={20} />}
                  onClick={() => window.print()}
                >
                  طباعة الفاتورة
                </Button>

                {invoice.status !== 'cancelled' && invoice.status !== 'paid' && (
                  <Button
                    fullWidth
                    variant="outline"
                    leftIcon={<X size={20} />}
                    onClick={() => setShowCancelModal(true)}
                    className="text-error hover:bg-error/10 border-error"
                  >
                    إلغاء الفاتورة
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cancel Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 z-50" onClick={() => !isCancelling && setShowCancelModal(false)}>
          <div className="glass-card bg-white/95 backdrop-blur-xl max-w-md w-full p-6 animate-scaleIn" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-gray-900 mb-4">إلغاء الفاتورة</h3>
            <p className="text-gray-500 mb-6">
              هل أنت متأكد من إلغاء الفاتورة <span className="font-mono font-medium">{invoice.invoiceNumber || invoice.id}</span>؟
              لن يتمكن العميل من دفعها بعد الإلغاء.
            </p>
            <div className="flex gap-3">
              <Button
                fullWidth
                variant="outline"
                onClick={() => setShowCancelModal(false)}
                disabled={isCancelling}
              >
                تراجع
              </Button>
              <Button
                fullWidth
                onClick={handleCancel}
                className="bg-error hover:bg-error/90"
                disabled={isCancelling}
              >
                {isCancelling ? 'جاري الإلغاء...' : 'تأكيد الإلغاء'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Mark Paid Modal */}
      {showMarkPaidModal && (
        <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 z-50" onClick={() => !isMarkingPaid && setShowMarkPaidModal(false)}>
          <div className="glass-card bg-white/95 backdrop-blur-xl max-w-md w-full p-6 animate-scaleIn" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-xl font-bold text-gray-900 mb-4">تعليم الفاتورة كمدفوعة</h3>
            <p className="text-gray-500 mb-4">
              استخدم هذا الخيار إذا دفع العميل الفاتورة <span className="font-mono font-medium">{invoice.invoiceNumber || invoice.id}</span> خارج NavaPay.
              لن يتمكن العميل من دفعها عبر الرابط بعد ذلك.
            </p>
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">طريقة الدفع</label>
                <select
                  value={markPaidForm.method}
                  onChange={(e) => setMarkPaidForm({ ...markPaidForm, method: e.target.value as MarkInvoicePaidDto['method'] })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={isMarkingPaid}
                >
                  <option value="cash">نقداً</option>
                  <option value="other">أخرى</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">رقم المرجع / الإيصال (اختياري)</label>
                <input
                  type="text"
                  maxLength={100}
                  value={markPaidForm.reference || ''}
                  onChange={(e) => setMarkPaidForm({ ...markPaidForm, reference: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={isMarkingPaid}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">تاريخ الدفع (اختياري)</label>
                <input
                  type="date"
                  value={markPaidDate}
                  max={new Date().toLocaleDateString('en-CA')}
                  onChange={(e) => setMarkPaidDate(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary"
                  disabled={isMarkingPaid}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">ملاحظة (اختياري)</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={markPaidForm.note || ''}
                  onChange={(e) => setMarkPaidForm({ ...markPaidForm, note: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary resize-none"
                  disabled={isMarkingPaid}
                />
              </div>
            </div>
            <div className="flex gap-3">
              <Button
                fullWidth
                variant="outline"
                onClick={() => setShowMarkPaidModal(false)}
                disabled={isMarkingPaid}
              >
                تراجع
              </Button>
              <Button
                fullWidth
                onClick={handleMarkPaid}
                disabled={isMarkingPaid}
              >
                {isMarkingPaid ? 'جاري الحفظ...' : 'تأكيد الدفع'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
