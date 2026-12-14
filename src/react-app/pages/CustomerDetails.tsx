import { useState, useEffect } from 'react';
import IconBadge from '@/react-app/components/ui/IconBadge';
import { useBreadcrumbLabel } from '@/react-app/navigation/BreadcrumbContext';
import { useParams, Link } from 'react-router';

import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { ApiError } from '@/react-app/services/api';
import { customersService, Customer, CustomerTransaction, getErrorMessage } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';
import { LRM } from '@/react-app/components/ui/bidi';

export default function CustomerDetails() {
  const { id } = useParams<{ id: string }>();

  const [customer, setCustomer] = useState<Customer | null>(null);
  // Breadcrumb shows the name already loaded by this page (display only)
  useBreadcrumbLabel(customer?.name);
  const [customerTransactions, setCustomerTransactions] = useState<CustomerTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'payment' | 'refund'>('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  // Backend total for this customer: only the first page is loaded (GET /merchant/customers/:id/transactions)
  const [transactionsTotal, setTransactionsTotal] = useState(0);
  const [selectedTransaction, setSelectedTransaction] = useState<CustomerTransaction | null>(null);
  // Failed customer load (null for a real 404), failed transactions load, and the retry trigger for both
  const [loadError, setLoadError] = useState<string | null>(null);
  const [transactionsError, setTransactionsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  // Load customer data
  useEffect(() => {
    const loadCustomer = async () => {
      if (!id) return;

      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await customersService.getById(id);
        setCustomer(data);
      } catch (error) {
        console.error('Failed to load customer:', error);
        setCustomer(null);
        // "غير موجود" only for a real 404; anything else is a load error with retry
        if (!(error instanceof ApiError && error.statusCode === 404)) {
          setLoadError(getErrorMessage(error, 'فشل في تحميل العميل'));
        }
      } finally {
        setIsLoading(false);
      }
    };

    loadCustomer();
  }, [id, reloadKey]);

  // Load customer transactions
  useEffect(() => {
    const loadTransactions = async () => {
      if (!id) return;

      setIsLoadingTransactions(true);
      setTransactionsError(null);
      try {
        const response = await customersService.getTransactions(id);
        setCustomerTransactions(response.data ?? []);
        setTransactionsTotal(response.total ?? 0);
      } catch (error) {
        console.error('Failed to load transactions:', error);
        // Section-level error (the customer card stays visible)
        setCustomerTransactions([]);
        setTransactionsTotal(0);
        setTransactionsError(getErrorMessage(error, 'فشل في تحميل سجل العمليات'));
      } finally {
        setIsLoadingTransactions(false);
      }
    };

    loadTransactions();
  }, [id, reloadKey]);

  if (isLoading) {
    return (
      <>
        <div className="space-y-6 animate-fadeIn">
          <SkeletonTable rows={6} />
        </div>
      </>
    );
  }

  if (!customer && loadError) {
    return (
      <>
        <EmptyState
          icon="error"
          title="تعذّر تحميل العميل"
          description={loadError}
          actionLabel="إعادة المحاولة"
          onAction={() => setReloadKey((k) => k + 1)}
        />
      </>
    );
  }

  if (!customer) {
    return (
      <>
        <div className="text-center py-16">
          <h2 className="text-2xl font-bold text-on-surface mb-2">العميل غير موجود</h2>
          <p className="text-on-surface-variant mb-6">لم يتم العثور على هذا العميل</p>
          <Link to="/customers">
            <Button>العودة للعملاء</Button>
          </Link>
        </div>
      </>
    );
  }

  // Start of the selected period in local time (null = all periods)
  const getPeriodStart = (): Date | null => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    switch (periodFilter) {
      case 'today':
        return start;
      case 'week':
        start.setDate(start.getDate() - 7);
        return start;
      case 'month':
        start.setDate(1);
        return start;
      case 'year':
        start.setMonth(0, 1);
        return start;
      default:
        return null;
    }
  };
  const periodStart = getPeriodStart();

  // Apply filters (on the loaded transactions only)
  const filteredTransactions = customerTransactions.filter(transaction => {
    if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
    if (periodStart && new Date(transaction.createdAt) < periodStart) return false;
    return true;
  });

  // Only the first page of the customer's transactions is loaded
  const isPartiallyLoaded = transactionsTotal > customerTransactions.length;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('ar-SY-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return {
      date: date.toLocaleDateString('ar-SY-u-nu-latn', { month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })
    };
  };

  const getStatusBadge = (status: CustomerTransaction['status']) => {
    const badges: Record<string, { text: string; class: string }> = {
      completed: { text: 'مكتملة', class: 'bg-success-container text-success' },
      pending: { text: 'معلقة', class: 'bg-pending-container text-pending' },
      failed: { text: 'فاشلة', class: 'bg-error-container text-error' },
      processing: { text: 'قيد المعالجة', class: 'bg-pending-container text-pending' },
      refunded: { text: 'مستردة', class: 'bg-error-container text-error' },
      partially_refunded: { text: 'مستردة جزئياً', class: 'bg-error-container text-error' },
      cancelled: { text: 'ملغاة', class: 'bg-surface-container text-on-surface-variant' }
    };
    return badges[status] || badges['pending'];
  };

  // Incoming money uses the incoming tone (DS 9.9); refunds and transfers stay neutral
  const getTypeIcon = (type: CustomerTransaction['type']) => {
    if (type === 'payment') return <IconBadge icon="arrow_downward" tone="incoming" size={32} />;
    if (type === 'refund') return <IconBadge icon="undo" size={32} />;
    return <IconBadge icon="swap_horiz" size={32} />;
  };

  const getMethodText = (method: CustomerTransaction['method']) => {
    const methods: Record<string, string> = {
      nfc: 'NFC',
      qr: 'QR',
      phone: 'رقم الجوال',
      wallet: 'المحفظة',
      link: 'رابط دفع'
    };
    return methods[method] || method;
  };

  // Calculate period stats
  const totalPayments = filteredTransactions
    .filter(t => t.type === 'payment')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalRefunds = filteredTransactions
    .filter(t => t.type === 'refund')
    .reduce((sum, t) => sum + t.amount, 0);

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="mb-6">

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-start justify-between mb-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-ink-surface rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-on-ink-surface font-bold text-3xl">
                    {customer.name.charAt(0)}
                  </span>
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-on-surface mb-1">{customer.name}</h1>
                  <div className="flex flex-wrap items-center gap-4 text-on-surface-variant">
                    <div className="flex items-center gap-2">
                      <Icon name="call" size={16} />
                      <span className="font-numbers"><bdi>{customer.phone}</bdi></span>
                    </div>
                    {customer.email && (
                      <div className="flex items-center gap-2">
                        <Icon name="mail" size={16} />
                        <span>{customer.email}</span>
                      </div>
                    )}
                    {customer.lastTransactionAt && (
                      <div className="flex items-center gap-2">
                        <Icon name="calendar_today" size={16} />
                        <span>آخر تعامل: {formatDate(customer.lastTransactionAt)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <Button variant="outline" leftIcon={<Icon name="download" size={20} />} onClick={() => {
                if (!customer) return;
                const headers = ['الاسم', 'الهاتف', 'البريد', 'إجمالي الإنفاق', 'عدد العمليات', 'آخر تعامل'];
                const row = [
                  customer.name,
                  customer.phone,
                  customer.email || '-',
                  customer.totalSpent?.toString() || '0',
                  customer.transactionsCount?.toString() || '0',
                  customer.lastTransactionAt ? new Date(customer.lastTransactionAt).toLocaleDateString('ar-SY-u-nu-latn') : '-'
                ];
                const csvContent = '\uFEFF' + [headers, row].map(r => r.join(',')).join('\n');
                const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `customer-${customer.name}-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
              }}>
                تصدير البيانات
              </Button>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="attach_money" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">إجمالي الإنفاق</p>
                </div>
                <p className="text-3xl font-bold text-success font-numbers">{formatCurrency(customer.totalSpent)}</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="shopping_bag" size={20} className="text-primary" />
                  <p className="text-sm text-on-surface">عدد العمليات</p>
                </div>
                <p className="text-3xl font-bold text-primary font-numbers">{customer.transactionsCount}</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="trending_up" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">متوسط العملية</p>
                </div>
                <p className="text-2xl font-bold text-success font-numbers">
                  {formatCurrency(customer.transactionsCount > 0 ? customer.totalSpent / customer.transactionsCount : 0)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Icon name="filter_list" size={20} className="text-on-surface-variant" />
            <h2 className="text-lg font-bold text-on-surface">تصفية العمليات</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-on-surface mb-2">نوع العملية</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | 'payment' | 'refund')}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                <option value="all">كل الأنواع</option>
                <option value="payment">دفع</option>
                <option value="refund">استرجاع</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-on-surface mb-2">الفترة الزمنية</label>
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                <option value="all">كل الفترات</option>
                <option value="today">اليوم</option>
                <option value="week">آخر 7 أيام</option>
                <option value="month">هذا الشهر</option>
                <option value="year">هذا العام</option>
              </select>
            </div>

            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-on-surface mb-2">إحصائيات الفترة</label>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-success-container rounded-np-md p-2 text-center border border-outline-variant">
                  <p className="text-xs text-on-surface-variant mb-1">الدفعات</p>
                  <p className="text-sm font-bold text-success font-numbers">{formatCurrency(totalPayments)}</p>
                </div>
                <div className="bg-error-container rounded-np-md p-2 text-center border border-error/20">
                  <p className="text-xs text-on-surface-variant mb-1">الاسترجاعات</p>
                  <p className="text-sm font-bold text-error font-numbers">{formatCurrency(totalRefunds)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Transactions History */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant">
            <h2 className="text-xl font-bold text-on-surface">سجل العمليات</h2>
            <p className="text-sm text-on-surface-variant">
              عرض <span className="font-bold font-numbers">{transactionsError ? '—' : filteredTransactions.length}</span> عملية
              {isPartiallyLoaded && (
                <> من أصل <span className="font-bold font-numbers">{transactionsTotal}</span> عملية للعميل (المحمّلة منها <span className="font-bold font-numbers">{customerTransactions.length}</span>)</>
              )}
            </p>
            {isPartiallyLoaded && (typeFilter !== 'all' || periodFilter !== 'all') && (
              <p className="text-xs text-on-surface-variant mt-1">
                الفلتر يطبَّق على أحدث {customerTransactions.length} عملية محمّلة فقط من أصل {transactionsTotal}
              </p>
            )}
          </div>

          {isLoadingTransactions ? (
            <SkeletonTable rows={5} />
          ) : transactionsError ? (
            <EmptyState
              icon="error"
              title="تعذّر تحميل سجل العمليات"
              description={transactionsError}
              actionLabel="إعادة المحاولة"
              onAction={() => setReloadKey((k) => k + 1)}
            />
          ) : filteredTransactions.length === 0 ? (
            <EmptyState icon="shopping_bag" title="لا توجد عمليات" description="لم يقم هذا العميل بأي عمليات بعد" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">رقم العملية</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">النوع</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الطريقة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الحالة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">التاريخ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredTransactions.map((transaction) => {
                    const { date, time } = formatDateTime(transaction.createdAt);
                    const badge = getStatusBadge(transaction.status);

                    return (
                      <tr key={transaction.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-6 py-4">
                          <span className="font-mono text-sm text-on-surface">{transaction.referenceNumber || transaction.id}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            {getTypeIcon(transaction.type)}
                            <span className="text-sm text-on-surface">
                              {transaction.type === 'payment' ? 'دفع' :
                               transaction.type === 'refund' ? 'استرجاع' : 'تحويل'}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`font-bold font-numbers ${
                            transaction.type === 'payment' ? 'text-success' : 'text-error'
                          }`}>
                            {LRM}{transaction.type === 'payment' ? '+' : '-'}{formatCurrency(transaction.amount)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-np-xs text-xs font-medium bg-surface-container-low text-primary">
                            {getMethodText(transaction.method)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-np-xs text-xs font-medium ${badge.class}`}>
                            {badge.text}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm">
                            <p className="text-on-surface">{date}</p>
                            <p className="text-on-surface-variant font-numbers">{time}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <Button
                            size="sm"
                            variant="outline"
                            leftIcon={<Icon name="visibility" size={16} />}
                            onClick={() => setSelectedTransaction(transaction)}
                          >
                            عرض
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Transaction Details Modal */}
      {selectedTransaction && (
        <TransactionDetailsModal
          transaction={selectedTransaction}
          customer={customer}
          onClose={() => setSelectedTransaction(null)}
        />
      )}
    </>
  );
}

function TransactionDetailsModal({ transaction, customer, onClose }: { transaction: CustomerTransaction; customer: Customer; onClose: () => void }) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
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

  const getStatusBadge = (status: CustomerTransaction['status']) => {
    const badges: Record<string, { text: string; class: string }> = {
      completed: { text: 'مكتملة', class: 'bg-success-container text-success' },
      pending: { text: 'معلقة', class: 'bg-pending-container text-pending' },
      failed: { text: 'فاشلة', class: 'bg-error-container text-error' },
      processing: { text: 'قيد المعالجة', class: 'bg-pending-container text-pending' },
      refunded: { text: 'مستردة', class: 'bg-error-container text-error' },
      partially_refunded: { text: 'مستردة جزئياً', class: 'bg-error-container text-error' },
      cancelled: { text: 'ملغاة', class: 'bg-surface-container text-on-surface-variant' }
    };
    return badges[status] || badges['pending'];
  };

  const badge = getStatusBadge(transaction.status);

  return (
    <Dialog open onClose={onClose} title="تفاصيل العملية" description={<bdi>{transaction.referenceNumber || transaction.id}</bdi>} size="lg" dismissible={false}>
        <div className="space-y-6">
          {/* Status and Type */}
          <div className="flex items-center gap-4">
            <span className={`px-4 py-2 rounded-np-md text-sm font-medium ${badge.class}`}>
              {badge.text}
            </span>
            <span className="px-4 py-2 rounded-np-md text-sm font-medium bg-surface-container text-on-surface">
              {transaction.type === 'payment' ? 'دفع' :
               transaction.type === 'refund' ? 'استرجاع' : 'تحويل'}
            </span>
          </div>

          {/* Amount */}
          <div className="bg-surface-container-low rounded-np-md p-6 text-center border border-outline-variant">
            <p className="text-sm text-on-surface-variant mb-2">المبلغ</p>
            <p className={`text-4xl font-bold font-numbers ${
              transaction.type === 'payment' ? 'text-success' : 'text-error'
            }`}>
              {LRM}{transaction.type === 'payment' ? '+' : '-'}{formatCurrency(transaction.amount)}
            </p>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">اسم العميل</p>
              <p className="font-medium text-on-surface">{customer.name}</p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">رقم الجوال</p>
              <p className="font-medium text-on-surface font-numbers"><bdi>{customer.phone}</bdi></p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">طريقة الدفع</p>
              <p className="font-medium text-on-surface">
                {transaction.method === 'nfc' ? 'NFC - تقريب الجوال' :
                 transaction.method === 'qr' ? 'QR - مسح الرمز' :
                 transaction.method === 'link' ? 'رابط دفع' :
                 'رقم الجوال'}
              </p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">التاريخ والوقت</p>
              <p className="font-medium text-on-surface text-sm">{formatDateTime(transaction.createdAt)}</p>
            </div>
            {transaction.employeeName && (
              <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
                <p className="text-sm text-on-surface-variant mb-1">الموظف المنفذ</p>
                <p className="font-medium text-on-surface">{transaction.employeeName}</p>
              </div>
            )}
            {transaction.branchName && (
              <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
                <p className="text-sm text-on-surface-variant mb-1">الفرع</p>
                <p className="font-medium text-on-surface">{transaction.branchName}</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-outline-variant">
            <Button variant="outline" fullWidth leftIcon={<Icon name="print" size={20} />} onClick={() => window.print()}>
              طباعة إيصال
            </Button>
            <Button variant="outline" fullWidth onClick={onClose}>
              إغلاق
            </Button>
          </div>
        </div>
    </Dialog>
  );
}
