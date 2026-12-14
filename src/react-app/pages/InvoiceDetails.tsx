import { useState, useEffect } from 'react';
import CircleIconButton from '@/react-app/components/ui/CircleIconButton';
import { useBreadcrumbLabel } from '@/react-app/navigation/BreadcrumbContext';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { ApiError } from '@/react-app/services/api';
import { invoicesService, Invoice, toAbsoluteApiUrl, getErrorMessage, MarkInvoicePaidDto } from '../services';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';
import { LRM, isolate } from '@/react-app/components/ui/bidi';

export default function InvoiceDetails() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { merchant } = useAuth();
  const { showToast } = useToast();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  // Breadcrumb shows the name already loaded by this page (display only)
  useBreadcrumbLabel(invoice ? invoice.invoiceNumber || invoice.id : null);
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
  // Failed load (message; null for a real 404) + retry trigger
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // ?print=1 (from the invoice list row menu): print once the invoice has loaded, then drop the flag
  const [searchParams, setSearchParams] = useSearchParams();
  const printRequested = searchParams.get('print') === '1';
  useEffect(() => {
    if (!printRequested || isLoading || !invoice) return;
    setSearchParams({}, { replace: true });
    const timer = setTimeout(() => window.print(), 300);
    return () => clearTimeout(timer);
  }, [printRequested, isLoading, invoice, setSearchParams]);

  // Load invoice
  useEffect(() => {
    const loadInvoice = async () => {
      if (!id) return;

      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await invoicesService.getById(id);
        setInvoice(data);
      } catch (error) {
        console.error('Failed to load invoice:', error);
        setInvoice(null);
        // "غير موجودة" only for a real 404; anything else is a load error with retry
        if (!(error instanceof ApiError && error.statusCode === 404)) {
          setLoadError(getErrorMessage(error, 'فشل في تحميل الفاتورة'));
        }
      } finally {
        setIsLoading(false);
      }
    };

    loadInvoice();
  }, [id, reloadKey]);

  if (isLoading) {
    return (
      <div className="bg-surface-container-low flex items-center justify-center">
        <SkeletonTable rows={5} />
      </div>
    );
  }

  if (!invoice && loadError) {
    return (
      <div className="bg-surface-container-low flex items-center justify-center">
        <EmptyState
          icon="error"
          title="تعذّر تحميل الفاتورة"
          description={loadError}
          actionLabel="إعادة المحاولة"
          onAction={() => setReloadKey((k) => k + 1)}
        />
      </div>
    );
  }

  if (!invoice) {
    return (
      <div className="bg-surface-container-low flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-on-surface mb-2">الفاتورة غير موجودة</h2>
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
      draft: { text: 'مسودة', class: 'bg-surface-container text-on-surface' },
      pending: { text: 'معلقة', class: 'bg-pending-container text-pending' },
      paid: { text: 'مدفوعة', class: 'bg-success-container text-success' },
      overdue: { text: 'متأخرة', class: 'bg-error-container text-error' },
      cancelled: { text: 'ملغاة', class: 'bg-surface-container text-on-surface-variant' }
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
    // Only the real link (built from paymentLinkToken) is copied; the button is disabled when the invoice has none
    if (!invoice.paymentLink) {
      showToast('error', 'لا يوجد رابط دفع لهذه الفاتورة');
      return;
    }
    navigator.clipboard.writeText(toAbsoluteApiUrl(invoice.paymentLink));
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
      showToast('success', `تم جدولة تذكير إلى ${isolate(invoice.customerName || invoice.customerPhone)}`);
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
      showToast('success', `تم إرسال الفاتورة إلى ${isolate(invoice.customerName || invoice.customerPhone)}`);
      setInvoice(await invoicesService.getById(invoice.id));
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إرسال الفاتورة'), 6000);
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h1 className="text-3xl font-bold text-on-surface"><bdi>{invoice.invoiceNumber || invoice.id}</bdi></h1>
            <span className={`px-3 py-1 rounded-np-sm text-sm font-medium ${badge.class}`}>
              {badge.text}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {invoice.status === 'draft' && (
              <Button variant="outline" onClick={() => navigate(`/invoices/${invoice.id}/edit`)}>تعديل</Button>
            )}
            <div className="relative">
              <CircleIconButton
                icon="more_vert"
                label="المزيد"
                aria-expanded={showActionsMenu}
                onClick={() => setShowActionsMenu(!showActionsMenu)}
              />
              {showActionsMenu && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowActionsMenu(false)} />
                  <div className="absolute end-0 top-full mt-1 rounded-np-md border border-outline-variant bg-surface-container-lowest py-2 z-20 min-w-48 animate-scaleIn">
                    {invoice.status === 'draft' && (
                      <button
                        onClick={handleSendInvoice}
                        disabled={isSending}
                        className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm disabled:opacity-38"
                      >
                        <Icon name="send" size={16} />
                        إرسال للعميل
                      </button>
                    )}
                    <button
                      onClick={() => { setShowActionsMenu(false); window.print(); }}
                      className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm"
                    >
                      <Icon name="print" size={16} />
                      طباعة الفاتورة
                    </button>
                    {invoice.status !== 'cancelled' && invoice.status !== 'paid' && (
                      <button
                        onClick={() => { setShowActionsMenu(false); setShowCancelModal(true); }}
                        className="w-full px-4 py-2.5 text-start hover:bg-error-container transition-colors text-error flex items-center gap-2 text-sm"
                      >
                        <Icon name="close" size={16} />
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
              <div className="bg-pending-container border border-pending/30 rounded-np-md p-4">
                <p className="flex items-center gap-2 text-pending font-medium">
                  <Icon name={daysUntilDue === 0 ? 'warning' : 'schedule'} size={20} className="shrink-0" />
                  {daysUntilDue === 0
                    ? 'هذه الفاتورة تستحق اليوم'
                    : `تستحق خلال ${daysUntilDue} يوم`
                  }
                </p>
              </div>
            )}

            {invoice.status === 'overdue' && !!invoice.dueDate && (
              <div className="bg-error-container border border-error/20 rounded-np-md p-4">
                <p className="flex items-center gap-2 text-error font-medium">
                  <Icon name="error" size={20} className="shrink-0" />
                  متأخرة {Math.abs(daysUntilDue)} يوم
                </p>
              </div>
            )}

            {/* Invoice Card */}
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-8">
              {/* Header */}
              <div className="flex items-start justify-between mb-8 pb-6 border-b border-outline-variant">
                <div>
                  {merchant?.logo ? (
                    <div className="w-16 h-16 rounded-full overflow-hidden mb-3">
                      <img src={merchant.logo} alt="شعار المتجر" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-16 h-16 bg-primary rounded-full flex items-center justify-center mb-3">
                      <span className="text-2xl font-bold text-on-primary">NP</span>
                    </div>
                  )}
                  <h3 className="font-bold text-on-surface mb-1">{merchant?.name || 'NavaPay'}</h3>
                  <p className="text-sm text-on-surface-variant">{merchant?.address || '-'}</p>
                  <p className="text-sm text-on-surface-variant font-numbers"><bdi>{merchant?.phone || '-'}</bdi></p>
                </div>
                <div className="text-end">
                  <h2 className="text-2xl font-bold text-on-surface mb-2">فاتورة</h2>
                  <p className="text-sm text-on-surface-variant font-mono">{invoice.invoiceNumber || invoice.id}</p>
                  <p className="text-sm text-on-surface-variant">
                    {formatDate(invoice.createdAt)}
                  </p>
                </div>
              </div>

              {/* Invoice Info */}
              <div className="grid grid-cols-2 gap-6 mb-8">
                <div>
                  <h4 className="text-sm font-medium text-on-surface-variant mb-2">إلى:</h4>
                  <p className="font-medium text-on-surface">{invoice.customerName}</p>
                  <p className="text-sm text-on-surface-variant font-numbers"><bdi>{invoice.customerPhone}</bdi></p>
                </div>
                <div>
                  <h4 className="text-sm font-medium text-on-surface-variant mb-2">تفاصيل الفاتورة:</h4>
                  <p className="text-sm text-on-surface">
                    <span className="text-on-surface-variant">تاريخ الإنشاء: </span>
                    {formatDate(invoice.createdAt)}
                  </p>
                  <p className="text-sm text-on-surface">
                    <span className="text-on-surface-variant">تاريخ الاستحقاق: </span>
                    {invoice.dueDate ? formatDate(invoice.dueDate) : 'بدون تاريخ استحقاق'}
                  </p>
                  {invoice.paidAt && (
                    <p className="text-sm text-success">
                      <span className="text-on-surface-variant">تاريخ الدفع: </span>
                      {formatDate(invoice.paidAt)}
                    </p>
                  )}
                </div>
              </div>

              {/* Items Table */}
              {invoice.items && invoice.items.length > 0 && (
                <table className="w-full mb-8">
                  <thead>
                    <tr className="border-b-2 border-outline-variant">
                      <th className="text-start py-3 text-sm font-medium text-on-surface">الوصف</th>
                      <th className="text-center py-3 text-sm font-medium text-on-surface">الكمية</th>
                      <th className="text-end py-3 text-sm font-medium text-on-surface">السعر</th>
                      <th className="text-end py-3 text-sm font-medium text-on-surface">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.items.map((item, index) => (
                      <tr key={index} className="border-b border-outline-variant">
                        <td className="py-4 text-sm text-on-surface">{item.description}</td>
                        <td className="py-4 text-sm text-on-surface text-center font-numbers">
                          {item.quantity}
                        </td>
                        <td className="py-4 text-sm text-on-surface text-end font-numbers">
                          {formatCurrency(item.unitPrice || item.price)}
                        </td>
                        <td className="py-4 text-sm text-on-surface text-end font-numbers">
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
                    <span className="text-on-surface-variant">المجموع:</span>
                    <span className="font-numbers text-on-surface">{formatCurrency(subtotal)}</span>
                  </div>
                  {tax > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-on-surface-variant">الضريبة:</span>
                      <span className="font-numbers text-on-surface">{formatCurrency(tax)}</span>
                    </div>
                  )}
                  {discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-on-surface-variant">الخصم:</span>
                      <span className="font-numbers text-error">{LRM}-{formatCurrency(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-3 border-t-2 border-outline">
                    <span className="font-bold text-on-surface">الإجمالي:</span>
                    <span className="text-xl font-bold text-primary font-numbers">
                      {formatCurrency(total)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Notes */}
              {invoice.notes && (
                <div className="p-4 bg-surface-container-low rounded-np-md">
                  <p className="text-sm font-medium text-on-surface mb-1">ملاحظات:</p>
                  <p className="text-sm text-on-surface-variant">{invoice.notes}</p>
                </div>
              )}
            </div>

            {/* Activity Timeline */}
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
              <h3 className="text-lg font-bold text-on-surface mb-4">سجل النشاط</h3>
              <div className="space-y-4">
                {activities.map((activity, index) => (
                  <div key={index} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        activity.type === 'paid' ? 'bg-success' :
                        activity.type === 'sent' ? 'bg-primary' :
                        'bg-surface-container-highest'
                      }`}>
                        {activity.type === 'paid' ? (
                          <Icon name="check" size={16} className="text-on-success" />
                        ) : (
                          <div className="w-2 h-2 bg-surface-container-lowest rounded-full" />
                        )}
                      </div>
                      {index < activities.length - 1 && (
                        <div className="w-0.5 h-12 bg-outline-variant mt-1" />
                      )}
                    </div>
                    <div className="flex-1 pb-8">
                      <p className="font-medium text-on-surface">{activity.text}</p>
                      <p className="text-sm text-on-surface-variant font-numbers">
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
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 sticky top-6">
              <h3 className="text-lg font-bold text-on-surface mb-4">إجراءات</h3>
              <div className="space-y-3">
                {(invoice.status === 'pending' || invoice.status === 'overdue') && (
                  <Button
                    fullWidth
                    leftIcon={<Icon name="send" size={20} />}
                    onClick={handleSendReminder}
                  >
                    إرسال تذكير
                  </Button>
                )}

                {(invoice.status === 'pending' || invoice.status === 'overdue') && (
                  <Button
                    fullWidth
                    variant="outline"
                    leftIcon={<Icon name="check_circle" size={20} />}
                    onClick={() => setShowMarkPaidModal(true)}
                  >
                    تعليم كمدفوعة
                  </Button>
                )}

                <Button
                  fullWidth
                  variant="outline"
                  leftIcon={<Icon name="content_copy" size={20} />}
                  onClick={handleCopyLink}
                  disabled={!invoice.paymentLink}
                >
                  نسخ رابط الدفع
                </Button>

                <Button
                  fullWidth
                  variant="outline"
                  leftIcon={<Icon name="print" size={20} />}
                  onClick={() => window.print()}
                >
                  طباعة الفاتورة
                </Button>

                {invoice.status !== 'cancelled' && invoice.status !== 'paid' && (
                  <Button
                    fullWidth
                    variant="danger"
                    leftIcon={<Icon name="close" size={20} />}
                    onClick={() => setShowCancelModal(true)}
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
        <Dialog open onClose={() => !isCancelling && setShowCancelModal(false)} title="إلغاء الفاتورة" size="md" footer={<>              <Button
                fullWidth
                variant="outline"
                onClick={() => setShowCancelModal(false)}
                disabled={isCancelling}
              >
                تراجع
              </Button>
              <Button
                fullWidth
                variant="danger"
                onClick={handleCancel}
                disabled={isCancelling}
              >
                {isCancelling ? 'جاري الإلغاء...' : 'تأكيد الإلغاء'}
              </Button>
        </>}>
            <p className="text-on-surface-variant mb-6">
              هل أنت متأكد من إلغاء الفاتورة <span className="font-mono font-medium">{invoice.invoiceNumber || invoice.id}</span>؟
              لن يتمكن العميل من دفعها بعد الإلغاء.
            </p>
        </Dialog>
      )}

      {/* Mark Paid Modal */}
      {showMarkPaidModal && (
        <Dialog open onClose={() => !isMarkingPaid && setShowMarkPaidModal(false)} title="تعليم الفاتورة كمدفوعة" size="md" footer={<>              <Button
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
        </>}>
            <p className="text-on-surface-variant mb-4">
              استخدم هذا الخيار إذا دفع العميل الفاتورة <span className="font-mono font-medium">{invoice.invoiceNumber || invoice.id}</span> خارج NavaPay.
              لن يتمكن العميل من دفعها عبر الرابط بعد ذلك.
            </p>
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-on-surface mb-2">طريقة الدفع</label>
                <select
                  value={markPaidForm.method}
                  onChange={(e) => setMarkPaidForm({ ...markPaidForm, method: e.target.value as MarkInvoicePaidDto['method'] })}
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                  disabled={isMarkingPaid}
                >
                  <option value="cash">نقداً</option>
                  <option value="other">أخرى</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-on-surface mb-2">رقم المرجع / الإيصال (اختياري)</label>
                <input
                  type="text"
                  maxLength={100}
                  value={markPaidForm.reference || ''}
                  onChange={(e) => setMarkPaidForm({ ...markPaidForm, reference: e.target.value })}
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                  disabled={isMarkingPaid}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-on-surface mb-2">تاريخ الدفع (اختياري)</label>
                <input
                  type="date"
                  value={markPaidDate}
                  max={new Date().toLocaleDateString('en-CA')}
                  onChange={(e) => setMarkPaidDate(e.target.value)}
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                  disabled={isMarkingPaid}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-on-surface mb-2">ملاحظة (اختياري)</label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={markPaidForm.note || ''}
                  onChange={(e) => setMarkPaidForm({ ...markPaidForm, note: e.target.value })}
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 resize-none"
                  disabled={isMarkingPaid}
                />
              </div>
            </div>
        </Dialog>
      )}
    </div>
  );
}
