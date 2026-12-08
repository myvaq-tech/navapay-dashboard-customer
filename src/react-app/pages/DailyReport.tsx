import { useState, useEffect } from 'react';

import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { reportsService, DailyReport as DailyReportData, getErrorMessage } from '../services';
import { useToast } from '../contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';
import Chip from '@/react-app/components/ui/Chip';

export default function DailyReport() {
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [reportData, setReportData] = useState<DailyReportData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // Largest completed payment of the day (from /merchant/reports/sales highestTransaction for the same day)
  const [highestTransaction, setHighestTransaction] = useState<number | null>(null);
  const { showToast } = useToast();

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateForApi = (date: Date) => {
    // Local calendar date; toISOString() would shift to the previous day for timezones ahead of UTC
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };

  useEffect(() => {
    const fetchReport = async () => {
      setIsLoading(true);
      try {
        const dateStr = formatDateForApi(selectedDate);
        const [dataResult, salesRangeResult] = await Promise.allSettled([
          reportsService.getDailyReport(dateStr),
          // Same day as a sales range (from day start to day end) to get highestTransaction
          reportsService.getSalesReport(dateStr, dateStr),
        ]);

        if (dataResult.status === 'fulfilled') {
          setReportData(dataResult.value);
          setLoadError(null);
        } else {
          // The main report failed: error state (the previous day's numbers must not stay on screen)
          console.error('Failed to fetch daily report:', dataResult.reason);
          setReportData(null);
          setLoadError(getErrorMessage(dataResult.reason, 'تعذّر تحميل التقرير اليومي'));
        }

        // Secondary request (only the highest transaction): a failure shows "-" there and does not block the report
        if (salesRangeResult.status === 'fulfilled') {
          const salesRange = salesRangeResult.value;
          setHighestTransaction(salesRange.transactionsCount > 0 ? salesRange.highestTransaction ?? null : null);
        } else {
          setHighestTransaction(null);
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchReport();
  }, [selectedDate, reloadKey]);

  const goToPreviousDay = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() - 1);
    setSelectedDate(newDate);
  };

  const goToNextDay = () => {
    const newDate = new Date(selectedDate);
    newDate.setDate(newDate.getDate() + 1);
    setSelectedDate(newDate);
  };

  const isToday = selectedDate.toDateString() === new Date().toDateString();

  // Prepare data from API response
  const dailyStats = {
    sales: reportData?.sales || 0,
    transactions: reportData?.transactions || 0,
    averageTransaction: reportData?.transactions ? (reportData?.sales || 0) / reportData.transactions : 0
  };

  const hourlyData = reportData?.hourlyBreakdown?.map(item => ({
    hour: `${item.hour}:00`,
    sales: item.amount,
    transactions: item.count
  })) || [];

  // Payment methods from the daily report (byPaymentMethod)
  const paymentMethods: Array<{ method: string; amount: number; count: number }> = reportData?.paymentMethods || [];

  // Peak / first / last hour from the hourly breakdown (the API gives hours, not exact times)
  const activeHours = (reportData?.hourlyBreakdown || []).filter(h => h.count > 0);
  const peakHour = activeHours.length ? activeHours.reduce((best, h) => (h.amount > best.amount ? h : best), activeHours[0]) : null;
  const formatHourRange = (hour: number) => `${String(hour).padStart(2, '0')}:00 - ${String((hour + 1) % 24).padStart(2, '0')}:00`;

  // Top products - not provided by the daily report API yet, default to empty
  const topProducts: Array<{ name: string; quantity: number; sales: number }> = [];

  const COLORS = chart.palette;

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
                <h1 className="text-3xl font-bold text-on-surface">التقرير اليومي</h1>
                <p className="text-on-surface-variant">
                  {selectedDate.toLocaleDateString('ar-SY-u-nu-latn', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric'
                  })}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                aria-label="اليوم السابق"
                onClick={goToPreviousDay}
                className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
              >
                <Icon name="chevron_right" size={24} />
              </button>
              <Chip selected={isToday}
                onClick={() => setSelectedDate(new Date())}>
                اليوم
              </Chip>
              <button
                aria-label="اليوم التالي"
                onClick={goToNextDay}
                disabled={isToday}
                className="p-2 hover:bg-surface-container-low rounded-full transition-colors disabled:opacity-38 disabled:cursor-not-allowed"
              >
                <Icon name="keyboard_arrow_right" size={24} />
              </button>
              <Button
                leftIcon={<Icon name="download" size={20} />}
                variant="outline"
                onClick={async () => {
                  try {
                    const dateStr = formatDateForApi(selectedDate);
                    const result = await reportsService.exportTransactions({
                      from: dateStr,
                      to: dateStr,
                      format: 'csv'
                    });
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
            title="تعذّر تحميل التقرير اليومي"
            description={loadError}
            actionLabel="إعادة المحاولة"
            onAction={() => setReloadKey((k) => k + 1)}
          />
        ) : (
          <>
        {/* Key Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-ink-surface rounded-np-md p-6 text-on-ink-surface">
            <div className="flex items-center justify-between mb-2">
              <p className="text-on-ink-surface/80 text-sm">إجمالي المبيعات</p>
              <Icon name="attach_money" size={24} className="text-on-ink-surface/80" />
            </div>
            <p className="text-3xl font-bold font-numbers mb-2">{formatCurrency(dailyStats.sales)}</p>
          </div>

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-on-surface-variant text-sm">صافي الإيرادات</p>
              <Icon name="trending_up" size={24} className="text-success" />
            </div>
            {/* The daily report API returns no refunds data, so net revenue cannot be computed */}
            <p className="text-xl font-bold text-on-surface-variant mb-2">غير متاح حالياً</p>
            <p className="text-sm text-on-surface-variant">بعد الاسترجاعات</p>
          </div>

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-on-surface-variant text-sm">عدد العمليات</p>
              <Icon name="receipt" size={24} className="text-success" />
            </div>
            <p className="text-3xl font-bold text-on-surface font-numbers mb-2">
              {dailyStats.transactions}
            </p>
            <p className="text-sm text-on-surface-variant">
              متوسط {formatCurrency(dailyStats.averageTransaction)}
            </p>
          </div>

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-center justify-between mb-2">
              <p className="text-on-surface-variant text-sm">الاسترجاعات</p>
              <Icon name="refresh" size={24} className="text-error" />
            </div>
            <p className="text-xl font-bold text-on-surface-variant mb-2">غير متاح حالياً</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Hourly Sales Chart */}
          <div className="lg:col-span-2 rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">المبيعات حسب الساعة</h2>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={hourlyData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="hour" stroke={chart.axis} style={{ fontSize: '12px' }} />
                <YAxis stroke={chart.axis} style={{ fontSize: '12px' }} />
                <Tooltip cursor={chart.barCursor}
                  formatter={(value) => formatCurrency(value as number)}
                  contentStyle={chart.tooltip}
                />
                <Bar dataKey="sales" fill={chart.primary} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Payment Methods */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">طرق الدفع</h2>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={paymentMethods}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  fill={chart.primary}
                  dataKey="count"
                  label
                >
                  {paymentMethods.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="space-y-3 mt-4">
              {paymentMethods.map((method, index) => (
                <div key={method.method} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                    <span className="text-sm text-on-surface">{method.method}</span>
                  </div>
                  <div className="text-end">
                    <p className="text-sm font-bold text-on-surface font-numbers">
                      {formatCurrency(method.amount)}
                    </p>
                    <p className="text-xs text-on-surface-variant">{method.count} عمليات</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top Products and Additional Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Top Products */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">المنتجات الأكثر مبيعاً</h2>
            <div className="space-y-4">
              {topProducts.map((product, index) => (
                <div key={product.name} className="flex items-center gap-4">
                  <div className="w-8 h-8 bg-surface-container rounded-full flex items-center justify-center flex-shrink-0">
                    <span className="font-bold text-primary">{index + 1}</span>
                  </div>
                  <div className="flex-1">
                    <p className="font-medium text-on-surface">{product.name}</p>
                    <p className="text-sm text-on-surface-variant">{product.quantity} وحدات</p>
                  </div>
                  <p className="font-bold text-on-surface font-numbers">
                    {formatCurrency(product.sales)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Additional Metrics */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">معلومات إضافية</h2>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-error-container rounded-np-md">
                <div className="flex items-center gap-3">
                  <Icon name="refresh" size={20} className="text-error" />
                  <span className="font-medium text-on-surface">الاسترجاعات</span>
                </div>
                <p className="font-bold text-on-surface-variant">غير متاح حالياً</p>
              </div>

              <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md">
                <span className="font-medium text-on-surface">ساعات الذروة</span>
                <p className="font-bold text-on-surface font-numbers">{peakHour ? formatHourRange(peakHour.hour) : '-'}</p>
              </div>

              <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md">
                <span className="font-medium text-on-surface">أول عملية</span>
                <p className="font-bold text-on-surface font-numbers">{activeHours.length ? formatHourRange(activeHours[0].hour) : '-'}</p>
              </div>

              <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md">
                <span className="font-medium text-on-surface">آخر عملية</span>
                <p className="font-bold text-on-surface font-numbers">{activeHours.length ? formatHourRange(activeHours[activeHours.length - 1].hour) : '-'}</p>
              </div>

              <div className="flex items-center justify-between p-4 bg-success-container rounded-np-md">
                <span className="font-medium text-on-surface">أكبر عملية</span>
                {/* من تقرير المبيعات لنفس اليوم (highestTransaction) */}
                <p className="font-bold text-success font-numbers">{highestTransaction !== null ? formatCurrency(highestTransaction) : '-'}</p>
              </div>
            </div>
          </div>
        </div>
          </>
        )}
      </div>
    </>
  );
}
