import { useState, useEffect } from 'react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { reportsService, SalesReport as SalesReportType, getErrorMessage } from '../services';
import { useToast } from '../contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';
import Chip from '@/react-app/components/ui/Chip';

interface SalesDataPoint {
  date: string;
  fullDate: string;
  sales: number;
  transactions: number;
}

// Local calendar date (YYYY-MM-DD); toISOString() would shift to the previous day for timezones ahead of UTC
const toLocalDateString = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export default function SalesReport() {
  const { showToast } = useToast();
  const [dateRange, setDateRange] = useState('30days');
  const [viewType, setViewType] = useState<'chart' | 'table'>('chart');
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [salesData, setSalesData] = useState<SalesDataPoint[]>([]);
  const [reportData, setReportData] = useState<SalesReportType | null>(null);
  // Failed request: error state + "—" in the summary cards instead of "no sales in this period" and zeros
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  // Calculate date range
  const getDateRange = () => {
    const to = new Date();
    const from = new Date();

    switch (dateRange) {
      case '7days':
        from.setDate(from.getDate() - 7);
        break;
      case '30days':
        from.setDate(from.getDate() - 30);
        break;
      case '90days':
        from.setDate(from.getDate() - 90);
        break;
      case 'year':
        // "هذه السنة" = from January 1st of the current year
        from.setMonth(0, 1);
        break;
      default:
        from.setDate(from.getDate() - 30);
    }

    return {
      from: toLocalDateString(from),
      to: toLocalDateString(to)
    };
  };

  // Load sales data
  useEffect(() => {
    const loadSalesData = async () => {
      setIsLoading(true);
      try {
        const { from, to } = getDateRange();
        const report = await reportsService.getSalesReport(from, to);
        setReportData(report);

        // Transform to chart data
        const chartData: SalesDataPoint[] = report.salesByDay?.map((day) => ({
          date: new Date(day.date).toLocaleDateString('ar-SY-u-nu-latn', { month: 'short', day: 'numeric' }),
          fullDate: new Date(day.date).toLocaleDateString('ar-SY-u-nu-latn'),
          sales: day.amount,
          transactions: day.count
        })) || [];

        setSalesData(chartData);
        setLoadError(null);
      } catch (error) {
        console.error('Failed to load sales data:', error);
        // Clear the previous report so its numbers are not shown next to the error
        setReportData(null);
        setSalesData([]);
        setLoadError(getErrorMessage(error, 'تعذّر تحميل تقرير المبيعات'));
      } finally {
        setIsLoading(false);
      }
    };

    loadSalesData();
  }, [dateRange, reloadKey]);

  // Export handler
  const handleExport = async () => {
    setIsExporting(true);
    try {
      const { from, to } = getDateRange();
      const result = await reportsService.exportTransactions({ from, to, format: 'csv' });
      reportsService.downloadFile(result.data, result.filename || `sales-report-${from}-${to}.csv`, 'csv');
    } catch (error) {
      console.error('Failed to export:', error);
      showToast('error', getErrorMessage(error, 'فشل في تصدير التقرير'));
    } finally {
      setIsExporting(false);
    }
  };

  const totalSales = reportData?.totalSales || salesData.reduce((sum, day) => sum + day.sales, 0);
  const totalTransactions = reportData?.transactionsCount || salesData.reduce((sum, day) => sum + day.transactions, 0);
  // Without a daily breakdown the average-per-day and best-day cards would be computed from nothing: show "—" instead
  const hasDailyBreakdown = reportData?.hasDailyBreakdown ?? false;
  const averageDailySales = salesData.length > 0 ? totalSales / salesData.length : 0;
  const bestDay = hasDailyBreakdown && salesData.length > 0 ? salesData.reduce((best, day) => day.sales > best.sales ? day : best, salesData[0]) : null;

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-3xl font-bold text-on-surface">تقرير المبيعات</h1>
            <p className="text-on-surface-variant mt-1">تحليل تفصيلي للمبيعات والأرباح</p>
          </div>
          <div className="flex items-center gap-3">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            >
              <option value="7days">آخر 7 أيام</option>
              <option value="30days">آخر 30 يوم</option>
              <option value="90days">آخر 90 يوم</option>
              <option value="year">هذه السنة</option>
              <option value="custom">تاريخ مخصص</option>
            </select>
            <Button
              leftIcon={isExporting ? <Icon name="progress_activity" size={20} className="animate-spin" /> : <Icon name="download" size={20} />}
              onClick={handleExport}
              disabled={isExporting}
            >
              {isExporting ? 'جاري التصدير...' : 'تصدير'}
            </Button>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex gap-2">
          <Chip selected={viewType === 'chart'}
            onClick={() => setViewType('chart')}>
            رسم بياني
          </Chip>
          <Chip selected={viewType === 'table'}
            onClick={() => setViewType('table')}>
            جدول
          </Chip>
        </div>
      </div>

      <div className="p-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <p className="text-sm text-on-surface-variant mb-1">إجمالي المبيعات</p>
            <p className="text-3xl font-bold text-primary font-numbers">{loadError ? '—' : formatCurrency(totalSales)}</p>
          </div>

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <p className="text-sm text-on-surface-variant mb-1">عدد العمليات</p>
            <p className="text-3xl font-bold text-on-surface font-numbers">{loadError ? '—' : totalTransactions}</p>
          </div>

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <p className="text-sm text-on-surface-variant mb-1">متوسط المبيعات اليومية</p>
            <p className="text-3xl font-bold text-on-surface font-numbers">{loadError || !hasDailyBreakdown ? '—' : formatCurrency(averageDailySales)}</p>
          </div>

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <p className="text-sm text-on-surface-variant mb-1">أفضل يوم</p>
            <p className="text-xl font-bold text-success font-numbers mb-1">{bestDay ? formatCurrency(bestDay.sales) : '-'}</p>
            <p className="text-sm text-on-surface-variant">{bestDay?.fullDate || '-'}</p>
          </div>
        </div>

        {/* Loading State */}
        {isLoading ? (
          <SkeletonDashboard />
        ) : loadError ? (
          <EmptyState
            icon="error"
            title="تعذّر تحميل تقرير المبيعات"
            description={loadError}
            actionLabel="إعادة المحاولة"
            onAction={() => setReloadKey((k) => k + 1)}
          />
        ) : !hasDailyBreakdown ? (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-16 text-center">
            <p className="text-xl font-bold text-on-surface mb-2">لا يتوفر تقسيم يومي</p>
            <p className="text-on-surface-variant">التفاصيل اليومية غير متاحة حالياً، وإجمالي المبيعات وعدد العمليات أعلاه صحيحان</p>
          </div>
        ) : salesData.length === 0 || (totalSales === 0 && totalTransactions === 0) ? (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-16 text-center">
            <p className="text-xl font-bold text-on-surface mb-2">لا توجد بيانات</p>
            <p className="text-on-surface-variant">لا توجد مبيعات في الفترة المحددة</p>
          </div>
        ) : viewType === 'chart' ? (
          <div className="grid grid-cols-1 gap-6">
            {/* Line Chart */}
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
              <h3 className="text-lg font-bold text-on-surface mb-4">المبيعات اليومية</h3>
              <ResponsiveContainer width="100%" height={400}>
                <LineChart data={salesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                  <XAxis dataKey="date" stroke={chart.axis} style={{ fontSize: '12px' }} />
                  <YAxis stroke={chart.axis} style={{ fontSize: '12px' }} />
                  <Tooltip cursor={chart.lineCursor}
                    formatter={(value) => formatCurrency(value as number)}
                    contentStyle={chart.tooltip}
                  />
                  <Line type="monotone" dataKey="sales" stroke={chart.primary} strokeWidth={2} dot={{ fill: chart.primary, r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Bar Chart */}
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
              <h3 className="text-lg font-bold text-on-surface mb-4">عدد العمليات اليومية</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={salesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                  <XAxis dataKey="date" stroke={chart.axis} style={{ fontSize: '12px' }} />
                  <YAxis stroke={chart.axis} style={{ fontSize: '12px' }} />
                  <Tooltip cursor={chart.barCursor}
                    contentStyle={chart.tooltip}
                  />
                  <Bar dataKey="transactions" fill={chart.positive} radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        ) : (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">التاريخ</th>
                    <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">المبيعات</th>
                    <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">العمليات</th>
                    <th className="px-6 py-3 text-start text-xs font-medium text-on-surface-variant uppercase">متوسط العملية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {/* نسخة قبل العكس: recharts يجمّد مصفوفة salesData، و reverse() يعدّلها في مكانها فيرمي خطأ */}
                  {[...salesData].reverse().map((day, index) => (
                    <tr key={index} className="hover:bg-surface-container-low">
                      <td className="px-6 py-4 text-sm text-on-surface">{day.fullDate}</td>
                      <td className="px-6 py-4 text-sm font-bold text-primary font-numbers">
                        {formatCurrency(day.sales)}
                      </td>
                      <td className="px-6 py-4 text-sm text-on-surface font-numbers">{day.transactions}</td>
                      <td className="px-6 py-4 text-sm text-on-surface font-numbers">
                        {formatCurrency(day.transactions > 0 ? day.sales / day.transactions : 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-surface-container-low border-t-2 border-outline">
                  <tr>
                    <td className="px-6 py-4 text-sm font-bold text-on-surface">الإجمالي</td>
                    <td className="px-6 py-4 text-sm font-bold text-primary font-numbers">
                      {formatCurrency(totalSales)}
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-on-surface font-numbers">
                      {totalTransactions}
                    </td>
                    <td className="px-6 py-4 text-sm font-bold text-on-surface font-numbers">
                      {formatCurrency(totalTransactions > 0 ? totalSales / totalTransactions : 0)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
