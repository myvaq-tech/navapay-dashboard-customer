import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router';
import { Search, Download, Eye, X, RotateCcw, Receipt, Loader2 } from 'lucide-react';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { useToast } from '@/react-app/contexts/ToastContext';
import { transactionsService, branchesService, getErrorMessage, Transaction, TransactionStats } from '../services';

// تاريخ محلي بصيغة YYYY-MM-DD (لاسم ملف التصدير)
const toLocalDateString = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

type TransactionType = 'all' | 'payment' | 'refund' | 'transfer';
type TransactionStatus = 'all' | 'completed' | 'pending' | 'failed';
type PaymentMethod = 'all' | 'nfc' | 'qr' | 'phone';

export default function Transactions() {
  const { showToast } = useToast();
  // /transactions/:id (رابط المشاركة) يفتح تفاصيل العملية مباشرة
  const { id: routeTransactionId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [branchNames, setBranchNames] = useState<Record<string, string>>({});
  const [reloadKey, setReloadKey] = useState(0);
  // showToast يتغيّر مع كل إعادة رسم لمزوّد التنبيهات، فنقرؤه من ref كي لا يُعاد جلب العملية بعد كل تنبيه
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [stats, setStats] = useState<TransactionStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TransactionType>('all');
  const [statusFilter, setStatusFilter] = useState<TransactionStatus>('all');
  const [methodFilter, setMethodFilter] = useState<PaymentMethod>('all');
  const [periodFilter, setPeriodFilter] = useState('today');
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  // Type / status / method / search results are filtered from the newest 100 payments in the period only
  const [isTruncated, setIsTruncated] = useState(false);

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
    const to = new Date();
    const from = new Date();
    to.setHours(23, 59, 59, 999);

    switch (periodFilter) {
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
        // هذا الشهر = من بداية الشهر الحالي
        from.setDate(1);
        from.setHours(0, 0, 0, 0);
        break;
      default:
        from.setHours(0, 0, 0, 0);
    }

    // حدود الفترة بالتوقيت المحلي كطوابع ISO كاملة (toISOString().split('T')[0] كان يُزيح اليوم حسب UTC)
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      fromDate: toLocalDateString(from),
      toDate: toLocalDateString(to)
    };
  };

  // أسماء الفروع لعرض branchName (الخادم يُرجع branchId فقط)
  useEffect(() => {
    branchesService.list()
      .then((branches) => setBranchNames(Object.fromEntries(branches.map(b => [b.id, b.name]))))
      .catch(() => { /* بدون أسماء فروع */ });
  }, []);

  // فتح تفاصيل عملية من الرابط /transactions/:id
  useEffect(() => {
    if (!routeTransactionId) return;
    let cancelled = false;
    transactionsService.getById(routeTransactionId)
      .then((tx) => { if (!cancelled) setSelectedTransaction(tx); })
      .catch((error) => {
        if (!cancelled) showToastRef.current('error', getErrorMessage(error, 'تعذّر تحميل تفاصيل العملية'));
      });
    return () => { cancelled = true; };
  }, [routeTransactionId]);

  const withBranchName = (tx: Transaction): Transaction =>
    tx.branchId && !tx.branchName && branchNames[tx.branchId] ? { ...tx, branchName: branchNames[tx.branchId] } : tx;

  const closeDetails = () => {
    setSelectedTransaction(null);
    if (routeTransactionId) navigate('/transactions', { replace: true });
  };

  useEffect(() => {
    const loadTransactions = async () => {
      setIsLoading(true);
      try {
        const { from, to } = getDateRange();
        const filters: any = { from, to, page, limit: 20 };

        if (typeFilter !== 'all') filters.type = typeFilter;
        if (statusFilter !== 'all') filters.status = statusFilter;
        if (methodFilter !== 'all') filters.method = methodFilter;
        if (searchQuery) filters.search = searchQuery;

        const [transactionsResponse, statsResponse] = await Promise.all([
          transactionsService.list(filters),
          transactionsService.getStats({ from, to })
        ]);

        setTransactions(transactionsResponse.data ?? []);
        setTotal(transactionsResponse.total);
        setTotalPages(transactionsResponse.totalPages);
        setIsTruncated(!!transactionsResponse.truncated);
        setStats(statsResponse);
      } catch (error) {
        console.error('Failed to load transactions:', error);
      } finally {
        setIsLoading(false);
      }
    };

    loadTransactions();
  }, [typeFilter, statusFilter, methodFilter, periodFilter, searchQuery, page, reloadKey]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const totalAmount = stats?.totalAmount || 0;
  const totalTransactions = stats?.totalTransactions || 0;
  const averageTransaction = stats?.averageTransaction || 0;
  const highestTransaction = stats?.highestTransaction || 0;

  const filteredTransactions = transactions;

  const getStatusBadge = (status: Transaction['status']) => {
    const badges = {
      completed: { text: 'مكتملة', class: 'bg-accent-50 text-accent-700' },
      pending: { text: 'معلقة', class: 'bg-amber-50 text-warning' },
      failed: { text: 'فاشلة', class: 'bg-red-50 text-error' },
      processing: { text: 'قيد المعالجة', class: 'bg-amber-50 text-warning' },
      refunded: { text: 'مستردة', class: 'bg-gray-100 text-gray-600' },
      partially_refunded: { text: 'مستردة جزئياً', class: 'bg-gray-100 text-gray-600' },
      cancelled: { text: 'ملغاة', class: 'bg-gray-100 text-gray-500' }
    };
    return badges[status];
  };

  const getTypeIcon = (type: Transaction['type']) => {
    if (type === 'payment') return '↓';
    if (type === 'refund') return '↩';
    return '→';
  };

  const getMethodText = (method: Transaction['method']) => {
    const methods = {
      nfc: 'NFC',
      qr: 'QR',
      phone: 'رقم الجوال',
      link: 'رابط دفع'
    };
    return methods[method] || method;
  };

  const handleExport = async () => {
    setIsExporting(true);
    showToast('info', 'جاري تصدير البيانات...');
    try {
      const { from, to, fromDate, toDate } = getDateRange();
      const filters: any = { from, to, format: 'csv' };

      if (typeFilter !== 'all') filters.type = typeFilter;
      if (statusFilter !== 'all') filters.status = statusFilter;

      const blob = await transactionsService.export(filters);

      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `transactions-${fromDate}-${toDate}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);

      showToast('success', 'تم تصدير البيانات بنجاح');
    } catch (error) {
      console.error('Failed to export:', error);
      showToast('error', 'فشل تصدير البيانات');
    } finally {
      setIsExporting(false);
    }
  };

  const selectClasses = "px-4 py-2.5 border border-gray-200 rounded-xl focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all bg-white text-sm";

  return (
    <div className="bg-surface">
      {/* Header */}
      <div className="glass-card mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6 animate-fadeIn">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl md:text-3xl font-bold text-gray-900">العمليات</h1>
          <Button
            leftIcon={isExporting ? <Loader2 size={20} className="animate-spin" /> : <Download size={20} />}
            onClick={handleExport}
            disabled={isExporting}
          >
            {isExporting ? 'جاري التصدير...' : 'تصدير'}
          </Button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="بحث برقم العملية أو العميل..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pr-10 pl-4 py-2.5 border border-gray-200 rounded-xl focus:border-primary focus:ring-2 focus:ring-primary/10 transition-all bg-white text-sm"
            />
          </div>

          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as TransactionType)} className={selectClasses}>
            <option value="all">كل الأنواع</option>
            <option value="payment">دفع</option>
            <option value="refund">استرجاع</option>
            <option value="transfer">تحويل</option>
          </select>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as TransactionStatus)} className={selectClasses}>
            <option value="all">كل الحالات</option>
            <option value="completed">مكتملة</option>
            <option value="pending">معلقة</option>
            <option value="failed">فاشلة</option>
          </select>

          <select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)} className={selectClasses}>
            <option value="today">اليوم</option>
            <option value="yesterday">أمس</option>
            <option value="week">آخر 7 أيام</option>
            <option value="month">هذا الشهر</option>
          </select>

          <select value={methodFilter} onChange={(e) => setMethodFilter(e.target.value as PaymentMethod)} className={selectClasses}>
            <option value="all">كل الطرق</option>
            <option value="nfc">NFC</option>
            <option value="qr">QR</option>
            <option value="phone">رقم الجوال</option>
          </select>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="p-4 md:p-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 animate-slideUp">
          <div className="glass-card p-3 md:p-5">
            <p className="text-xs md:text-sm text-gray-500 mb-1">إجمالي الفترة</p>
            <p className="text-lg md:text-2xl font-bold text-gray-900 font-numbers">{formatCurrency(totalAmount)}</p>
          </div>
          <div className="glass-card p-3 md:p-5">
            <p className="text-xs md:text-sm text-gray-500 mb-1">عدد العمليات</p>
            <p className="text-lg md:text-2xl font-bold text-gray-900 font-numbers">{totalTransactions}</p>
          </div>
          <div className="glass-card p-3 md:p-5">
            <p className="text-xs md:text-sm text-gray-500 mb-1">متوسط العملية</p>
            <p className="text-lg md:text-2xl font-bold text-gray-900 font-numbers">{formatCurrency(averageTransaction)}</p>
          </div>
          <div className="glass-card p-3 md:p-5">
            <p className="text-xs md:text-sm text-gray-500 mb-1">أعلى عملية</p>
            <p className="text-lg md:text-2xl font-bold text-gray-900 font-numbers">{formatCurrency(highestTransaction)}</p>
          </div>
        </div>

        {/* Transactions Table */}
        <div className="glass-card overflow-hidden">
          {isLoading ? (
            <SkeletonTable rows={8} />
          ) : filteredTransactions.length === 0 ? (
            searchQuery || typeFilter !== 'all' || statusFilter !== 'all' || methodFilter !== 'all' ? (
              <EmptyState
                icon={Search}
                title="لا توجد نتائج"
                description="جرب تعديل الفلاتر أو البحث بكلمات مختلفة"
              />
            ) : (
              <EmptyState
                icon={Receipt}
                title="لا توجد عمليات"
                description="ستظهر هنا جميع عمليات الدفع والتحويل والاسترجاع"
              />
            )
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50/50 border-b border-gray-100">
                    <tr>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">رقم العملية</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">النوع</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">العميل</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">المبلغ</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">الطريقة</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">الحالة</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">التاريخ</th>
                      <th className="px-4 md:px-6 py-3 text-right text-xs font-semibold text-gray-500 uppercase">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredTransactions.map((transaction) => {
                      const { date, time } = formatDateTime(transaction.createdAt);
                      const badge = getStatusBadge(transaction.status);

                      return (
                        <tr key={transaction.id} className="hover:bg-primary-50/30 transition-colors">
                          <td className="px-4 md:px-6 py-4">
                            <span className="font-mono text-sm text-gray-600">{transaction.id}</span>
                          </td>
                          <td className="px-4 md:px-6 py-4">
                            <div className="flex items-center gap-2">
                              <span className={`w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold ${
                                transaction.type === 'payment' ? 'bg-accent-50 text-accent' : 'bg-red-50 text-error'
                              }`}>{getTypeIcon(transaction.type)}</span>
                              <span className="text-sm text-gray-700">
                                {transaction.type === 'payment' ? 'دفع' :
                                 transaction.type === 'refund' ? 'استرجاع' : 'تحويل'}
                              </span>
                            </div>
                          </td>
                          <td className="px-4 md:px-6 py-4">
                            <div>
                              <p className="font-medium text-gray-900 text-sm">{transaction.customerName}</p>
                              <p className="text-xs text-gray-400 font-numbers">{transaction.customerPhone}</p>
                            </div>
                          </td>
                          <td className="px-4 md:px-6 py-4">
                            <span className={`font-bold font-numbers text-sm ${
                              transaction.type === 'payment' ? 'text-accent' : 'text-error'
                            }`}>
                              {transaction.type === 'payment' ? '+' : '-'}{formatCurrency(transaction.amount)}
                            </span>
                          </td>
                          <td className="px-4 md:px-6 py-4">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium bg-primary-50 text-primary">
                              {getMethodText(transaction.method)}
                            </span>
                          </td>
                          <td className="px-4 md:px-6 py-4">
                            <span className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium ${badge.class}`}>
                              {badge.text}
                            </span>
                          </td>
                          <td className="px-4 md:px-6 py-4">
                            <div className="text-sm">
                              <p className="text-gray-700">{date}</p>
                              <p className="text-gray-400 font-numbers text-xs">{time}</p>
                            </div>
                          </td>
                          <td className="px-4 md:px-6 py-4">
                            <Button
                              size="sm"
                              variant="ghost"
                              leftIcon={<Eye size={16} />}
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

              {/* Pagination */}
              <div className="px-6 py-4 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-500">
                    عرض <span className="font-medium text-gray-700">{filteredTransactions.length}</span> من أصل <span className="font-medium text-gray-700">{total}</span> عملية
                    {isTruncated && <span className="block text-xs text-gray-400 mt-1">النتائج المفلترة مأخوذة من أحدث 100 عملية في الفترة المحددة فقط</span>}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      className="px-4 py-2 border border-gray-200 rounded-xl hover:bg-primary-50 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => setPage(p => Math.max(1, p - 1))}
                      disabled={page <= 1}
                    >
                      السابق
                    </button>
                    <span className="px-4 py-2 text-sm font-medium text-gray-600">
                      {page} / {totalPages || 1}
                    </span>
                    <button
                      className="px-4 py-2 border border-gray-200 rounded-xl hover:bg-primary-50 transition-all text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                      onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                      disabled={page >= totalPages}
                    >
                      التالي
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Transaction Details Modal */}
      {selectedTransaction && (
        <TransactionDetailsModal
          transaction={withBranchName(selectedTransaction)}
          onClose={closeDetails}
          onRefunded={() => setReloadKey(k => k + 1)}
        />
      )}
    </div>
  );
}

