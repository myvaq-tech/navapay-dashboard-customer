import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';

import StatCard from '@/react-app/components/StatCard';
import Button from '@/react-app/components/Button';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { useAuth } from '@/react-app/contexts/AuthContext';
import { useToast } from '@/react-app/contexts/ToastContext';
import { useVisiblePolling } from '@/react-app/hooks/useVisiblePolling';
import {
  dashboardService,
  walletService,
  invoicesService,
  getErrorMessage,
  TodayStats,
  SalesDataPoint
} from '@/react-app/services';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from 'recharts';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';
import { LRM, isolate } from '@/react-app/components/ui/bidi';

// Fallback mock data for development
const mockTodayStats: TodayStats = {
  sales: 250000,
  salesChange: 12.5,
  transactionsCount: 42,
  transactionsChange: 5.2,
  averageTransaction: 5952,
  newCustomers: 8,
};

const mockSalesData: SalesDataPoint[] = [
  { date: 'السبت', amount: 45000 },
  { date: 'الأحد', amount: 52000 },
  { date: 'الاثنين', amount: 48000 },
  { date: 'الثلاثاء', amount: 61000 },
  { date: 'الأربعاء', amount: 55000 },
  { date: 'الخميس', amount: 72000 },
  { date: 'الجمعة', amount: 68000 },
];

interface RecentTransaction {
  id: string;
  type: string;
  amount: number;
  customerName: string;
  customerPhone?: string;
  method: string;
  status?: string;
  createdAt: string;
}

// Transaction status labels for non-completed rows
const transactionStatusLabels: Record<string, string> = {
  pending: 'معلقة',
  processing: 'قيد المعالجة',
  failed: 'فاشلة',
  cancelled: 'ملغاة',
  refunded: 'مستردة',
  partially_refunded: 'مستردة جزئياً',
};

interface PendingInvoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  amount: number;
  status: string;
  dueDate: string;
}

type DashboardSection = 'wallet' | 'stats' | 'sales' | 'recent' | 'invoices';

const SECTION_LABELS: Record<DashboardSection, string> = {
  wallet: 'رصيد المحفظة',
  stats: 'إحصائيات اليوم',
  sales: 'مخطط المبيعات',
  recent: 'آخر العمليات',
  invoices: 'الفواتير المعلقة',
};

const quickActions = [
  { label: 'POS جديد', icon: 'credit_card' as const, path: '/pos', color: 'bg-surface-container-low text-primary' },
  { label: 'فاتورة', icon: 'description' as const, path: '/invoices/create', color: 'bg-success-container text-success' },
  { label: 'تحويل', icon: 'send' as const, path: '/payroll', color: 'bg-surface-container text-on-surface-variant' },
  { label: 'عميل', icon: 'person_add' as const, path: '/customers', color: 'bg-surface-container text-on-surface-variant' },
];

