import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';

import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { employeesService, transactionsService, getErrorMessage, Employee, Transaction } from '../services';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';

interface EmployeePerformance {
  name: string;
  sales: number;
  transactions: number;
  avgTransaction: number;
}

export default function EmployeeReport() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [allTransactions, setAllTransactions] = useState<Transaction[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const showUpgradeModal = user?.plan === 'pos';

  useEffect(() => {
    const fetchData = async () => {
      if (showUpgradeModal) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setLoadError(null);
      try {
        // Get last 30 days
        const to = new Date();
        const from = new Date();
        from.setDate(from.getDate() - 30);

        const [employeesResponse, transactionsResponse] = await Promise.all([
          employeesService.list({ limit: 100 }),
          transactionsService.list({
            from: from.toISOString().split('T')[0],
            to: to.toISOString().split('T')[0],
            limit: 1000
          })
        ]);

        setEmployees(employeesResponse.data || []);
        setAllTransactions(transactionsResponse.data || []);
      } catch (error) {
        console.error('Failed to fetch employee report data:', error);
        setEmployees([]);
        setAllTransactions([]);
        setLoadError(getErrorMessage(error, 'فشل في تحميل بيانات التقرير'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [showUpgradeModal, reloadKey]);

  // Calculate employee performance from transactions
  const employeePerformance: EmployeePerformance[] = employees
    .map(emp => {
      const empTransactions = allTransactions.filter(t => t.employeeId === emp.id && t.type === 'payment');
      const sales = empTransactions.reduce((sum, t) => sum + t.amount, 0);
      const transactionCount = empTransactions.length;
      return {
        name: emp.name,
        sales,
        transactions: transactionCount,
        avgTransaction: transactionCount > 0 ? Math.round(sales / transactionCount) : 0
      };
    })
    .filter(emp => emp.sales > 0)
    .sort((a, b) => b.sales - a.sales);

  const totalSales = employeePerformance.reduce((sum, emp) => sum + emp.sales, 0);
  const totalTransactions = employeePerformance.reduce((sum, emp) => sum + emp.transactions, 0);
  const topPerformer = employeePerformance[0];

  if (showUpgradeModal) {
    return (
      <>
        <div className="animate-fadeIn">
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-12 text-center max-w-3xl mx-auto mt-12">
            <div className="w-20 h-20 bg-pending rounded-full flex items-center justify-center mx-auto mb-6">
              <Icon name="lock" size={40} className="text-on-pending" />
            </div>

            <h1 className="text-3xl font-bold text-on-surface mb-3">
              تقارير الموظفين - ميزة Enterprise
            </h1>
            <p className="text-lg text-on-surface-variant mb-8 max-w-xl mx-auto">
              احصل على رؤية شاملة لأداء فريقك مع تقارير تفصيلية عن المبيعات والإنتاجية لكل موظف
            </p>

            <div className="bg-surface-container-low rounded-np-md p-8 mb-8 border-2 border-outline-variant">
              <h3 className="text-xl font-bold text-on-surface mb-4 flex items-center justify-center gap-2">
                <Icon name="workspace_premium" size={24} className="text-pending" />
                ماذا ستحصل مع Enterprise؟
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-start">
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">تقارير أداء الموظفين</p>
                    <p className="text-sm text-on-surface-variant">تتبع مبيعات وإنتاجية كل موظف</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">تقارير الفروع</p>
                    <p className="text-sm text-on-surface-variant">مقارنة أداء فروعك المختلفة</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">إدارة متقدمة للموظفين</p>
                    <p className="text-sm text-on-surface-variant">صلاحيات وأدوار مخصصة</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">نظام الرواتب</p>
                    <p className="text-sm text-on-surface-variant">إدارة ودفع رواتب الفريق</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">تقارير مفصلة</p>
                    <p className="text-sm text-on-surface-variant">رسوم بيانية وتحليلات متقدمة</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">إدارة عدة فروع</p>
                    <p className="text-sm text-on-surface-variant">تحكم كامل في فروعك من مكان واحد</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-4 justify-center">
              <Button
                variant="outline"
                onClick={() => navigate('/reports')}
              >
                العودة
              </Button>
              <Button
                leftIcon={<Icon name="workspace_premium" size={20} />}
                disabled
              >
                الترقية إلى Enterprise (قريباً)
              </Button>
            </div>
          </div>
        </div>
      </>
    );
  }

  if (isLoading) {
    return (
      <>
        <SkeletonDashboard />
      </>
    );
  }

  // The report needs both employees and transactions: show an error state instead of an empty report with zeros
  if (loadError) {
    return (
      <>
        <EmptyState
          icon="error"
          title="تعذّر تحميل تقرير الموظفين"
          description={loadError}
          actionLabel="إعادة المحاولة"
          onAction={() => setReloadKey((k) => k + 1)}
        />
      </>
    );
  }

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
              <Icon name="group" size={28} className="text-on-ink-surface" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-on-surface">تقارير الموظفين</h1>
              <p className="text-on-surface-variant">تحليل أداء ومبيعات فريق العمل</p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="group" size={20} className="text-primary" />
                <p className="text-sm text-on-surface">إجمالي الموظفين</p>
              </div>
              <p className="text-3xl font-bold text-primary font-numbers">
                {/* The caption says "موظف نشط": count active employees only */}
                {employees.filter(e => e.isActive).length}
              </p>
              <p className="text-xs text-on-surface-variant mt-1">موظف نشط</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="attach_money" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي المبيعات</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">
                {(totalSales / 1000000).toFixed(1)}M
              </p>
              <p className="text-xs text-on-surface-variant mt-1">ليرة سورية</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="trending_up" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي المعاملات</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">{totalTransactions}</p>
              <p className="text-xs text-on-surface-variant mt-1">عملية</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-pending/30">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="military_tech" size={20} className="text-pending" />
                <p className="text-sm text-on-surface">أفضل موظف</p>
              </div>
              <p className="text-lg font-bold text-pending">{topPerformer?.name}</p>
              <p className="text-xs text-on-surface-variant mt-1 font-numbers">
                {((topPerformer?.sales || 0) / 1000000).toFixed(1)}M ل.س
              </p>
            </div>
          </div>
        </div>

        {/* Performance Chart */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <h2 className="text-xl font-bold text-on-surface mb-6">مبيعات الموظفين</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={employeePerformance}>
              <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
              <XAxis
                dataKey="name"
                tick={chart.tick}
                angle={-45}
                textAnchor="end"
                height={80}
              />
              <YAxis
                tick={chart.tick}
                tickFormatter={(value) => `${(value / 1000000).toFixed(1)}M`}
              />
              <Tooltip cursor={chart.barCursor}
                contentStyle={chart.tooltip}
                formatter={(value) => [`${Number(value || 0).toLocaleString('ar-SY-u-nu-latn')} ل.س`, 'المبيعات']}
              />
              <Bar dataKey="sales" fill={chart.primary} radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Detailed Table */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          <div className="p-6 border-b border-outline-variant">
            <h2 className="text-xl font-bold text-on-surface">تفاصيل الأداء</h2>
            <p className="text-sm text-on-surface-variant">مقاييس تفصيلية لكل موظف</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-outline-variant">
                <tr>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الترتيب</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الموظف</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">إجمالي المبيعات</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">عدد المعاملات</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">متوسط المعاملة</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المساهمة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {employeePerformance.map((emp, index) => {
                  const contribution = (totalSales > 0 ? (emp.sales / totalSales) * 100 : 0).toFixed(1);

                  return (
                    <tr key={emp.name} className="hover:bg-surface-container-low transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {index === 0 && (
                            <Icon name="military_tech" size={20} className="text-pending" />
                          )}
                          <span className="font-bold text-on-surface font-numbers">#{index + 1}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-medium text-on-surface">{emp.name}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-bold text-success font-numbers">
                          {emp.sales.toLocaleString('ar-SY-u-nu-latn')} ل.س
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-on-surface font-numbers">{emp.transactions}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-on-surface font-numbers">
                          {emp.avgTransaction.toLocaleString('ar-SY-u-nu-latn')} ل.س
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex-1 bg-surface-container-high rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-primary h-full rounded-full transition-all"
                              style={{ width: `${contribution}%` }}
                            />
                          </div>
                          <span className="text-sm font-bold text-primary font-numbers min-w-[45px]">
                            {contribution}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