function TransactionDetailsModal({ transaction, onClose, onRefunded }: { transaction: Transaction; onClose: () => void; onRefunded?: () => void }) {
  const { showToast } = useToast();
  const [isRefunding, setIsRefunding] = useState(false);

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

  const getStatusBadge = (status: Transaction['status']) => {
    const badges = {
      completed: { text: 'مكتملة', class: 'bg-accent-50 text-accent-700' },
      pending: { text: 'معلقة', class: 'bg-amber-50 text-warning' },
      failed: { text: 'فاشلة', class: 'bg-red-50 text-error' },
      processing: { text: 'قيد المعالجة', class: 'bg-amber-50 text-warning' },
      refunded: { text: 'مستردة', class: 'bg-gray-100 text-gray-600' },
      partially_refunded: { text: 'مستردة جزئياً', class: 'bg-gray-100 text-gray-600' },
      cancelled: { text: 'ملغاة', class: 'bg-gray-100 text-gray-500' }
    };
    return badges[status];
  };

  const badge = getStatusBadge(transaction.status);

  const handlePrintReceipt = () => {
    showToast('info', 'جاري طباعة الإيصال...');
    window.print();
  };

  const handleShare = () => {
    // التطبيق مُستضاف تحت BASE_URL (/merchant/)
    navigator.clipboard.writeText(`${window.location.origin}${import.meta.env.BASE_URL}transactions/${transaction.id}`);
    showToast('success', 'تم نسخ رابط المشاركة');
  };

  const handleRefund = async () => {
    setIsRefunding(true);
    try {
      await transactionsService.requestRefund(transaction.id);
      showToast('success', 'تم إنشاء طلب استرجاع بنجاح');
      onRefunded?.();
      onClose();
    } catch (error) {
      console.error('Failed to request refund:', error);
      showToast('error', getErrorMessage(error, 'فشل إنشاء طلب الاسترجاع'));
    } finally {
      setIsRefunding(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="glass-card max-w-2xl w-full p-6 md:p-8 animate-scaleIn max-h-[90vh] overflow-y-auto bg-white/95">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h3 className="text-xl font-bold text-gray-900 mb-1">تفاصيل العملية</h3>
            <p className="font-mono text-sm text-gray-400">{transaction.id}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-xl transition-colors"
          >
            <X size={20} className="text-gray-400" />
          </button>
        </div>

        <div className="space-y-5">
          {/* Status and Type */}
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1.5 rounded-xl text-sm font-medium ${badge.class}`}>
              {badge.text}
            </span>
            <span className="px-3 py-1.5 rounded-xl text-sm font-medium bg-gray-100 text-gray-600">
              {transaction.type === 'payment' ? 'دفع' :
               transaction.type === 'refund' ? 'استرجاع' : 'تحويل'}
            </span>
          </div>

          {/* Amount */}
          <div className="bg-gradient-to-l from-primary-50 to-accent-50 rounded-2xl p-6 text-center">
            <p className="text-sm text-gray-500 mb-2">المبلغ</p>
            <p className={`text-4xl font-bold font-numbers ${
              transaction.type === 'payment' ? 'text-accent' : 'text-error'
            }`}>
              {transaction.type === 'payment' ? '+' : '-'}{formatCurrency(transaction.amount)}
            </p>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 bg-gray-50 rounded-xl">
              <p className="text-xs text-gray-400 mb-1">اسم العميل</p>
              <p className="font-medium text-gray-900 text-sm">{transaction.customerName}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-xl">
              <p className="text-xs text-gray-400 mb-1">رقم الجوال</p>
              <p className="font-medium text-gray-900 font-numbers text-sm">{transaction.customerPhone}</p>
            </div>
            <div className="p-4 bg-gray-50 rounded-xl">
              <p className="text-xs text-gray-400 mb-1">طريقة الدفع</p>
              <p className="font-medium text-gray-900 text-sm">
                {transaction.method === 'nfc' ? 'NFC - تقريب الجوال' :
                 transaction.method === 'qr' ? 'QR - مسح الرمز' :
                 transaction.method === 'link' ? 'رابط دفع' :
                 'رقم الجوال'}
              </p>
            </div>
            <div className="p-4 bg-gray-50 rounded-xl">
              <p className="text-xs text-gray-400 mb-1">التاريخ والوقت</p>
              <p className="font-medium text-gray-900 font-numbers text-sm">{formatDateTime(transaction.createdAt)}</p>
            </div>
            {transaction.employeeName && (
              <div className="p-4 bg-gray-50 rounded-xl">
                <p className="text-xs text-gray-400 mb-1">الموظف المنفذ</p>
                <p className="font-medium text-gray-900 text-sm">{transaction.employeeName}</p>
              </div>
            )}
            {transaction.branchName && (
              <div className="p-4 bg-gray-50 rounded-xl">
                <p className="text-xs text-gray-400 mb-1">الفرع</p>
                <p className="font-medium text-gray-900 text-sm">{transaction.branchName}</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex flex-col md:flex-row gap-3 pt-4 border-t border-gray-100">
            <Button variant="outline" fullWidth leftIcon={<Download size={20} />} onClick={handlePrintReceipt}>
              طباعة إيصال
            </Button>
            <Button variant="outline" fullWidth leftIcon={<Download size={20} />} onClick={handleShare}>
              مشاركة
            </Button>
            {transaction.type === 'payment' && transaction.status === 'completed' && (
              <Button
                variant="outline"
                fullWidth
                leftIcon={isRefunding ? <Loader2 size={20} className="animate-spin" /> : <RotateCcw size={20} />}
                className="text-error border-error hover:bg-error/10"
                onClick={handleRefund}
                disabled={isRefunding}
              >
                {isRefunding ? 'جاري الاسترجاع...' : 'استرجاع'}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
