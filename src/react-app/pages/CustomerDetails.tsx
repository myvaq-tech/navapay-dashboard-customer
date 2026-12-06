import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router';

import { Phone, Mail, Calendar, DollarSign, ShoppingBag, TrendingUp, Eye, Download, Filter } from 'lucide-react';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { customersService, Customer, CustomerTransaction } from '../services';

export default function CustomerDetails() {
  const { id } = useParams<{ id: string }>();

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customerTransactions, setCustomerTransactions] = useState<CustomerTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingTransactions, setIsLoadingTransactions] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'payment' | 'refund'>('all');
  const [periodFilter, setPeriodFilter] = useState('all');
  const [selectedTransaction, setSelectedTransaction] = useState<CustomerTransaction | null>(null);

  // Load customer data
  useEffect(() => {
    const loadCustomer = async () => {
      if (!id) return;

      setIsLoading(true);
      try {
        const data = await customersService.getById(id);
        setCustomer(data);
      } catch (error) {
        console.error('Failed to load customer:', error);
        setCustomer(null);
      } finally {
        setIsLoading(false);
      }
    };

    loadCustomer();
  }, [id]);

  // Load customer transactions
  useEffect(() => {
    const loadTransactions = async () => {
      if (!id) return;

      setIsLoadingTransactions(true);
      try {
        const response = await customersService.getTransactions(id);
        setCustomerTransactions(response.data ?? []);
      } catch (error) {
        console.error('Failed to load transactions:', error);
      } finally {
        setIsLoadingTransactions(false);
      }
    };

    loadTransactions();
  }, [id]);

  if (isLoading) {
    return (
      <>
        <div className="space-y-6 animate-fadeIn">
          <SkeletonTable rows={6} />
        </div>
      </>
    );
  }

  if (!customer) {
    return (
      <>
        <div className="text-center py-16">
          <h2 className="text-2xl font-bold text-gray-900 mb-2">العميل غير موجود</h2>
          <p className="text-gray-500 mb-6">لم يتم العثور على هذا العميل</p>
          <Link to="/customers">
            <Button>العودة للعملاء</Button>
          </Link>
        </div>
      </>
    );
  }

  // Apply filters
  const filteredTransactions = customerTransactions.filter(transaction => {
    if (typeFilter !== 'all' && transaction.type !== typeFilter) return false;
    return true;
  });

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
      completed: { text: 'مكتملة', class: 'bg-accent-50 text-accent-700' },
      pending: { text: 'معلقة', class: 'bg-warning/10 text-warning' },
      failed: { text: 'فاشلة', class: 'bg-error/10 text-error' },
      processing: { text: 'قيد المعالجة', class: 'bg-warning/10 text-warning' },
      refunded: { text: 'مستردة', class: 'bg-error/10 text-error' },
      partially_refunded: { text: 'مستردة جزئياً', class: 'bg-error/10 text-error' },
      cancelled: { text: 'ملغاة', class: 'bg-gray-100 text-gray-500' }
    };
    return badges[status] || badges['pending'];
  };

  const getTypeIcon = (type: CustomerTransaction['type']) => {
    if (type === 'payment') return '💰';
    if (type === 'refund') return '↩️';
    return '💸';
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
      <BackButton to="/customers" label="العملاء" />
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="mb-6">

          <div className="glass-card p-6">
            <div className="flex items-start justify-between mb-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-gradient-to-br from-primary to-primary-600 rounded-xl flex items-center justify-center shadow-lg flex-shrink-0">
                  <span className="text-white font-bold text-3xl">
                    {customer.name.charAt(0)}
                  </span>
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-gray-900 mb-1">{customer.name}</h1>
                  <div className="flex flex-wrap items-center gap-4 text-gray-500">
                    <div className="flex items-center gap-2">
                      <Phone size={16} />
                      <span className="font-numbers">{customer.phone}</span>
                    </div>
                    {customer.email && (
                      <div className="flex items-center gap-2">
                        <Mail size={16} />
                        <span>{customer.email}</span>
                      </div>
                    )}
                    {customer.lastTransactionAt && (
                      <div className="flex items-center gap-2">
                        <Calendar size={16} />
                        <span>آخر تعامل: {formatDate(customer.lastTransactionAt)}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              <Button variant="outline" leftIcon={<Download size={20} />} onClick={() => {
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
              <div className="bg-gradient-to-br from-accent-50/50 to-accent-50 rounded-xl p-4 border border-accent/20">
                <div className="flex items-center gap-2 mb-2">
                  <DollarSign size={20} className="text-accent-700" />
                  <p className="text-sm text-gray-700">إجمالي الإنفاق</p>
                </div>
                <p className="text-3xl font-bold text-accent-700 font-numbers">{formatCurrency(customer.totalSpent)}</p>
              </div>

              <div className="bg-gradient-to-br from-primary/5 to-primary/10 rounded-xl p-4 border border-primary/20">
                <div className="flex items-center gap-2 mb-2">
                  <ShoppingBag size={20} className="text-primary" />
                  <p className="text-sm text-gray-700">عدد العمليات</p>
                </div>
                <p className="text-3xl font-bold text-primary font-numbers">{customer.transactionsCount}</p>
              </div>

              <div className="bg-gradient-to-br from-accent/5 to-accent/10 rounded-xl p-4 border border-accent/20">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp size={20} className="text-accent" />
                  <p className="text-sm text-gray-700">متوسط العملية</p>
                </div>
                <p className="text-2xl font-bold text-accent font-numbers">
                  {formatCurrency(customer.transactionsCount > 0 ? customer.totalSpent / customer.transactionsCount : 0)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="glass-card p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <Filter size={20} className="text-gray-500" />
            <h2 className="text-lg font-bold text-gray-900">تصفية العمليات</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">نوع العملية</label>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | 'payment' | 'refund')}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-gray-50/50 focus:ring-2 focus:ring-primary/10 focus:border-primary transition-colors"
              >
                <option value="all">كل الأنواع</option>
                <option value="payment">دفع</option>
                <option value="refund">استرجاع</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">الفترة الزمنية</label>
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="w-full px-4 py-2.5 border border-gray-200 rounded-xl bg-gray-50/50 focus:ring-2 focus:ring-primary/10 focus:border-primary transition-colors"
              >
                <option value="all">كل الفترات</option>
                <option value="today">اليوم</option>
                <option value="week">آخر 7 أيام</option>
                <option value="month">هذا الشهر</option>
                <option value="year">هذا العام</option>
              </select>
            </div>

            <div className="md:col-span-1">
              <label className="block text-sm font-medium text-gray-700 mb-2">إحصائيات الفترة</label>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-accent-50 rounded-xl p-2 text-center border border-accent/20">
                  <p className="text-xs text-gray-500 mb-1">الدفعات</p>
                  <p className="text-sm font-bold text-accent-700 font-numbers">{formatCurrency(totalPayments)}</p>
                </div>
                <div className="bg-error/5 rounded-xl p-2 text-center border border-error/20">
                  <p className="text-xs text-gray-500 mb-1">الاسترجاعات</p>
                  <p className="text-sm font-bold text-error font-numbers">{formatCurrency(totalRefunds)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Transactions History */}
        <div className="glass-card overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100">
            <h2 className="text-xl font-bold text-gray-900">سجل العمليات</h2>
            <p className="text-sm text-gray-500">
              عرض <span className="font-bold font-numbers">{filteredTransactions.length}</span> عملية
            </p>
          </div>

          {isLoadingTransactions ? (
            <SkeletonTable rows={5} />
          ) : filteredTransactions.length === 0 ? (
            <div className="text-center py-16">
              <ShoppingBag size={64} className="mx-auto text-gray-300 mb-4" />
              <h3 className="text-xl font-bold text-gray-900 mb-2">لا توجد عمليات</h3>
              <p className="text-gray-500">لم يقم هذا العميل بأي عمليات بعد</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-gray-100">
                  <tr>
                    <th className="px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">رقم العملية</th>
                    <th className="px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">النوع</th>
                    <th className="px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">المبلغ</th>
                    <th className="px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">الطريقة</th>
                    <th className="px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">الحالة</th>
                    <th className="px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">التاريخ</th>
                    <th className="px-6 py-4 text-right text-xs font-medium text-gray-400 uppercase tracking-wider">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filteredTransactions.map((transaction) => {
                    const { date, time } = formatDateTime(transaction.createdAt);
                    const badge = getStatusBadge(transaction.status);

                    return (
                      <tr key={transaction.id} className="hover:bg-primary-50/20 transition-colors">
                        <td className="px-6 py-4">
                          <span className="font-mono text-sm text-gray-900">{transaction.referenceNumber || transaction.id}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span className="text-xl">{getTypeIcon(transaction.type)}</span>
                            <span className="text-sm text-gray-900">
                              {transaction.type === 'payment' ? 'دفع' :
                               transaction.type === 'refund' ? 'استرجاع' : 'تحويل'}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`font-bold font-numbers ${
                            transaction.type === 'payment' ? 'text-accent-700' : 'text-error'
                          }`}>
                            {transaction.type === 'payment' ? '+' : '-'}{formatCurrency(transaction.amount)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary-50 text-primary">
                            {getMethodText(transaction.method)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badge.class}`}>
                            {badge.text}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm">
                            <p className="text-gray-900">{date}</p>
                            <p className="text-gray-500 font-numbers">{time}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <Button
                            size="sm"
                            variant="outline"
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
      completed: { text: 'مكتملة', class: 'bg-accent-50 text-accent-700' },
      pending: { text: 'معلقة', class: 'bg-warning/10 text-warning' },
      failed: { text: 'فاشلة', class: 'bg-error/10 text-error' },
      processing: { text: 'قيد المعالجة', class: 'bg-warning/10 text-warning' },
      refunded: { text: 'مستردة', class: 'bg-error/10 text-error' },
      partially_refunded: { text: 'مستردة جزئياً', class: 'bg-error/10 text-error' },
      cancelled: { text: 'ملغاة', class: 'bg-gray-100 text-gray-500' }
    };
    return badges[status] || badges['pending'];
  };

  const badge = getStatusBadge(transaction.status);

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
      <div className="glass-card bg-white/95 backdrop-blur-xl max-w-2xl w-full p-8 shadow-2xl animate-slideUp">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h3 className="text-2xl font-bold text-gray-900 mb-2">تفاصيل العملية</h3>
            <p className="font-mono text-gray-500">{transaction.referenceNumber || transaction.id}</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-primary-50/20 rounded-xl transition-colors"
          >
            <span className="text-2xl">×</span>
          </button>
        </div>

        <div className="space-y-6">
          {/* Status and Type */}
          <div className="flex items-center gap-4">
            <span className={`px-4 py-2 rounded-xl text-sm font-medium ${badge.class}`}>
              {badge.text}
            </span>
            <span className="px-4 py-2 rounded-xl text-sm font-medium bg-gray-100 text-gray-700">
              {transaction.type === 'payment' ? 'دفع' :
               transaction.type === 'refund' ? 'استرجاع' : 'تحويل'}
            </span>
          </div>

          {/* Amount */}
          <div className="bg-gradient-to-br from-gray-50/50 to-gray-100 rounded-xl p-6 text-center border border-gray-100">
            <p className="text-sm text-gray-500 mb-2">المبلغ</p>
            <p className={`text-4xl font-bold font-numbers ${
              transaction.type === 'payment' ? 'text-accent-700' : 'text-error'
            }`}>
              {transaction.type === 'payment' ? '+' : '-'}{formatCurrency(transaction.amount)}
            </p>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-surface rounded-xl border border-gray-100">
              <p className="text-sm text-gray-500 mb-1">اسم العميل</p>
              <p className="font-medium text-gray-900">{customer.name}</p>
            </div>
            <div className="p-4 bg-surface rounded-xl border border-gray-100">
              <p className="text-sm text-gray-500 mb-1">رقم الجوال</p>
              <p className="font-medium text-gray-900 font-numbers">{customer.phone}</p>
            </div>
            <div className="p-4 bg-surface rounded-xl border border-gray-100">
              <p className="text-sm text-gray-500 mb-1">طريقة الدفع</p>
              <p className="font-medium text-gray-900">
                {transaction.method === 'nfc' ? 'NFC - تقريب الجوال' :
                 transaction.method === 'qr' ? 'QR - مسح الرمز' :
                 transaction.method === 'link' ? 'رابط دفع' :
                 'رقم الجوال'}
              </p>
            </div>
            <div className="p-4 bg-surface rounded-xl border border-gray-100">
              <p className="text-sm text-gray-500 mb-1">التاريخ والوقت</p>
              <p className="font-medium text-gray-900 text-sm">{formatDateTime(transaction.createdAt)}</p>
            </div>
            {transaction.employeeName && (
              <div className="p-4 bg-surface rounded-xl border border-gray-100">
                <p className="text-sm text-gray-500 mb-1">الموظف المنفذ</p>
                <p className="font-medium text-gray-900">{transaction.employeeName}</p>
              </div>
            )}
            {transaction.branchName && (
              <div className="p-4 bg-surface rounded-xl border border-gray-100">
                <p className="text-sm text-gray-500 mb-1">الفرع</p>
                <p className="font-medium text-gray-900">{transaction.branchName}</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-gray-100">
            <Button variant="outline" fullWidth leftIcon={<Download size={20} />} onClick={() => window.print()}>
              طباعة إيصال
            </Button>
            <Button variant="outline" fullWidth onClick={onClose}>
              إغلاق
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
