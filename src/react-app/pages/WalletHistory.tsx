import { useState, useEffect } from 'react';
import Button from '@/react-app/components/Button';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import EmptyState from '@/react-app/components/EmptyState';
import { walletService, WalletTransaction, getErrorMessage } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';
import { LRM } from '@/react-app/components/ui/bidi';

type TransactionType = 'all' | 'credit' | 'debit';

export default function WalletHistory() {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TransactionType>('all');
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [selectedTransaction, setSelectedTransaction] = useState<WalletTransaction | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [totalTransactions, setTotalTransactions] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return {
      date: date.toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' }),
      time: date.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })
    };
  };

  useEffect(() => {
    const fetchTransactions = async () => {
      setIsLoading(true);
      try {
        const response = await walletService.getTransactions('default', {
          type: typeFilter === 'all' ? undefined : typeFilter,
          limit: 50
        });
        setTransactions(response.data || []);
        setTotalTransactions(response.total || 0);
        setLoadError(null);
      } catch (error) {
        // Clear the list so stale rows are not shown next to the error
        setTransactions([]);
        setTotalTransactions(0);
        setLoadError(getErrorMessage(error, 'تعذّر تحميل حركات المحفظة'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchTransactions();
  }, [typeFilter, reloadKey]);

  const filteredTransactions = transactions.filter(transaction => {
    // فلتر وارد/صادر يُطبَّق هنا: الخادم لا يدعم الفلترة حسب الاتجاه (type عنده EntryType)، و type مأخوذ من direction
    if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
    if (!searchQuery) return true;
    return transaction.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
           transaction.id.toLowerCase().includes(searchQuery.toLowerCase());
  });

  const handleExport = () => {
    if (filteredTransactions.length === 0) return;

    const headers = ['المعرف', 'الوصف', 'النوع', 'المبلغ', 'الرصيد بعد', 'التاريخ'];
    const rows = filteredTransactions.map(t => [
      t.id,
      t.description,
      t.type === 'credit' ? 'وارد' : 'صادر',
      t.amount.toString(),
      (t.balanceAfter ?? 0).toString(),
      new Date(t.createdAt).toLocaleString('ar-SY-u-nu-latn')
    ]);

    const csvContent = '\uFEFF' + [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wallet-history-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest rounded-none border-x-0 border-t-0 p-6">
        <h1 className="text-3xl font-bold text-on-surface mb-2">سجل المحفظة</h1>
        <p className="text-on-surface-variant">عرض وإدارة جميع حركات المحفظة</p>
      </div>

      <div className="p-6">
        {/* Search and Filters */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Icon name="search" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="text"
                placeholder="ابحث في الحركات..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>

            {/* Filter Toggle */}
            <Button
              variant={showFilters ? 'primary' : 'secondary'}
              leftIcon={<Icon name="filter_list" size={20} />}
              onClick={() => setShowFilters(!showFilters)}
              aria-pressed={showFilters}
            >
              فلاتر
            </Button>

            {/* Export */}
            <Button
              variant="outline"
              leftIcon={<Icon name="download" size={20} />}
              onClick={handleExport}
            >
              تصدير
            </Button>
          </div>

          {/* Filter Panel */}
          {showFilters && (
            <div className="mt-4 pt-4 border-t border-outline-variant">
              <div>
                <label className="block text-sm font-medium text-on-surface mb-2">نوع الحركة</label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as TransactionType)}
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                >
                  <option value="all">الكل</option>
                  <option value="credit">وارد</option>
                  <option value="debit">صادر</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Results Count */}
        <div className="mb-4">
          {!loadError && (
            <p className="text-sm text-on-surface-variant">
              عرض {filteredTransactions.length} من أصل {totalTransactions} حركة
            </p>
          )}
        </div>

        {/* Transactions List */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          {isLoading ? (
            <SkeletonTable rows={6} />
          ) : loadError ? (
            <EmptyState
              icon="error"
              title="تعذّر تحميل الحركات"
              description={loadError}
              actionLabel="إعادة المحاولة"
              onAction={() => setReloadKey((k) => k + 1)}
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-outline-variant">
                    <tr>
                      <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">المعرف</th>
                      <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">الوصف</th>
                      <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">التاريخ</th>
                      <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ</th>
                      <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">الرصيد بعد</th>
                      <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {filteredTransactions.map((transaction) => {
                      const { date, time } = formatDateTime(transaction.createdAt);

                      return (
                        <tr key={transaction.id} className="hover:bg-surface-container-low transition-colors">
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-2">
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                transaction.type === 'credit' ? 'bg-success-container' : 'bg-error-container'
                              }`}>
                                {transaction.type === 'credit' ? (
                                  <Icon name="trending_up" size={16} className="text-success" />
                                ) : (
                                  <Icon name="trending_down" size={16} className="text-error" />
                                )}
                              </div>
                              <span className="text-sm font-medium text-on-surface font-numbers">{transaction.id}</span>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <p className="font-medium text-on-surface">{transaction.description}</p>
                            {transaction.reference && (
                              <p className="text-sm text-on-surface-variant font-numbers">{transaction.reference}</p>
                            )}
                          </td>
                          <td className="px-6 py-4">
                            <p className="text-sm text-on-surface">{date}</p>
                            <p className="text-sm text-on-surface-variant font-numbers">{time}</p>
                          </td>
                          <td className="px-6 py-4">
                            <p className={`font-bold font-numbers ${
                              transaction.type === 'credit' ? 'text-success' : 'text-error'
                            }`}>
                              {LRM}{transaction.type === 'credit' ? '+' : '-'}{formatCurrency(transaction.amount)}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <p className="font-numbers text-on-surface">
                              {formatCurrency(transaction.balanceAfter ?? 0)}
                            </p>
                          </td>
                          <td className="px-6 py-4">
                            <button
                              onClick={() => setSelectedTransaction(transaction)}
                              className="text-sm text-primary hover:text-primary font-medium"
                            >
                              التفاصيل
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredTransactions.length === 0 && (
                <div className="text-center py-12">
                  <Icon name="error" size={48} className="mx-auto text-on-surface-variant mb-4" />
                  <p className="text-on-surface-variant mb-2">لا توجد حركات مطابقة</p>
                  <p className="text-sm text-on-surface-variant">جرب تغيير الفلاتر أو البحث</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Transaction Details Modal */}
      {selectedTransaction && (
        <TransactionDetailsModal
          transaction={selectedTransaction}
          onClose={() => setSelectedTransaction(null)}
        />
      )}
    </div>
  );
}

function TransactionDetailsModal({ transaction, onClose }: { transaction: WalletTransaction; onClose: () => void }) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ar-SY-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="تفاصيل الحركة"
      description={<bdi dir="ltr" className="font-numbers">{transaction.id}</bdi>}
      footer={
        <Button variant="secondary" fullWidth onClick={onClose}>
          إغلاق
        </Button>
      }
    >
        {/* Amount Card */}
        <div className={`rounded-np-md p-6 mb-6 ${
          transaction.type === 'credit'
            ? 'bg-surface-container-low border border-outline-variant'
            : 'bg-surface-container-low border border-error/20'
        }`}>
          <p className="text-sm text-on-surface mb-2">
            {transaction.type === 'credit' ? 'مبلغ وارد' : 'مبلغ صادر'}
          </p>
          <p className={`text-4xl font-bold font-numbers ${
            transaction.type === 'credit' ? 'text-success' : 'text-error'
          }`}>
            {LRM}{transaction.type === 'credit' ? '+' : '-'}{formatCurrency(transaction.amount)}
          </p>
        </div>

        {/* Details */}
        <div className="space-y-4 mb-6">
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-surface-container-low rounded-np-md p-4">
              <p className="text-sm text-on-surface-variant mb-1">التاريخ والوقت</p>
              <p className="font-medium text-on-surface">{formatDateTime(transaction.createdAt)}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4">
              <p className="text-sm text-on-surface-variant mb-1">الرصيد بعد</p>
              <p className="font-medium text-on-surface font-numbers">
                {formatCurrency(transaction.balanceAfter ?? 0)}
              </p>
            </div>
          </div>

          <div className="bg-surface-container-low rounded-np-md p-4">
            <p className="text-sm text-on-surface-variant mb-1">الوصف</p>
            <p className="font-medium text-on-surface">{transaction.description}</p>
          </div>

          {transaction.reference && (
            <div className="bg-surface-container-low rounded-np-md p-4">
              <p className="text-sm text-on-surface-variant mb-1">المرجع</p>
              <p className="font-medium text-on-surface font-numbers">{transaction.reference}</p>
            </div>
          )}
        </div>
    </Dialog>
  );
}
