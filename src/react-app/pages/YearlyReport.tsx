import { useState, useEffect } from 'react';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from 'recharts';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { reportsService, YearlyReport as YearlyReportData, getErrorMessage } from '../services';
import { useToast } from '../contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';
import Chip from '@/react-app/components/ui/Chip';
import { LRM } from '@/react-app/components/ui/bidi';

export default function YearlyReport() {
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [reportData, setReportData] = useState<YearlyReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Previous year's report: growth rate, Q1-vs-last-Q4 growth and the year comparison chart
  const [previousData, setPreviousData] = useState<YearlyReportData | null>(null);
  const { showToast } = useToast();

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  // Same 'ar-SY-u-nu-latn' month names the service uses for bestMonth, so labels match everywhere
  const months = Array.from({ length: 12 }, (_, i) =>
    new Date(2000, i, 1).toLocaleDateString('ar-SY-u-nu-latn', { month: 'long' })
  );

  // Percentage change, rounded to one decimal; 0 → positive counts as +100%
  const percentChange = (current: number, previous: number) => {
    if (previous > 0) return Math.round(((current - previous) / previous) * 1000) / 10;
    return current > 0 ? 100 : 0;
  };

  useEffect(() => {
    const fetchReport = async () => {
      setIsLoading(true);
      try {
        const [dataResult, prevResult] = await Promise.allSettled([
          reportsService.getYearlyReport(selectedYear),
          reportsService.getYearlyReport(selectedYear - 1),
        ]);

        if (dataResult.status === 'fulfilled') {
          setReportData(dataResult.value);
          setLoadError(null);
        } else {
          // The main report failed: error state (the previous year's numbers must not stay on screen)
          console.error('Failed to fetch yearly report:', dataResult.reason);
          setReportData(null);
          setLoadError(getErrorMessage(dataResult.reason, 'تعذّر تحميل التقرير السنوي'));
        }

        // Secondary request (growth and comparison only): when it fails those show "—" / are omitted, the report still shows
        setPreviousData(prevResult.status === 'fulfilled' ? prevResult.value : null);
      } finally {
        setIsLoading(false);
      }
    };

    fetchReport();
  }, [selectedYear, reloadKey]);

  const goToPreviousYear = () => {
    setSelectedYear(prev => prev - 1);
  };

  const goToNextYear = () => {
    setSelectedYear(prev => prev + 1);
  };

  const isCurrentYear = selectedYear === new Date().getFullYear();

  // Prepare data from API response
  const yearlyStats = {
    totalSales: reportData?.totalSales || 0,
    totalTransactions: reportData?.totalTransactions || 0,
    averageTransaction: reportData?.totalTransactions ? (reportData?.totalSales || 0) / reportData.totalTransactions : 0,
    averageMonthly: reportData?.averageMonthly || 0,
    // Growth vs the previous year (the backend yearly report has no growth field)
    // null when last year's report failed to load: shown as "—" instead of a fake 0%
    growthRate: previousData ? percentChange(reportData?.totalSales || 0, previousData.totalSales || 0) : null as number | null,
    bestMonth: reportData?.bestMonth?.month || '',
    bestMonthSales: reportData?.bestMonth?.amount || 0
  };

  // Monthly data for the year from API
  const monthlyData = reportData?.monthlyBreakdown?.map((item, index) => ({
    month: months[index] || item.month,
    sales: item.amount,
    transactions: item.count
  })) || [];

  // Top performing months
  const topMonths = [...monthlyData]
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 5);

  // Quarterly data - derived from monthly breakdown
  const quarterlyData: Array<{ quarter: string; sales: number; transactions: number; growth: number | null }> = (() => {
    const quarters = ['الربع الأول', 'الربع الثاني', 'الربع الثالث', 'الربع الرابع'];
    const quarterSales = (breakdown: Array<{ amount: number }> | undefined, qi: number) =>
      (breakdown || []).slice(qi * 3, qi * 3 + 3).reduce((sum, m) => sum + m.amount, 0);
    return quarters.map((quarter, qi) => {
      const qMonths = monthlyData.slice(qi * 3, qi * 3 + 3);
      const sales = qMonths.reduce((sum, m) => sum + m.sales, 0);
      const transactions = qMonths.reduce((sum, m) => sum + m.transactions, 0);
      // Growth vs the previous quarter (Q1 vs last year's Q4)
      const previousSales = qi === 0 ? quarterSales(previousData?.monthlyBreakdown, 3) : quarterSales(reportData?.monthlyBreakdown, qi - 1);
      // Q1 is compared with last year's Q4: unknown (null → "—") when last year's report failed to load
      return { quarter, sales, transactions, growth: qi === 0 && !previousData ? null : percentChange(sales, previousSales) };
    });
  })();

  // Year comparison: previous year (already fetched for the growth rate) and the selected year
  const yearComparison: Array<{ year: number; sales: number }> = [
    ...(previousData ? [{ year: selectedYear - 1, sales: previousData.totalSales || 0 }] : []),
    { year: selectedYear, sales: yearlyStats.totalSales },
  ];

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
                <Icon name="calendar_today" size={28} className="text-on-ink-surface" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-on-surface">التقرير السنوي</h1>
                <p className="text-on-surface-variant">عام {selectedYear}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                aria-label="السنة السابقة"
                onClick={goToPreviousYear}
                className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
              >
                <Icon name="chevron_right" size={24} />
              </button>
              <Chip selected={isCurrentYear}
                onClick={() => setSelectedYear(new Date().getFullYear())}>
                هذه السنة
              </Chip>
              <button
                aria-label="السنة التالية"
                onClick={goToNextYear}
                disabled={isCurrentYear}
                className="p-2 hover:bg-surface-container-low rounded-full transition-colors disabled:opacity-38 disabled:cursor-not-allowed"
              >
                <Icon name="keyboard_arrow_right" size={24} />
              </button>
              <Button
                leftIcon={<Icon name="download" size={20} />}
                variant="outline"
                onClick={async () => {
                  try {
                    const from = `${selectedYear}-01-01`;
                    const to = `${selectedYear}-12-31`;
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
            title="تعذّر تحميل التقرير السنوي"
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
            <p className="text-3xl font-bold font-numbers mb-2">{formatCurrency(yearlyStats.totalSales)}</p>
            <div className="flex items-center gap-1 text-sm">
              <Icon name={yearlyStats.growthRate !== null && yearlyStats.growthRate < 0 ? 'trending_down' : 'trending_up'} size={16} />
              <span>{yearlyStats.growthRate === null ? '— عن العام الماضي' : <>{LRM}{yearlyStats.growthRate >= 0 ? '+' : ''}{yearlyStats.growthRate}% عن العام الماضي</>}</span>
            </div>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-6 text-on-surface">
            <p className="text-on-surface-variant text-sm mb-2">متوسط المبيعات الشهرية</p>
            <p className="text-3xl font-bold font-numbers mb-2">{formatCurrency(yearlyStats.averageMonthly)}</p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-6 text-on-surface">
            <p className="text-on-surface-variant text-sm mb-2">إجمالي العمليات</p>
            <p className="text-3xl font-bold font-numbers mb-2">{yearlyStats.totalTransactions}</p>
            <p className="text-on-surface-variant text-sm">
              متوسط {formatCurrency(yearlyStats.averageTransaction)}
            </p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-6 text-on-surface">
            <p className="text-on-surface-variant text-sm mb-2">أفضل شهر</p>
            <p className="text-2xl font-bold font-numbers mb-1">{formatCurrency(yearlyStats.bestMonthSales)}</p>
            <p className="text-xs text-on-surface-variant">{yearlyStats.bestMonth}</p>
          </div>
        </div>

        {/* Main Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Monthly Sales Trend */}
          <div className="lg:col-span-2 rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">المبيعات الشهرية</h2>
            <ResponsiveContainer width="100%" height={350}>
              <AreaChart data={monthlyData}>
                <defs>
                  <linearGradient id="colorYearlySales" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chart.primary} stopOpacity={0.3}/>
                    <stop offset="95%" stopColor={chart.primary} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="month" stroke={chart.axis} style={{ fontSize: '11px' }} />
                <YAxis stroke={chart.axis} style={{ fontSize: '12px' }} />
                <Tooltip cursor={chart.lineCursor}
                  formatter={(value) => formatCurrency(value as number)}
                  contentStyle={chart.tooltip}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke={chart.primary}
                  strokeWidth={3}
                  fillOpacity={1}
                  fill="url(#colorYearlySales)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Quarterly Breakdown */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">الأداء الفصلي</h2>
            <div className="space-y-4">
              {quarterlyData.map((quarter) => (
                <div key={quarter.quarter} className="p-4 bg-surface-container-low rounded-np-md">
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-on-surface">{quarter.quarter}</span>
                    <div className={`flex items-center gap-1 px-2 py-1 rounded-np-md ${
                      quarter.growth !== null && quarter.growth > 25 ? 'bg-success-container text-success' : 'bg-surface-container-high text-on-surface'
                    }`}>
                      <Icon name={quarter.growth !== null && quarter.growth < 0 ? 'trending_down' : 'trending_up'} size={14} />
                      <span className="text-xs font-bold">{quarter.growth === null ? '—' : <>{LRM}{quarter.growth >= 0 ? '+' : ''}{quarter.growth}%</>}</span>
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-on-surface font-numbers mb-1">
                    {formatCurrency(quarter.sales)}
                  </p>
                  <p className="text-sm text-on-surface-variant">{quarter.transactions} عملية</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Additional Insights */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* Year-over-Year Comparison */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">المقارنة السنوية</h2>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={yearComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="year" stroke={chart.axis} style={{ fontSize: '12px' }} />
                <YAxis stroke={chart.axis} style={{ fontSize: '12px' }} />
                <Tooltip cursor={chart.barCursor}
                  formatter={(value) => formatCurrency(value as number)}
                  contentStyle={chart.tooltip}
                />
                <Bar dataKey="sales" fill={chart.primary} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Top Performing Months */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">أفضل 5 أشهر</h2>
            <div className="space-y-4">
              {topMonths.map((month, index) => (
                <div key={month.month} className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-surface-container rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="font-bold text-primary text-lg">{index + 1}</span>
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-on-surface">{month.month}</p>
                    <p className="text-sm text-on-surface-variant">{month.transactions} عمليات</p>
                  </div>
                  <p className="font-bold text-on-surface font-numbers">
                    {formatCurrency(month.sales)}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Performance Metrics */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
          <h2 className="text-xl font-bold text-on-surface mb-6">مؤشرات الأداء</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-4 bg-surface-container-low rounded-np-md">
              <p className="text-sm text-on-surface-variant mb-2">معدل النمو السنوي</p>
              <p className="text-3xl font-bold text-on-surface font-numbers mb-2">
                {yearlyStats.growthRate === null ? '—' : `${yearlyStats.growthRate}%`}
              </p>
              <div className="flex items-center gap-1">
                {yearlyStats.growthRate !== null && yearlyStats.growthRate < 0
                  ? <Icon name="trending_down" size={16} className="text-error" />
                  : <Icon name="trending_up" size={16} className="text-success" />}
                <p className="text-sm text-on-surface-variant">مقارنة بالسنة الماضية</p>
              </div>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md">
              <p className="text-sm text-on-surface-variant mb-2">متوسط العملية</p>
              <p className="text-3xl font-bold text-on-surface font-numbers mb-2">
                {formatCurrency(yearlyStats.averageTransaction)}
              </p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md">
              <p className="text-sm text-on-surface-variant mb-2">إجمالي العمليات</p>
              <p className="text-3xl font-bold text-on-surface font-numbers mb-2">
                {yearlyStats.totalTransactions}
              </p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md">
              <p className="text-sm text-on-surface-variant mb-2">أفضل شهر</p>
              <p className="text-xl font-bold text-on-surface mb-1">
                {yearlyStats.bestMonth}
              </p>
              <p className="text-sm text-success font-numbers">
                {formatCurrency(yearlyStats.bestMonthSales)}
              </p>
            </div>
          </div>
        </div>
          </>
        )}
      </div>
    </>
  );
}
