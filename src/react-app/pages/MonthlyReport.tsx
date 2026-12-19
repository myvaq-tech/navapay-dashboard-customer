import { useState, useEffect } from 'react';

import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from 'recharts';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { reportsService, MonthlyReport as MonthlyReportData, getErrorMessage } from '../services';
import { useToast } from '../contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';
import Chip from '@/react-app/components/ui/Chip';
import { LRM } from '@/react-app/components/ui/bidi';

export default function MonthlyReport() {
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [reportData, setReportData] = useState<MonthlyReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Previous month's report, used for "مقارنة مع الشهر الماضي"
  const [previousData, setPreviousData] = useState<MonthlyReportData | null>(null);
  const { showToast } = useToast();

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  useEffect(() => {
    const fetchReport = async () => {
      setIsLoading(true);
      try {
        const month = selectedMonth.getMonth() + 1;
        const year = selectedMonth.getFullYear();
        const prevMonth = month === 1 ? 12 : month - 1;
        const prevYear = month === 1 ? year - 1 : year;
        const [dataResult, prevResult] = await Promise.allSettled([
          reportsService.getMonthlyReport(month, year),
          reportsService.getMonthlyReport(prevMonth, prevYear),
        ]);

        if (dataResult.status === 'fulfilled') {
          setReportData(dataResult.value);
          setLoadError(null);
        } else {
          // The main report failed: error state (the previous month's numbers must not stay on screen)
          console.error('Failed to fetch monthly report:', dataResult.reason);
          setReportData(null);
          setLoadError(getErrorMessage(dataResult.reason, 'تعذّر تحميل التقرير الشهري'));
        }

        // Secondary request (comparison only): when it fails the comparison section is hidden, the report still shows
        setPreviousData(prevResult.status === 'fulfilled' ? prevResult.value : null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchReport();
  }, [selectedMonth, reloadKey]);

  const goToPreviousMonth = () => {
    const newDate = new Date(selectedMonth);
    newDate.setMonth(newDate.getMonth() - 1);
    setSelectedMonth(newDate);
  };

  const goToNextMonth = () => {
    const newDate = new Date(selectedMonth);
    newDate.setMonth(newDate.getMonth() + 1);
    setSelectedMonth(newDate);
  };

  const isCurrentMonth = selectedMonth.getMonth() === new Date().getMonth() &&
                         selectedMonth.getFullYear() === new Date().getFullYear();

  const monthName = selectedMonth.toLocaleDateString('ar-SY-u-nu-latn', { month: 'long', year: 'numeric' });

  // Prepare data from API response
  const monthlyStats = {
    totalSales: reportData?.totalSales || 0,
    totalTransactions: reportData?.totalTransactions || 0,
    averageTransaction: reportData?.totalTransactions ? (reportData?.totalSales || 0) / reportData.totalTransactions : 0,
    averageDaily: reportData?.averageDaily || 0
  };

  // Daily data for the month
  const dailyData = reportData?.dailyBreakdown?.map(item => ({
    day: new Date(item.date).getDate(),
    sales: item.amount,
    transactions: item.count
  })) || [];

  // Weekly data - derived from daily breakdown
  const weeklyData: Array<{ week: string; sales: number; transactions: number }> = (() => {
    if (!reportData?.dailyBreakdown) return [];
    const weeks: Array<{ week: string; sales: number; transactions: number }> = [];
    for (let i = 0; i < reportData.dailyBreakdown.length; i += 7) {
      const chunk = reportData.dailyBreakdown.slice(i, i + 7);
      weeks.push({
        week: `الأسبوع ${weeks.length + 1}`,
        sales: chunk.reduce((sum, d) => sum + d.amount, 0),
        transactions: chunk.reduce((sum, d) => sum + d.count, 0),
      });
    }
    return weeks;
  })();

  // Category breakdown - not provided by the monthly report API yet, default to empty
  const categoryBreakdown: Array<{ category: string; sales: number; percentage: number }> = [];

  // Comparison with the previous month (second /merchant/reports/monthly call)
  const comparisonData: Array<{ metric: string; current: number; previous: number; isCurrency?: boolean }> = previousData
    ? [
        { metric: 'إجمالي المبيعات', current: monthlyStats.totalSales, previous: previousData.totalSales || 0, isCurrency: true },
        { metric: 'عدد العمليات', current: monthlyStats.totalTransactions, previous: previousData.totalTransactions || 0 },
        {
          metric: 'متوسط العملية',
          current: monthlyStats.averageTransaction,
          previous: previousData.totalTransactions ? (previousData.totalSales || 0) / previousData.totalTransactions : 0,
          isCurrency: true,
        },
      ]
    : [];

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-success rounded-full flex items-center justify-center">
                <Icon name="calendar_today" size={28} className="text-on-success" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-on-surface">التقرير الشهري</h1>
                <p className="text-on-surface-variant">{monthName}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                aria-label="الشهر السابق"
                onClick={goToPreviousMonth}
                className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
              >
                <Icon name="chevron_right" size={24} />
              </button>
              <Chip selected={isCurrentMonth}
                onClick={() => setSelectedMonth(new Date())}>
                هذا الشهر
              </Chip>
              <button
                aria-label="الشهر التالي"
                onClick={goToNextMonth}
                disabled={isCurrentMonth}
                className="p-2 hover:bg-surface-container-low rounded-full transition-colors disabled:opacity-38 disabled:cursor-not-allowed"
              >
                <Icon name="keyboard_arrow_right" size={24} />
              </button>
              <Button
                leftIcon={<Icon name="download" size={20} />}
                variant="outline"
                onClick={async () => {
                  try {
                    const year = selectedMonth.getFullYear();
                    const month = selectedMonth.getMonth();
                    // Local calendar dates; toISOString() would shift to the previous day for timezones ahead of UTC
                    const pad = (n: number) => String(n).padStart(2, '0');
                    const from = `${year}-${pad(month + 1)}-01`;
                    const to = `${year}-${pad(month + 1)}-${pad(new Date(year, month + 1, 0).getDate())}`;
                    const result = await reportsService.exportTransactions({ from, to, format: 'csv' });
                    reportsService.downloadFile(result.data, result.filename, 'csv');
                  } catch (error) {
                    console.error('Failed to export:', error);
                    showToast('error', getErrorMessage(error, 'فشل في تصدير التقرير'));
                  }
                }}
              >
                تصدير
              </Button>
            </div>
          </div>
        </div>

        {isLoading ? (
          <SkeletonDashboard />
        ) : loadError ? (
          <EmptyState
            icon="error"
            title="تعذّر تحميل التقرير الشهري"
            description={loadError}
            actionLabel="إعادة المحاولة"
            onAction={() => setReloadKey((k) => k + 1)}
          />
        ) : (
          <>
        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-ink-surface rounded-np-md p-6 text-on-ink-surface">
            <p className="text-on-ink-surface/80 text-sm mb-2">إجمالي المبيعات</p>
            <p className="text-3xl font-bold font-numbers mb-2">{formatCurrency(monthlyStats.totalSales)}</p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-6 text-on-surface">
            <p className="text-on-surface-variant text-sm mb-2">متوسط المبيعات اليومية</p>
            <p className="text-3xl font-bold font-numbers mb-2">{formatCurrency(monthlyStats.averageDaily)}</p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-6 text-on-surface">
            <p className="text-on-surface-variant text-sm mb-2">عدد العمليات</p>
            <p className="text-3xl font-bold font-numbers mb-2">{monthlyStats.totalTransactions}</p>
            <p className="text-on-surface-variant text-sm">
              متوسط {formatCurrency(monthlyStats.averageTransaction)}
            </p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-6 text-on-surface">
            <p className="text-on-surface-variant text-sm mb-2">أفضل يوم</p>
            <p className="text-2xl font-bold font-numbers mb-1">
              {formatCurrency(reportData?.bestDay?.amount || 0)}
            </p>
            <p className="text-xs text-on-surface-variant">
              {reportData?.bestDay?.date ? new Date(reportData.bestDay.date).toLocaleDateString('ar-SY-u-nu-latn') : '-'}
            </p>
          </div>
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Daily Sales Trend */}
          <div className="lg:col-span-2 rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">المبيعات اليومية</h2>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={dailyData}>
                <defs>
                  <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chart.primary} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={chart.primary} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="day" stroke={chart.axis} style={{ fontSize: '12px' }} />
                <YAxis stroke={chart.axis} style={{ fontSize: '12px' }} />
                <Tooltip cursor={chart.lineCursor}
                  formatter={(value) => formatCurrency(value as number)}
                  contentStyle={chart.tooltip}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke={chart.primary}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#colorSales)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Weekly Comparison */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">مقارنة الأسابيع</h2>
            <div className="space-y-4">
              {weeklyData.map((week) => {
                const percentage = monthlyStats.totalSales > 0 ? (week.sales / monthlyStats.totalSales) * 100 : 0;
                return (
                  <div key={week.week}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-on-surface">{week.week}</span>
                      <span className="text-sm font-bold text-on-surface font-numbers">
                        {formatCurrency(week.sales)}
                      </span>
                    </div>
                    <div className="w-full bg-surface-container-high rounded-full h-2.5">
                      <div
                        className="bg-primary h-2.5 rounded-full transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <p className="text-xs text-on-surface-variant mt-1">{week.transactions} عمليات</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Category Breakdown */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">المبيعات حسب الفئة</h2>
            <div className="space-y-4">
              {categoryBreakdown.map((category, index) => (
                <div key={category.category}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-on-surface">{category.category}</span>
                    <div className="text-end">
                      <p className="text-sm font-bold text-on-surface font-numbers">
                        {formatCurrency(category.sales)}
                      </p>
                      <p className="text-xs text-on-surface-variant">{category.percentage}%</p>
                    </div>
                  </div>
                  <div className="w-full bg-surface-container-high rounded-full h-2.5">
                    <div
                      className={`h-2.5 rounded-full transition-all ${
                        // same order as chart.palette: index 1 and 2 were both green, 0 and 3+ both ink
                        index === 0 ? 'bg-primary' :
                        index === 1 ? 'bg-secondary' :
                        index === 2 ? 'bg-pending' : 'bg-info'
                      }`}
                      style={{ width: `${category.percentage}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Comparison with Last Month */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">مقارنة مع الشهر الماضي</h2>
            <div className="space-y-6">
              {!previousData && (
                <p className="text-sm text-on-surface-variant text-center py-6">تعذّر تحميل بيانات الشهر الماضي، لذلك لا تتوفر المقارنة</p>
              )}
              {comparisonData.map((item) => {
                const change = item.current - item.previous;
                // Guard against division by zero when the previous month had no data
                const changePercentage = (item.previous !== 0 ? (change / item.previous) * 100 : item.current > 0 ? 100 : 0).toFixed(1);
                const isPositive = change > 0;

                return (
                  <div key={item.metric} className="p-4 bg-surface-container-low rounded-np-md">
                    <p className="text-sm text-on-surface-variant mb-2">{item.metric}</p>
                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-2xl font-bold text-on-surface font-numbers mb-1">
                          {item.isCurrency || (typeof item.current === 'number' && item.current > 1000)
                            ? formatCurrency(item.current)
                            : item.current}
                        </p>
                        <p className="text-sm text-on-surface-variant font-numbers">
                          الشهر الماضي: {item.isCurrency || (typeof item.previous === 'number' && item.previous > 1000)
                            ? formatCurrency(item.previous)
                            : item.previous}
                        </p>
                      </div>
                      <div className={`flex items-center gap-1 px-3 py-1.5 rounded-np-md ${
                        isPositive ? 'bg-success-container text-success' : 'bg-error-container text-error'
                      }`}>
                        {isPositive ? <Icon name="trending_up" size={16} /> : <Icon name="trending_down" size={16} />}
                        <span className="font-bold text-sm">{LRM}{isPositive ? '+' : ''}{changePercentage}%</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
          </>
        )}
      </div>
    </>
  );
}
