import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { useToast } from '@/react-app/contexts/ToastContext';
import { invoicesService, Invoice, toAbsoluteApiUrl, getErrorMessage } from '@/react-app/services';
import type { InvoiceStatusCounts } from '@/react-app/services/invoices.service';
import { Icon } from '@/react-app/components/ui/Icon';
import Chip from '@/react-app/components/ui/Chip';
import Dialog from '@/react-app/components/ui/Dialog';
import { isolate } from '@/react-app/components/ui/bidi';

type InvoiceStatus = 'all' | 'draft' | 'pending' | 'paid' | 'overdue' | 'cancelled';

const subTabs = [
  { label: 'كل الفواتير', path: '/invoices' },
  { label: 'الدورية', path: '/invoices/recurring' },
  { label: 'روابط الدفع', path: '/invoices/payment-links' },
];

export default function Invoices() {
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<InvoiceStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showActionsMenu, setShowActionsMenu] = useState<string | null>(null);
  const [invoiceToCancel, setInvoiceToCancel] = useState<Invoice | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  // Pending / overdue / search results are filtered from the newest 100 invoices only
  const [isTruncated, setIsTruncated] = useState(false);
  const [statusCounts, setStatusCounts] = useState<InvoiceStatusCounts>({});
  // Failed list request (message): shown as an error state with retry instead of an empty list
  const [loadError, setLoadError] = useState<string | null>(null);

  // Tab counts from GET /merchant/invoices/stats; tabs without a backend count show no number
  const fetchStatusCounts = useCallback(async () => {
    try {
      setStatusCounts(await invoicesService.getStats());
    } catch {
      // Counts are optional; the list still works without them
    }
  }, []);

  useEffect(() => {
    fetchStatusCounts();
  }, [fetchStatusCounts]);

  const fetchInvoices = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await invoicesService.list({
        page,
        limit: 10,
        status: activeTab === 'all' ? undefined : activeTab,
        search: searchQuery || undefined,
      });

      setInvoices(response.data || []);
      setTotalPages(response.totalPages || 1);
      setIsTruncated(!!response.truncated);
    } catch (error) {
      // Show an error state (with retry) instead of an empty or stale list
      setInvoices([]);
      setTotalPages(1);
      setIsTruncated(false);
      setLoadError(getErrorMessage(error, 'فشل في تحميل الفواتير'));
    } finally {
      setIsLoading(false);
    }
  }, [page, activeTab, searchQuery]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { text: string; class: string }> = {
      draft: { text: 'مسودة', class: 'bg-surface-container text-on-surface-variant' },
      pending: { text: 'معلقة', class: 'bg-pending-container text-pending' },
      paid: { text: 'مدفوعة', class: 'bg-success-container text-success' },
      overdue: { text: 'متأخرة', class: 'bg-error-container text-error' },
      cancelled: { text: 'ملغاة', class: 'bg-surface-container-low text-on-surface-variant' }
    };
    return badges[status] || badges.draft;
  };

  const getDaysUntilDue = (dueDate: string) => {
    const due = new Date(dueDate);
    const today = new Date();
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  const tabs: { id: InvoiceStatus; label: string }[] = [
    { id: 'all', label: 'الكل' },
    { id: 'draft', label: 'مسودة' },
    { id: 'pending', label: 'معلقة' },
    { id: 'paid', label: 'مدفوعة' },
    { id: 'overdue', label: 'متأخرة' },
    { id: 'cancelled', label: 'ملغاة' }
  ];

  const handleCopyPaymentLink = (invoice: Invoice) => {
    // Only the real link (built from paymentLinkToken) is copied; the button is disabled when an invoice has none
    if (!invoice.paymentLink) {
      showToast('error', 'لا يوجد رابط دفع لهذه الفاتورة');
      return;
    }
    navigator.clipboard.writeText(toAbsoluteApiUrl(invoice.paymentLink));
    showToast('success', 'تم نسخ رابط الدفع إلى الحافظة');
    setShowActionsMenu(null);
  };

  const handleSendReminder = async (invoice: Invoice) => {
    try {
      await invoicesService.sendPaymentReminder(invoice);
      showToast('success', `تم جدولة تذكير إلى ${isolate(invoice.customerName || invoice.customerPhone)}`);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إرسال التذكير'), 6000);
    }
  };

  const handleCancelInvoice = (invoice: Invoice) => {
    setInvoiceToCancel(invoice);
    setShowActionsMenu(null);
  };

  const handleConfirmCancel = async () => {
    if (!invoiceToCancel) return;
    try {
      await invoicesService.cancel(invoiceToCancel.id);
      showToast('warning', `تم إلغاء الفاتورة ${invoiceToCancel.invoiceNumber || invoiceToCancel.id}`);
      setInvoiceToCancel(null);
      fetchInvoices();
      fetchStatusCounts();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إلغاء الفاتورة'));
    }
  };

  // /send accepts drafts only; for pending/overdue invoices the customer gets a payment reminder instead
  const handleSendToCustomer = async (invoice: Invoice) => {
    if (invoice.status === 'pending' || invoice.status === 'overdue') {
      setShowActionsMenu(null);
      await handleSendReminder(invoice);
      return;
    }
    try {
      await invoicesService.sendInvoice(invoice.id);
      showToast('success', `تم إرسال الفاتورة إلى ${isolate(invoice.customerName || invoice.customerPhone)}`);
      setShowActionsMenu(null);
      fetchInvoices();
      fetchStatusCounts();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إرسال الفاتورة'));
    }
  };

  const handleExport = () => {
    if (invoices.length === 0) {
      showToast('warning', 'لا توجد فواتير للتصدير');
      return;
    }
    const headers = ['رقم الفاتورة', 'العميل', 'الهاتف', 'المبلغ', 'الحالة', 'تاريخ الاستحقاق'];
    const rows = invoices.map(inv => [
      inv.invoiceNumber || inv.id,
      inv.customerName,
      inv.customerPhone,
      inv.total,
      inv.status,
      inv.dueDate,
    ]);
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoices-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('success', 'تم تحميل التقرير');
  };

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6 animate-fadeIn">
        <div className="flex items-center justify-between mb-5">
          <h1 className="text-2xl md:text-3xl font-bold text-on-surface">الفواتير</h1>
          <Link to="/invoices/create">
            <Button leftIcon={<Icon name="add" size={20} />}>
              فاتورة جديدة
            </Button>
          </Link>
        </div>

        {/* Sub-navigation tabs */}
        <div className="flex gap-1 mb-5 bg-surface-container p-1 rounded-np-md overflow-x-auto">
          {subTabs.map(tab => (
            <Link
              key={tab.path}
              to={tab.path}
              className={`px-4 py-2 rounded-np-sm font-medium whitespace-nowrap transition-all text-sm ${
                location.pathname === tab.path
                  ? 'bg-surface-container-lowest text-primary '
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </div>

        {/* Status Tabs */}
        <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
          {tabs.map(tab => (
            <Chip selected={activeTab === tab.id}
              key={tab.id}
              onClick={() => {
                setActiveTab(tab.id);
                setPage(1);
              }}>
              {tab.label}
              {statusCounts[tab.id] !== undefined && (
                <span className="font-numbers ms-1.5 opacity-75">({statusCounts[tab.id]})</span>
              )}
            </Chip>
          ))}
        </div>

        {/* Search and Filters */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1 relative">
            <Icon name="search" className="absolute start-3 top-1/2 transform -translate-y-1/2 text-on-surface-variant" size={20} />
            <input
              type="text"
              placeholder="بحث بالرقم أو اسم العميل..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
            />
          </div>
          <Button variant="outline" leftIcon={<Icon name="download" size={20} />} onClick={handleExport}>
            تصدير
          </Button>
        </div>
      </div>

      {/* Invoices List */}
      <div className="p-4 md:p-6">
        {isLoading && invoices.length === 0 ? (
          <SkeletonTable rows={5} />
        ) : loadError ? (
          <EmptyState
            icon="error"
            title="تعذّر تحميل الفواتير"
            description={loadError}
            actionLabel="إعادة المحاولة"
            onAction={fetchInvoices}
          />
        ) : (
          <div className="space-y-3">
            {invoices.length === 0 ? (
              searchQuery ? (
                <EmptyState
                  icon="search"
                  title="لا توجد نتائج"
                  description="جرب البحث بكلمات مختلفة أو تحقق من الفلاتر المطبقة"
                />
              ) : (
                <EmptyState
                  icon="description"
                  title="لا توجد فواتير"
                  description="ابدأ بإنشاء فاتورتك الأولى لتتبع المدفوعات والديون"
                  actionLabel="إنشاء فاتورة جديدة"
                  onAction={() => navigate('/invoices/create')}
                />
              )
            ) : (
              invoices.map(invoice => {
                const badge = getStatusBadge(invoice.status);
                const daysUntilDue = getDaysUntilDue(invoice.dueDate);

                return (
                  <div
                    key={invoice.id}
                    className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-5 transition-all duration-200 animate-slideUp"
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-base font-bold text-on-surface"><bdi>{invoice.invoiceNumber || invoice.id}</bdi></h3>
                          <span className={`px-2.5 py-0.5 rounded-np-sm text-xs font-medium ${badge.class}`}>
                            {badge.text}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-sm text-on-surface-variant">
                          <span className="font-medium text-on-surface">{invoice.customerName}</span>
                          <span className="font-numbers"><bdi>{invoice.customerPhone}</bdi></span>
                        </div>
                      </div>

                      <div className="text-end">
                        <p className="text-xl font-bold text-on-surface font-numbers mb-1">
                          {formatCurrency(invoice.total)}
                        </p>
                        <p className="text-xs text-on-surface-variant">
                          {invoice.status === 'paid' && invoice.paidAt
                            ? `دُفعت في ${formatDate(invoice.paidAt)}`
                            : invoice.dueDate ? `تستحق في ${formatDate(invoice.dueDate)}` : 'بدون تاريخ استحقاق'
                          }
                        </p>
                        {invoice.status === 'pending' && daysUntilDue >= 0 && (
                          <p className="text-xs text-pending mt-1">
                            {daysUntilDue === 0 ? 'تستحق اليوم' : `تستحق خلال ${daysUntilDue} يوم`}
                          </p>
                        )}
                        {invoice.status === 'overdue' && invoice.dueDate && (
                          <p className="text-xs text-error mt-1">
                            متأخرة {Math.abs(daysUntilDue)} يوم
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {(invoice.status === 'pending' || invoice.status === 'overdue') && (
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Icon name="send" size={16} />}
                          onClick={() => handleSendReminder(invoice)}
                        >
                          تذكير
                        </Button>
                      )}
                      <Link to={`/invoices/${invoice.id}`}>
                        <Button size="sm" variant="ghost" leftIcon={<Icon name="visibility" size={16} />}>
                          عرض
                        </Button>
                      </Link>

                      <div className="relative">
                        <button
                          onClick={() => setShowActionsMenu(showActionsMenu === invoice.id ? null : invoice.id)}
                          className="p-2 hover:bg-surface-container rounded-full transition-colors"
                        >
                          <Icon name="more_vert" size={18} className="text-on-surface-variant" />
                        </button>

                        {showActionsMenu === invoice.id && (
                          <>
                            <div
                              className="fixed inset-0 z-10"
                              onClick={() => setShowActionsMenu(null)}
                            />
                            <div className="absolute end-0 top-full mt-1 rounded-np-md border border-outline-variant bg-surface-container-lowest py-2 z-20 min-w-48 animate-scaleIn">
                              {invoice.status === 'draft' && (
                                <Link to={`/invoices/${invoice.id}/edit`}>
                                  <button className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant text-sm">
                                    تعديل
                                  </button>
                                </Link>
                              )}
                              <button
                                onClick={() => handleCopyPaymentLink(invoice)}
                                disabled={!invoice.paymentLink}
                                className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                              >
                                <Icon name="content_copy" size={16} />
                                نسخ رابط الدفع
                              </button>
                              <button
                                onClick={() => window.print()}
                                className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm"
                              >
                                <Icon name="download" size={16} />
                                طباعة
                              </button>
                              <button
                                onClick={() => handleSendToCustomer(invoice)}
                                className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm"
                              >
                                <Icon name="send" size={16} />
                                إرسال للعميل
                              </button>
                              {invoice.status !== 'cancelled' && invoice.status !== 'paid' && (
                                <button
                                  onClick={() => handleCancelInvoice(invoice)}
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
                );
              })
            )}
          </div>
        )}

        {isTruncated && (
          <p className="mt-4 text-xs text-on-surface-variant text-center">
            النتائج المعروضة مأخوذة من أحدث 100 فاتورة فقط
          </p>
        )}

        {/* Pagination */}
        {invoices.length > 0 && totalPages > 1 && (
          <div className="mt-6 flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page === 1}
              onClick={() => setPage(p => p - 1)}
            >
              السابق
            </Button>
            <span className="px-4 py-2 text-sm text-on-surface-variant">
              صفحة {page} من {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page === totalPages}
              onClick={() => setPage(p => p + 1)}
            >
              التالي
            </Button>
          </div>
        )}
      </div>

      {/* Cancel Confirmation Modal */}
      {invoiceToCancel && (
        <Dialog open onClose={() => setInvoiceToCancel(null)} title="تأكيد إلغاء الفاتورة" size="sm" footer={<>              <Button variant="outline" fullWidth onClick={() => setInvoiceToCancel(null)}>
                تراجع
              </Button>
              <Button variant="danger" fullWidth onClick={handleConfirmCancel}>
                إلغاء الفاتورة
              </Button>
        </>}>
            <p className="text-on-surface-variant text-sm mb-6">
              هل أنت متأكد من إلغاء الفاتورة{' '}
              <bdi className="font-bold text-on-surface">{invoiceToCancel.invoiceNumber || invoiceToCancel.id}</bdi>
              {' '}للعميل{' '}
              <span className="font-bold text-on-surface">{invoiceToCancel.customerName}</span>؟
              <br />
              <span className="text-error text-xs mt-1 block">لا يمكن التراجع عن هذا الإجراء.</span>
            </p>
        </Dialog>
      )}
    </div>
  );
}
