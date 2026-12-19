import { useState, useEffect } from 'react';
import { Link } from 'react-router';
import { PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart } from 'recharts';
import Button from '@/react-app/components/Button';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { dashboardService, reportsService, SalesDataPoint, getErrorMessage } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';

interface PaymentMethodData {
  method: string;
  count: number;
}

export default function Reports() {
  const { isEnterprise } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  // Failed requests (message): summary cards / payment methods (30-day report) and the 7-day chart fail independently
  const [reportError, setReportError] = useState<string | null>(null);
  const [chartError, setChartError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [salesData, setSalesData] = useState<SalesDataPoint[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodData[]>([]);
  const [stats, setStats] = useState({
    totalSales: 0,
    highestTransaction: 0,
    totalTransactions: 0,
    averageTransaction: 0
  });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  useEffect(() => {
    const fetchReportsData = async () => {
      setIsLoading(true);
      try {
        const to = new Date();
        const from = new Date();
        from.setDate(from.getDate() - 30);

        // Independent requests: whichever succeeds is shown, the failed one shows an error (not zeros)
        const [salesDataResult, salesReportResult] = await Promise.allSettled([
          dashboardService.getSalesData('7d'),
          reportsService.getSalesReport(from.toISOString().split('T')[0], to.toISOString().split('T')[0])
        ]);

        if (salesDataResult.status === 'fulfilled') {
          setSalesData(salesDataResult.value);
          setChartError(null);
        } else {
          setChartError(getErrorMessage(salesDataResult.reason, 'تعذّر تحميل مخطط المبيعات'));
        }

        if (salesReportResult.status === 'fulfilled') {
          const salesReport = salesReportResult.value;
          setReportError(null);
          setStats({
            totalSales: salesReport.totalSales,
            highestTransaction: salesReport.highestTransaction ?? 0,
            totalTransactions: salesReport.transactionsCount,
            averageTransaction: salesReport.averageTransaction
          });

          if (salesReport.salesByMethod) {
            // Real per-method counts from the backend (byPaymentMethod[].count); keys: nfc, qr (qr_code), phone (wallet), link
            const methodLabels: Record<string, string> = { nfc: 'NFC', qr: 'QR Code', phone: 'رقم الجوال', link: 'رابط دفع' };
            const methodsData: PaymentMethodData[] = Object.keys(salesReport.salesByMethod).map((method) => ({
              method: methodLabels[method] || method,
              count: salesReport.countByMethod?.[method] ?? 0
            }));
            setPaymentMethods(methodsData);
          }
        } else {
          setReportError(getErrorMessage(salesReportResult.reason, 'تعذّر تحميل ملخص المبيعات'));
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchReportsData();
  }, [reloadKey]);

  const { totalSales, highestTransaction, totalTransactions, averageTransaction } = stats;

  const COLORS = chart.palette;

  const reportLinks = [
    {
      title: 'تقرير المبيعات',
      description: 'تحليل تفصيلي للمبيعات والأرباح',
      icon: 'trending_up' as const,
      path: '/reports/sales',
      color: '',
      locked: false
    },
    {
      title: 'التقرير اليومي',
      description: 'ملخص عمليات اليوم',
      icon: 'calendar_today' as const,
      path: '/reports/daily',
      color: '',
      locked: false
    },
    {
      title: 'التقرير الشهري',
      description: 'تقرير شامل للشهر الحالي',
      icon: 'bar_chart' as const,
      path: '/reports/monthly',
      color: '',
      locked: false
    },
    {
      title: 'التقرير السنوي',
      description: 'نظرة عامة على السنة',
      icon: 'description' as const,
      path: '/reports/yearly',
      color: '',
      locked: false
    },
    {
      title: 'تقرير الموظفين',
      description: 'أداء الموظفين والمبيعات',
      icon: 'group' as const,
      path: '/reports/employees',
      color: '',
      locked: !isEnterprise
    },
    {
      title: 'تقرير الفروع',
      description: 'مقارنة أداء الفروع',
      icon: 'apartment' as const,
      path: '/reports/branches',
      color: '',
      locked: !isEnterprise
    },
    {
      title: 'التقرير المالي',
      description: 'الإيرادات والمصروفات الشاملة',
      icon: 'attach_money' as const,
      path: '/reports/financial',
      color: '',
      locked: !isEnterprise,
      comingSoon: true // لا توجد صفحة ولا مسار في النواة بعد
    },
    {
      title: 'تقرير الضرائب',
      description: 'ملخص الضرائب والمستحقات',
      icon: 'receipt' as const,
      path: '/reports/tax',
      color: '',
      locked: !isEnterprise,
      comingSoon: true // لا توجد صفحة ولا مسار في النواة بعد
    }
  ];

  const freeReports = reportLinks.filter(r => !r.locked);
  const enterpriseReports = reportLinks.filter(r => r.locked);

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-5 md:p-6">
        <h1 className="text-2xl md:text-3xl font-bold text-on-surface mb-1">التقارير</h1>
        <p className="text-on-surface-variant text-sm">نظرة شاملة على أداء عملك</p>
      </div>

      <div className="p-4 md:p-6">
        {isLoading ? (
          <SkeletonDashboard />
        ) : (
        <>
        {/* Failed requests: persistent banner with retry; the section that loaded stays visible */}
        {(reportError || chartError) && (
          <div role="alert" className="mb-6 rounded-np-md bg-error-container text-error p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-start gap-3">
              <Icon name="error" size={24} className="shrink-0" />
              <div className="text-sm">
                {reportError && <p>{reportError}</p>}
                {chartError && <p>{chartError}</p>}
              </div>
            </div>
            <Button size="sm" variant="outline" leftIcon={<Icon name="refresh" size={18} />} onClick={() => setReloadKey((k) => k + 1)}>
              إعادة المحاولة
            </Button>
          </div>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 mb-6">
          <div className="bg-ink-surface rounded-np-md p-4 md:p-5 text-on-ink-surface">
            <p className="text-on-ink-surface/70 text-xs md:text-sm mb-1">إجمالي المبيعات</p>
            <p className="text-xl md:text-2xl font-bold font-numbers">{reportError ? '—' : formatCurrency(totalSales)}</p>
            <p className="text-on-ink-surface/50 text-xs mt-1">آخر 30 يوم</p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-4 md:p-5 text-on-surface">
            <p className="text-on-surface-variant text-xs md:text-sm mb-1">أعلى عملية</p>
            <p className="text-xl md:text-2xl font-bold font-numbers">{reportError ? '—' : totalTransactions > 0 ? formatCurrency(highestTransaction) : '—'}</p>
            <p className="text-on-surface-variant text-xs mt-1">آخر 30 يوم</p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-4 md:p-5 text-on-surface">
            <p className="text-on-surface-variant text-xs md:text-sm mb-1">عدد العمليات</p>
            <p className="text-xl md:text-2xl font-bold font-numbers">{reportError ? '—' : totalTransactions}</p>
            <p className="text-on-surface-variant text-xs mt-1">آخر 30 يوم</p>
          </div>

          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-4 md:p-5 text-on-surface">
            <p className="text-on-surface-variant text-xs md:text-sm mb-1">متوسط العملية</p>
            <p className="text-xl md:text-2xl font-bold font-numbers">{reportError ? '—' : formatCurrency(averageTransaction)}</p>
            <p className="text-on-surface-variant text-xs mt-1">لكل عملية</p>
          </div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6 mb-6">
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6">
            <h3 className="text-lg font-bold text-on-surface mb-4">المبيعات - آخر 7 أيام</h3>
            {chartError ? (
              <div className="h-[280px] flex items-center justify-center text-center text-sm text-error">{chartError}</div>
            ) : (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={salesData}>
                <defs>
                  <linearGradient id="reportsColorAmount" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={chart.primary} stopOpacity={0.15}/>
                    <stop offset="95%" stopColor={chart.primary} stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="date" stroke={chart.axis} style={{ fontSize: '12px' }} tickLine={false} axisLine={false} />
                <YAxis stroke={chart.axis} style={{ fontSize: '12px' }} tickLine={false} axisLine={false} />
                <Tooltip cursor={chart.lineCursor}
                  formatter={(value) => formatCurrency(value as number)}
                  contentStyle={chart.tooltip}
                />
                <Area type="monotone" dataKey="amount" stroke={chart.primary} strokeWidth={2.5} fill="url(#reportsColorAmount)" dot={{ fill: chart.primary, r: 4, strokeWidth: 2, stroke: chart.surface }} />
              </AreaChart>
            </ResponsiveContainer>
            )}
          </div>

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6">
            <h3 className="text-lg font-bold text-on-surface mb-4">توزيع طرق الدفع</h3>
            {reportError ? (
              <div className="h-[280px] flex items-center justify-center text-center text-sm text-error">{reportError}</div>
            ) : (
            <>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={paymentMethods}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  outerRadius={100}
                  fill={chart.primary}
                  dataKey="count"
                  label
                >
                  {paymentMethods.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`${value} عملية`, '']}
                  contentStyle={chart.tooltip}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex justify-center gap-6 mt-4">
              {paymentMethods.map((method, index) => (
                <div key={method.method} className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                  <span className="text-sm text-on-surface-variant">{method.method}</span>
                </div>
              ))}
            </div>
            </>
            )}
          </div>
        </div>

        {/* Report Links Grid */}
        <div>
          <h2 className="text-xl font-bold text-on-surface mb-4">التقارير التفصيلية</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {freeReports.map((report) => {
              if (report.comingSoon) {
                return (
                  <div
                    key={report.path}
                    className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-5 opacity-50 cursor-not-allowed"
                  >
                    <div className="w-12 h-12 bg-surface-container-high rounded-full flex items-center justify-center mb-4">
                      <Icon name={report.icon} size={22} className="text-on-surface-variant" />
                    </div>
                    <h3 className="font-bold text-on-surface mb-1">{report.title} (قريباً)</h3>
                    <p className="text-sm text-on-surface-variant">{report.description}</p>
                  </div>
                );
              }
              return (
                <Link
                  key={report.path}
                  to={report.path}
                  className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-5 hover:-translate-y-0.5 transition-all duration-200 group"
                >
                  <div className={`w-12 h-12 bg-surface-container-low ${report.color} rounded-full flex items-center justify-center mb-4 group-hover:scale-105 transition-transform `}>
                    <Icon name={report.icon} size={22} className="text-on-ink-surface" />
                  </div>
                  <h3 className="font-bold text-on-surface mb-1">{report.title}</h3>
                  <p className="text-sm text-on-surface-variant">{report.description}</p>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Enterprise Reports */}
        {enterpriseReports.length > 0 && (
          <div className="mt-8">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-bold text-on-surface">تقارير متقدمة</h2>
              {!isEnterprise && (
                <span className="text-sm text-primary font-medium bg-surface-container-low px-3 py-1 rounded-np-sm">
                  Enterprise فقط
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {enterpriseReports.map((report) => {

                if (!isEnterprise || report.comingSoon) {
                  return (
                    <div
                      key={report.path}
                      className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-5 opacity-50 cursor-not-allowed"
                    >
                      <div className={`w-12 h-12 bg-surface-container-high rounded-full flex items-center justify-center mb-4`}>
                        <Icon name={report.icon} size={22} className="text-on-surface-variant" />
                      </div>
                      <h3 className="font-bold text-on-surface mb-1">{report.title}</h3>
                      <p className="text-sm text-on-surface-variant">{report.description}</p>
                    </div>
                  );
                }

                return (
                  <Link
                    key={report.path}
                    to={report.path}
                    className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-5 hover:-translate-y-0.5 transition-all duration-200 group"
                  >
                    <div className={`w-12 h-12 bg-surface-container-low ${report.color} rounded-full flex items-center justify-center mb-4 group-hover:scale-105 transition-transform `}>
                      <Icon name={report.icon} size={22} className="text-on-ink-surface" />
                    </div>
                    <h3 className="font-bold text-on-surface mb-1">{report.title}</h3>
                    <p className="text-sm text-on-surface-variant">{report.description}</p>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
        </>
        )}
      </div>
    </div>
  );
}
