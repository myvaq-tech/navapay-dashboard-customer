import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import BackButton from '@/react-app/components/BackButton';
import Button from '@/react-app/components/Button';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import EmptyState from '@/react-app/components/EmptyState';
import { useToast } from '../contexts/ToastContext';
import { transactionsService, reportsService, Transaction, getErrorMessage } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';
import { LRM } from '@/react-app/components/ui/bidi';

// المدفوعات الناجحة فقط (المستردة كلياً أو جزئياً كانت مكتملة قبل الاسترداد)
const SETTLED_STATUSES: Transaction['status'][] = ['completed', 'partially_refunded', 'refunded'];

// Backend max page size; the history shows the newest rows of the selected range only
const HISTORY_FETCH_LIMIT = 100;

// YYYY-MM-DD (from <input type="date">) → local midnight. Not new Date('YYYY-MM-DD'), which is parsed as UTC.
const parseLocalDate = (value: string): Date | null => {
  const [y, m, d] = value.split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d, 0, 0, 0, 0);
};

const toLocalDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function POSHistory() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState('today');
  const [customFrom, setCustomFrom] = useState(() => toLocalDateString(new Date()));
  const [customTo, setCustomTo] = useState(() => toLocalDateString(new Date()));
  const [searchQuery, setSearchQuery] = useState('');
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isTruncated, setIsTruncated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  // Failed request: error state + "—" in the summary cards instead of "no transactions" and zeros
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { showToast } = useToast();

  // Validation of the custom range (no request is sent while it is invalid)
  const customStart = parseLocalDate(customFrom);
  const customEnd = parseLocalDate(customTo);
  const customError = filter !== 'custom' ? '' :
    !customStart || !customEnd ? 'حدّد تاريخ البداية وتاريخ النهاية' :
    customStart > customEnd ? 'يجب ألا يكون تاريخ البداية بعد تاريخ النهاية' : '';

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return {
      date: date.toLocaleDateString('ar-SY-u-nu-latn', { month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })
    };
  };

  const getDateRange = () => {
    const from = new Date();
    const to = new Date();
    to.setHours(23, 59, 59, 999);

    switch (filter) {
      case 'today':
        from.setHours(0, 0, 0, 0);
        break;
      case 'yesterday':
        from.setDate(from.getDate() - 1);
        from.setHours(0, 0, 0, 0);
        to.setDate(to.getDate() - 1);
        to.setHours(23, 59, 59, 999);
        break;
      case 'week':
        from.setDate(from.getDate() - 7);
        from.setHours(0, 0, 0, 0);
        break;
      case 'month':
        from.setDate(1);
        from.setHours(0, 0, 0, 0);
        break;
      case 'custom':
        if (customStart && customEnd) {
          from.setTime(customStart.getTime());
          to.setTime(customEnd.getTime());
          to.setHours(23, 59, 59, 999);
        }
        break;
      default:
        from.setHours(0, 0, 0, 0);
    }

    // حدود اليوم بالتوقيت المحلي (toISOString().split('T')[0] كان يُزيح التاريخ حسب UTC)
    return {
      from: from.toISOString(),
      to: to.toISOString()
    };
  };

  useEffect(() => {
    // Invalid custom range: show the validation message instead of silently falling back to today
    if (customError) {
      setTransactions([]);
      setTotalCount(0);
      setIsTruncated(false);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    const fetchTransactions = async () => {
      setIsLoading(true);
      try {
        const { from, to } = getDateRange();
        const response = await transactionsService.list({
          from,
          to,
          search: searchQuery || undefined,
          limit: HISTORY_FETCH_LIMIT
        });
        setTransactions(response.data || []);
        setTotalCount(response.total);
        setIsTruncated(!!response.truncated);
        setLoadError(null);
      } catch (error) {
        console.error('Failed to fetch transactions:', error);
        // Clear the rows so stale data from the previous request is not shown next to the error
        setTransactions([]);
        setTotalCount(0);
        setIsTruncated(false);
        setLoadError(getErrorMessage(error, 'تعذّر تحميل سجل العمليات'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, searchQuery, customFrom, customTo, reloadKey]);

  // Calculate totals — المدفوعات الناجحة فقط؛ الاسترجاعات من refundedAmount للدفعات المستردة
  const settledTransactions = transactions.filter(t => SETTLED_STATUSES.includes(t.status));

  const totalPayments = settledTransactions
    .filter(t => t.type === 'payment')
    .reduce((sum, t) => sum + t.amount, 0);

  const totalRefunds = settledTransactions
    .reduce((sum, t) => sum + (t.type === 'refund' ? t.amount : t.refundedAmount || 0), 0);

  const totalAmount = totalPayments - totalRefunds;

  const transactionCount = settledTransactions.length;

  const handleExport = async () => {
    if (customError) return;
    try {
      const { from, to } = getDateRange();
      const result = await reportsService.exportTransactions({ from, to, format: 'csv' });
      reportsService.downloadFile(result.data, result.filename, 'csv');
    } catch (error) {
      console.error('Failed to export:', error);
      showToast('error', getErrorMessage(error, 'فشل تصدير سجل العمليات'), 6000);
    }
  };

  return (
    <div className="bg-surface-container-low">
      <BackButton to="/pos" label="نقطة البيع" />
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest rounded-none border-x-0 border-t-0 p-4">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-4">
            <h1 className="text-2xl font-bold text-on-surface">سجل العمليات</h1>
            <div className="w-20"></div>
          </div>

          {/* Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="flex-1 relative">
              <Icon name="search" className="absolute start-3 top-1/2 transform -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="text"
                placeholder="بحث برقم العملية أو اسم العميل..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            >
              <option value="today">اليوم</option>
              <option value="yesterday">أمس</option>
              <option value="week">آخر 7 أيام</option>
              <option value="month">هذا الشهر</option>
              <option value="custom">تاريخ مخصص</option>
            </select>
            <Button onClick={handleExport} disabled={!!customError} leftIcon={<Icon name="download" size={20} />}>
              تصدير
            </Button>
          </div>

          {/* Custom date range */}
          {filter === 'custom' && (
            <div className="mt-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-2">من</label>
                  <input
                    type="date"
                    value={customFrom}
                    max={toLocalDateString(new Date())}
                    onChange={(e) => setCustomFrom(e.target.value)}
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface focus:border-on-surface focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-2">إلى</label>
                  <input
                    type="date"
                    value={customTo}
                    max={toLocalDateString(new Date())}
                    onChange={(e) => setCustomTo(e.target.value)}
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface focus:border-on-surface focus:outline-none"
                  />
                </div>
              </div>
              {customError && <p className="text-sm text-error mt-2">{customError}</p>}
            </div>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="max-w-6xl mx-auto p-4">
        {/* The totals below describe the loaded rows only */}
        {!customError && !searchQuery && totalCount > transactions.length && (
          <p className="text-sm text-on-surface-variant mb-3">
            يعرض أحدث {transactions.length} عملية من أصل <span className="font-numbers">{totalCount}</span>؛ الملخصات أدناه محسوبة من العمليات المعروضة فقط
          </p>
        )}
        {!customError && searchQuery && isTruncated && (
          <p className="text-sm text-on-surface-variant mb-3">
            نتائج البحث مأخوذة من أحدث {HISTORY_FETCH_LIMIT} عملية في الفترة المحددة فقط
          </p>
        )}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4">
            <p className="text-sm text-on-surface-variant mb-1">الإجمالي (صافي)</p>
            <p className="text-2xl font-bold text-on-surface font-numbers">{loadError ? '—' : formatCurrency(totalAmount)}</p>
          </div>
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4">
            <p className="text-sm text-on-surface-variant mb-1">المدفوعات</p>
            <p className="text-2xl font-bold text-success font-numbers">{loadError ? '—' : formatCurrency(totalPayments)}</p>
          </div>
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4">
            <p className="text-sm text-on-surface-variant mb-1">الاسترجاعات</p>
            <p className="text-2xl font-bold text-error font-numbers">{loadError ? '—' : formatCurrency(totalRefunds)}</p>
          </div>
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4">
            <p className="text-sm text-on-surface-variant mb-1">عدد العمليات</p>
            <p className="text-2xl font-bold text-on-surface font-numbers">{loadError ? '—' : transactionCount}</p>
          </div>
        </div>

        {/* Transactions List */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          {isLoading ? (
            <SkeletonTable rows={6} />
          ) : loadError ? (
            <EmptyState
              icon="error"
              title="تعذّر تحميل سجل العمليات"
              description={loadError}
              actionLabel="إعادة المحاولة"
              onAction={() => setReloadKey((k) => k + 1)}
            />
          ) : transactions.length === 0 ? (
            <div className="text-center py-16">
              <p className="text-on-surface-variant">لا توجد عمليات</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-4 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">رقم العملية</th>
                    <th className="px-4 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">اسم العميل</th>
                    <th className="px-4 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">طريقة الدفع</th>
                    <th className="px-4 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ</th>
                    <th className="px-4 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">الوقت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {transactions.map((transaction) => {
                    const { date, time } = formatDateTime(transaction.createdAt);
                    return (
                      <tr
                        key={transaction.id}
                        className="hover:bg-surface-container-low cursor-pointer transition-colors"
                        onClick={() => navigate(`/transactions/${transaction.id}`)}
                      >
                        <td className="px-4 py-4">
                          <span className="font-mono text-sm text-on-surface">{transaction.id}</span>
                        </td>
                        <td className="px-4 py-4">
                          <div>
                            <p className="font-medium text-on-surface">{transaction.customerName}</p>
                            <p className="text-sm text-on-surface-variant font-numbers"><bdi>{transaction.customerPhone}</bdi></p>
                          </div>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center px-2 py-1 rounded-np-xs text-xs font-medium bg-surface-container-low text-primary">
                            {transaction.method === 'nfc' ? 'NFC' :
                             transaction.method === 'qr' ? 'QR' :
                             transaction.method === 'link' ? 'رابط دفع' : 'رقم الجوال'}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className={`font-bold font-numbers ${
                            transaction.type === 'payment' ? 'text-success' : 'text-error'
                          }`}>
                            {LRM}{transaction.type === 'payment' ? '+' : '-'}{formatCurrency(transaction.amount)}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <div className="text-sm">
                            <p className="text-on-surface">{date}</p>
                            <p className="text-on-surface-variant font-numbers">{time}</p>
                          </div>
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
    </div>
  );
}