export default function Dashboard() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [walletBalance, setWalletBalance] = useState(0);
  // Same shape as the mock data but zeroed, so no fake numbers show before or without a backend response
  const [todayStats, setTodayStats] = useState<TodayStats>({ ...mockTodayStats, sales: 0, salesChange: 0, transactionsCount: 0, transactionsChange: 0, averageTransaction: 0, newCustomers: 0 });
  const [salesData, setSalesData] = useState<SalesDataPoint[]>(mockSalesData.map((d) => ({ ...d, amount: 0 })));
  const [recentTransactions, setRecentTransactions] = useState<RecentTransaction[]>([]);
  const [pendingInvoices, setPendingInvoices] = useState<PendingInvoice[]>([]);
  const [pendingInvoicesCount, setPendingInvoicesCount] = useState(0);
  // Sections whose request failed (message per section): they show an error / "—" instead of fake zeros
  const [sectionErrors, setSectionErrors] = useState<Partial<Record<DashboardSection, string>>>({});
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const fetchDashboardData = async () => {
      setIsLoading(true);
      try {
        const [walletData, stats, sales, invoicesData, recent] = await Promise.allSettled([
          walletService.getWallet(),
          dashboardService.getTodayStats(),
          dashboardService.getSalesData('7d'),
          // Pending count from GET /merchant/invoices/stats (data.pending = sent + viewed); rows from the 3 newest sent and viewed invoices (expired is not pending)
          Promise.all([
            dashboardService.getInvoiceStats(),
            invoicesService.list({ status: 'sent', limit: 3 }),
            invoicesService.list({ status: 'viewed', limit: 3 }),
          ]),
          dashboardService.getRecentTransactions(5),
        ]);

        const errors: Partial<Record<DashboardSection, string>> = {};

        if (walletData.status === 'fulfilled') {
          setWalletBalance(walletData.value.balance);
        } else {
          errors.wallet = getErrorMessage(walletData.reason, `تعذّر تحميل ${SECTION_LABELS.wallet}`);
        }

        if (stats.status === 'fulfilled') {
          setTodayStats(stats.value);
        } else {
          errors.stats = getErrorMessage(stats.reason, `تعذّر تحميل ${SECTION_LABELS.stats}`);
        }

        if (sales.status === 'fulfilled') {
          setSalesData(sales.value);
        } else {
          errors.sales = getErrorMessage(sales.reason, `تعذّر تحميل ${SECTION_LABELS.sales}`);
        }

        if (recent.status === 'fulfilled') {
          setRecentTransactions(recent.value as RecentTransaction[]);
        } else {
          errors.recent = getErrorMessage(recent.reason, `تعذّر تحميل ${SECTION_LABELS.recent}`);
        }

        if (invoicesData.status === 'rejected') {
          // invoicesService.list throws on any failed request: clear stale data and report the section error
          errors.invoices = getErrorMessage(invoicesData.reason, `تعذّر تحميل ${SECTION_LABELS.invoices}`);
          setPendingInvoices([]);
          setPendingInvoicesCount(0);
        }

        if (invoicesData.status === 'fulfilled') {
          // Backend has no 'pending' status; open invoices are sent/viewed (pending/overdue after normalization)
          const openStatuses: string[] = ['sent', 'viewed', 'pending', 'overdue'];
          const [invoiceStats, ...rowResponses] = invoicesData.value;
          const mapped = rowResponses
            .flatMap((r) => r.data || [])
            .filter((inv) => openStatuses.includes(inv.status))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .map((inv) => ({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber,
            customerName: inv.customerName,
            customerPhone: inv.customerPhone,
            amount: inv.total ?? Number((inv as unknown as { totalAmount?: string }).totalAmount || 0),
            status: inv.status,
            dueDate: inv.dueDate,
          }));
          setPendingInvoices(mapped);
          setPendingInvoicesCount(invoiceStats.pending);
        }

        setSectionErrors(errors);
      } finally {
        setIsLoading(false);
      }
    };

    fetchDashboardData();
  }, [reloadKey]);

  // Background refresh (balance, today's stats, recent 5 transactions): no spinner, never wipes data, silent on failure.
  // A section that refreshes successfully also clears its earlier error (self-healing).
  const pollDashboard = async (isCurrent: () => boolean) => {
    const [walletData, stats, recent] = await Promise.allSettled([
      walletService.getWallet(),
      dashboardService.getTodayStats(),
      dashboardService.getRecentTransactions(5),
    ]);
    if (!isCurrent()) return;

    const healed: DashboardSection[] = [];
    if (walletData.status === 'fulfilled') {
      setWalletBalance(walletData.value.balance);
      healed.push('wallet');
    }
    if (stats.status === 'fulfilled') {
      setTodayStats(stats.value);
      healed.push('stats');
    }
    if (recent.status === 'fulfilled') {
      setRecentTransactions(recent.value as RecentTransaction[]);
      healed.push('recent');
    }
    if (healed.some((s) => s in sectionErrorsRef.current)) {
      setSectionErrors((prev) => {
        const next = { ...prev };
        healed.forEach((s) => delete next[s]);
        return next;
      });
    }
    if ([walletData, stats, recent].some((r) => r.status === 'rejected')) {
      throw new Error('dashboard refresh failed');
    }
  };
  const sectionErrorsRef = useRef(sectionErrors);
  sectionErrorsRef.current = sectionErrors;

  const { showFailureNotice, lastUpdatedAt } = useVisiblePolling({
    tick: pollDashboard,
    enabled: !isLoading,
    resetKey: reloadKey,
  });

  const failedSections = Object.keys(sectionErrors) as DashboardSection[];

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'صباح الخير';
    if (hour < 18) return 'مساء الخير';
    return 'مساء الخير';
  };

  const getCurrentDate = () => {
    return new Date().toLocaleDateString('ar-SY-u-nu-latn', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const handleSendReminder = async (invoice: PendingInvoice) => {
    try {
      await invoicesService.sendPaymentReminder({ ...invoice, total: invoice.amount });
      showToast('success', `تم جدولة تذكير إلى ${isolate(invoice.customerName || invoice.customerPhone)}`);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إرسال التذكير'), 6000);
    }
  };

  if (isLoading) {
    return (
      <>
        <SkeletonDashboard />
      </>
    );
  }

  return (
    <>
      {/* Welcome Section */}
      <div className="mb-6 md:mb-8 bg-ink-surface rounded-np-md p-6 text-on-ink-surface animate-fadeIn">
        <h1 className="text-2xl md:text-3xl font-bold mb-1">
          {getGreeting()}، {user?.name || 'التاجر'}
        </h1>
        <p className="text-on-ink-surface/70 text-sm">{getCurrentDate()}</p>
      </div>

      {/* Auto-refresh keeps failing: subtle note only (no toast); the data on screen is the last good data */}
      {showFailureNotice && (
        <p className="mb-4 text-xs text-on-surface-variant">
          تعذّر التحديث التلقائي
          {lastUpdatedAt && (
            <>
              {' • آخر تحديث '}
              <bdi className="font-numbers">{lastUpdatedAt.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })}</bdi>
            </>
          )}
        </p>
      )}

      {/* Failed sections: persistent banner (a toast would vanish) with retry; sections that loaded stay visible */}
      {failedSections.length > 0 && (
        <div role="alert" className="mb-6 md:mb-8 rounded-np-md bg-error-container text-error p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3 animate-fadeIn">
          <div className="flex items-start gap-3">
            <Icon name="error" size={24} className="shrink-0" />
            <div className="text-sm">
              <p className="font-bold mb-1">تعذّر تحميل: {failedSections.map((s) => SECTION_LABELS[s]).join('، ')}</p>
              {failedSections.map((s) => (
                <p key={s}>{sectionErrors[s]}</p>
              ))}
            </div>
          </div>
          <Button size="sm" variant="outline" leftIcon={<Icon name="refresh" size={18} />} onClick={() => setReloadKey((k) => k + 1)}>
            إعادة المحاولة
          </Button>
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6 md:mb-8">
        <StatCard
          title="رصيد المحفظة"
          value={sectionErrors.wallet ? '—' : formatCurrency(walletBalance)}
          icon={<Icon name="wallet" size={24} />}
          variant="ink"
          onClick={() => navigate('/wallet')}
        />
        <StatCard
          title="مبيعات اليوم"
          value={sectionErrors.stats ? '—' : formatCurrency(todayStats.sales)}
          icon={<Icon name="trending_up" size={24} />}
          change={sectionErrors.stats ? undefined : todayStats.salesChange}
          trend={todayStats.salesChange >= 0 ? 'up' : 'down'}
          onClick={() => navigate('/reports/sales')}
        />
        <StatCard
          title="عمليات اليوم"
          value={sectionErrors.stats ? '—' : todayStats.transactionsCount.toString()}
          icon={<Icon name="receipt" size={24} />}
          change={sectionErrors.stats ? undefined : todayStats.transactionsChange}
          trend={todayStats.transactionsChange >= 0 ? 'up' : 'down'}
          onClick={() => navigate('/transactions')}
        />
        <StatCard
          title="فواتير معلقة"
          value={sectionErrors.invoices ? '—' : pendingInvoicesCount.toString()}
          icon={<Icon name="report" size={24} />}
          onClick={() => navigate('/invoices?status=pending')}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6 mb-6 md:mb-8">
        {/* Sales Chart */}
        <div className="lg:col-span-2 rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6 animate-slideUp">
          <h2 className="text-lg font-bold text-on-surface mb-4">المبيعات - آخر 7 أيام</h2>
          {sectionErrors.sales ? (
            <div className="h-[280px] flex items-center justify-center text-center text-sm text-error">{sectionErrors.sales}</div>
          ) : (
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={salesData}>
              <defs>
                <linearGradient id="colorAmount" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={chart.primary} stopOpacity={0.15}/>
                  <stop offset="95%" stopColor={chart.primary} stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
              <XAxis
                dataKey="date"
                stroke={chart.axis}
                style={{ fontSize: '12px' }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke={chart.axis}
                style={{ fontSize: '12px' }}
                tickFormatter={(value) => `${(value / 1000)}k`}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip cursor={chart.lineCursor}
                formatter={(value) => formatCurrency(value as number)}
                contentStyle={chart.tooltip}
              />
              <Area
                type="monotone"
                dataKey="amount"
                stroke={chart.primary}
                strokeWidth={2.5}
                fill="url(#colorAmount)"
                dot={{ fill: chart.primary, r: 4, strokeWidth: 2, stroke: chart.surface }}
                activeDot={{ r: 6, stroke: chart.primary, strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
          )}
        </div>

        {/* Quick Actions */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6 animate-slideUp">
          <h2 className="text-lg font-bold text-on-surface mb-4">إجراءات سريعة</h2>
          <div className="grid grid-cols-2 gap-3">
            {quickActions.map((action) => {
              return (
                <button
                  key={action.path}
                  onClick={() => navigate(action.path)}
                  className="flex flex-col items-center gap-2 p-4 rounded-np-md transition-all duration-200 hover:-translate-y-0.5 bg-surface-container-lowest border border-outline-variant"
                >
                  <div className={`w-12 h-12 ${action.color} rounded-full flex items-center justify-center`}>
                    <Icon name={action.icon} size={22} />
                  </div>
                  <span className="text-sm font-medium text-on-surface">{action.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
        {/* Recent Transactions */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6 animate-slideUp">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-on-surface">آخر العمليات</h2>
            <button
              onClick={() => navigate('/transactions')}
              className="text-sm text-primary hover:text-primary font-medium"
            >
              عرض الكل
            </button>
          </div>
          <div className="space-y-2">
            {sectionErrors.recent ? (
              <p className="text-error text-center py-8 text-sm">{sectionErrors.recent}</p>
            ) : recentTransactions.length === 0 ? (
              <p className="text-on-surface-variant text-center py-8 text-sm">لا توجد عمليات حديثة</p>
            ) : (
              recentTransactions.map((transaction) => {
                // Only completed payments are income; other statuses are shown neutral with their label
                const isCompleted = !transaction.status || transaction.status === 'completed';
                const isIncome = transaction.type === 'payment' && isCompleted;
                const statusLabel = !isCompleted ? transactionStatusLabels[transaction.status as string] || transaction.status : '';
                return (
                <div
                  key={transaction.id}
                  onClick={() => navigate('/transactions')}
                  className="flex items-center justify-between p-3 hover:bg-surface-container-low rounded-np-md cursor-pointer transition-all duration-200"
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-lg ${
                      isIncome ? 'bg-success-container text-success' : transaction.type === 'payment' ? 'bg-surface-container-low text-on-surface-variant' : 'bg-error-container text-error'
                    }`}>
                      <Icon name={transaction.type === 'payment' ? 'arrow_downward' : 'arrow_upward'} size={20} />
                    </div>
                    <div>
                      <p className="font-medium text-on-surface text-sm"><bdi>{transaction.customerName || transaction.customerPhone || 'عميل'}</bdi></p>
                      <p className="text-xs text-on-surface-variant">
                        {transaction.method === 'nfc' ? 'NFC' :
                         transaction.method === 'qr' ? 'QR' :
                         transaction.method === 'link' ? 'رابط دفع' : 'رقم الجوال'}
                        {statusLabel && <span className="ms-1 text-pending">• {statusLabel}</span>}
                      </p>
                    </div>
                  </div>
                  <div className="text-end">
                    <p className={`font-bold font-numbers text-sm ${
                      isIncome ? 'text-success' : transaction.type === 'payment' ? 'text-on-surface-variant' : 'text-error'
                    }`}>
                      {LRM}{isIncome ? '+' : transaction.type === 'payment' ? '' : '-'}{formatCurrency(transaction.amount)}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {new Date(transaction.createdAt).toLocaleTimeString('ar-SY-u-nu-latn', {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>

        {/* Pending Invoices */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6 animate-slideUp">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-on-surface">فواتير تحتاج انتباه</h2>
            <button
              onClick={() => navigate('/invoices')}
              className="text-sm text-primary hover:text-primary font-medium"
            >
              عرض الكل
            </button>
          </div>
          <div className="space-y-3">
            {sectionErrors.invoices ? (
              <p className="text-error text-center py-8 text-sm">{sectionErrors.invoices}</p>
            ) : pendingInvoices.length === 0 ? (
              <p className="text-on-surface-variant text-center py-8 text-sm">لا توجد فواتير معلقة</p>
            ) : (
              pendingInvoices.slice(0, 3).map((invoice) => {
                const dueDate = new Date(invoice.dueDate);
                const today = new Date();
                const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

                let statusText = '';
                let statusColor = '';

                if (!invoice.dueDate) {
                  statusText = invoice.status === 'overdue' ? 'متأخرة' : 'بدون تاريخ استحقاق';
                  statusColor = invoice.status === 'overdue' ? 'text-error bg-error-container' : 'text-on-surface-variant bg-surface-container-low';
                } else if (invoice.status === 'overdue' || daysUntilDue < 0) {
                  statusText = `متأخرة ${Math.abs(daysUntilDue)} يوم`;
                  statusColor = 'text-error bg-error-container';
                } else if (daysUntilDue === 0) {
                  statusText = 'تستحق اليوم';
                  statusColor = 'text-pending bg-pending-container';
                } else if (daysUntilDue === 1) {
                  statusText = 'تستحق غداً';
                  statusColor = 'text-pending bg-pending-container';
                } else {
                  statusText = `تستحق خلال ${daysUntilDue} يوم`;
                  statusColor = 'text-on-surface-variant bg-surface-container-low';
                }

                return (
                  <div
                    key={invoice.id}
                    className="border border-outline-variant rounded-np-md p-4 hover:border-outline-variant transition-all duration-200"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <p className="font-medium text-on-surface text-sm"><bdi>{invoice.customerName || invoice.customerPhone}</bdi></p>
                      <span className={`text-xs font-medium px-2 py-1 rounded-np-sm ${statusColor}`}>
                        {statusText}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-on-surface-variant"><bdi>{invoice.invoiceNumber || invoice.id}</bdi></p>
                      <p className="font-bold text-on-surface font-numbers text-sm">{formatCurrency(invoice.amount)}</p>
                    </div>
                    <div className="flex gap-2 mt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        fullWidth
                        onClick={() => handleSendReminder(invoice)}
                      >
                        تذكير
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        fullWidth
                        onClick={() => navigate(`/invoices/${invoice.id}`)}
                      >
                        عرض
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </>
  );
}
