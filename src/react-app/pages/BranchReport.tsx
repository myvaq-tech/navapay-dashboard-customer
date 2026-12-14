import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';

import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonDashboard } from '@/react-app/components/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { branchesService, getErrorMessage, Branch, BranchStats } from '../services';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';

interface BranchPerformance {
  name: string;
  sales: number;
  employees: number;
  salesPerEmployee: number;
  isMain: boolean;
}

export default function BranchReport() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [isLoading, setIsLoading] = useState(true);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchStats, setBranchStats] = useState<Record<string, BranchStats>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statsFailedCount, setStatsFailedCount] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const showUpgradeModal = user?.plan === 'pos';

  useEffect(() => {
    const fetchBranchData = async () => {
      if (showUpgradeModal) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setLoadError(null);
      setStatsFailedCount(0);
      try {
        const branchList = await branchesService.list();
        setBranches(branchList);

        // Fetch stats for each branch; a branch whose stats failed is excluded (never counted as zero)
        const statsResults = await Promise.allSettled(branchList.map((branch) => branchesService.getStats(branch.id)));
        const statsMap: Record<string, BranchStats> = {};
        let failedCount = 0;
        statsResults.forEach((result, index) => {
          if (result.status === 'fulfilled') {
            statsMap[branchList[index].id] = result.value;
          } else {
            failedCount += 1;
            console.error('Failed to fetch branch stats:', result.reason);
          }
        });
        setBranchStats(statsMap);
        setStatsFailedCount(failedCount);
      } catch (error) {
        console.error('Failed to fetch branch data:', error);
        setBranches([]);
        setBranchStats({});
        setLoadError(getErrorMessage(error, 'فشل في تحميل بيانات الفروع'));
      } finally {
        setIsLoading(false);
      }
    };

    fetchBranchData();
  }, [showUpgradeModal, reloadKey]);

  // Generate branch performance data (only branches whose stats loaded)
  const branchPerformance: BranchPerformance[] = branches
    .filter(branch => !!branchStats[branch.id])
    .map(branch => {
      const stats = branchStats[branch.id];
      // All-time totals: the branch stats endpoint has no period filter
      const monthlySales = stats?.totalSales || 0;
      // قائمة الفروع في النواة لا تُرجع employeesCount؛ العدد الفعلي (النشطون) يأتي من /branches/:id/stats
      const employees = stats?.employeesCount ?? branch.employeesCount;
      return {
        name: branch.name,
        sales: monthlySales,
        employees,
        salesPerEmployee: employees > 0
          ? Math.round(monthlySales / employees)
          : 0,
        isMain: branch.isMain
      };
    })
    .sort((a, b) => b.sales - a.sales);

  const totalSales = branchPerformance.reduce((sum, branch) => sum + branch.sales, 0);
  const totalEmployees = branchPerformance.reduce((sum, branch) => sum + branch.employees, 0);
  const topBranch = branchPerformance[0];

  const COLORS = chart.palette;

  if (showUpgradeModal) {
    return (
      <>
        <div className="animate-fadeIn">
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-12 text-center max-w-3xl mx-auto mt-12">
            <div className="w-20 h-20 bg-pending rounded-full flex items-center justify-center mx-auto mb-6">
              <Icon name="lock" size={40} className="text-on-pending" />
            </div>

            <h1 className="text-3xl font-bold text-on-surface mb-3">
              تقارير الفروع - ميزة Enterprise
            </h1>
            <p className="text-lg text-on-surface-variant mb-8 max-w-xl mx-auto">
              قارن أداء فروعك المختلفة وتتبع المبيعات والإنتاجية لكل موقع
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
                    <p className="font-bold text-on-surface">تقارير أداء الفروع</p>
                    <p className="text-sm text-on-surface-variant">قارن مبيعات وأداء فروعك</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">إدارة عدة فروع</p>
                    <p className="text-sm text-on-surface-variant">تحكم في جميع مواقعك من مكان واحد</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">تحليلات متقدمة</p>
                    <p className="text-sm text-on-surface-variant">رسوم بيانية ومقاييس تفصيلية</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">تعيين المديرين</p>
                    <p className="text-sm text-on-surface-variant">حدد مدير لكل فرع</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">تقارير الموظفين</p>
                    <p className="text-sm text-on-surface-variant">أداء الموظفين في كل فرع</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded-full bg-success-container flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Icon name="check" size={16} className="text-success" />
                  </div>
                  <div>
                    <p className="font-bold text-on-surface">إدارة الرواتب</p>
                    <p className="text-sm text-on-surface-variant">نظام متكامل لدفع رواتب الفريق</p>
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

  if (loadError) {
    return (
      <>
        <EmptyState
          icon="error"
          title="تعذّر تحميل تقرير الفروع"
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
        {statsFailedCount > 0 && (
          <div role="alert" className="bg-error-container text-error rounded-np-md p-3 text-sm mb-6 flex items-center justify-between gap-3">
            <span>تعذّر تحميل إحصائيات {statsFailedCount} من الفروع، وتم استبعادها من التقرير بدل احتسابها صفراً</span>
            <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>إعادة المحاولة</Button>
          </div>
        )}
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center gap-4 mb-6">
            <div className="w-14 h-14 bg-success rounded-full flex items-center justify-center">
              <Icon name="apartment" size={28} className="text-on-success" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-on-surface">تقارير الفروع</h1>
              <p className="text-on-surface-variant">تحليل أداء ومبيعات الفروع المختلفة</p>
            </div>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="apartment" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي الفروع</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">
                {/* The caption says "فرع نشط": count active branches only */}
                {branches.filter(b => b.isActive).length}
              </p>
              <p className="text-xs text-on-surface-variant mt-1">فرع نشط</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="attach_money" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي المبيعات</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">
                {(totalSales / 1000000).toFixed(1)}M
              </p>
              <p className="text-xs text-on-surface-variant mt-1">ليرة سورية (منذ البداية)</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="group" size={20} className="text-primary" />
                <p className="text-sm text-on-surface">إجمالي الموظفين</p>
              </div>
              <p className="text-3xl font-bold text-primary font-numbers">{totalEmployees}</p>
              <p className="text-xs text-on-surface-variant mt-1">موظف</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-pending/30">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="military_tech" size={20} className="text-pending" />
                <p className="text-sm text-on-surface">أفضل فرع</p>
              </div>
              <p className="text-lg font-bold text-pending">{topBranch?.name}</p>
              <p className="text-xs text-on-surface-variant mt-1 font-numbers">
                {((topBranch?.sales || 0) / 1000000).toFixed(1)}M ل.س
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Bar Chart */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">مبيعات الفروع</h2>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={branchPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis
                  dataKey="name"
                  tick={chart.tick}
                  angle={-20}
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

          {/* Pie Chart */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <h2 className="text-xl font-bold text-on-surface mb-6">توزيع المبيعات</h2>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={branchPerformance}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${((percent || 0) * 100).toFixed(0)}%`}
                  outerRadius={100}
                  fill={chart.primary}
                  dataKey="sales"
                >
                  {branchPerformance.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={chart.tooltip}
                  formatter={(value) => [`${Number(value || 0).toLocaleString('ar-SY-u-nu-latn')} ل.س`, 'المبيعات']}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Detailed Table */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          <div className="p-6 border-b border-outline-variant">
            <h2 className="text-xl font-bold text-on-surface">تفاصيل الأداء</h2>
            <p className="text-sm text-on-surface-variant">مقاييس تفصيلية لكل فرع</p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-outline-variant">
                <tr>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الترتيب</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الفرع</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبيعات</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الموظفين</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبيعات/موظف</th>
                  <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المساهمة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {branchPerformance.map((branch, index) => {
                  const contribution = (totalSales > 0 ? (branch.sales / totalSales) * 100 : 0).toFixed(1);

                  return (
                    <tr key={branch.name} className="hover:bg-surface-container-low transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          {index === 0 && (
                            <Icon name="military_tech" size={20} className="text-pending" />
                          )}
                          <span className="font-bold text-on-surface font-numbers">#{index + 1}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-on-surface">{branch.name}</span>
                          {branch.isMain && (
                            <span className="px-2 py-0.5 bg-surface-container text-primary text-xs rounded-np-xs">
                              رئيسي
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-bold text-success font-numbers">
                          {branch.sales.toLocaleString('ar-SY-u-nu-latn')} ل.س
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-on-surface font-numbers">{branch.employees}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-on-surface font-numbers">
                          {branch.salesPerEmployee.toLocaleString('ar-SY-u-nu-latn')} ل.س
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex-1 bg-surface-container-high rounded-full h-2 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${contribution}%`,
                                backgroundColor: COLORS[index % COLORS.length]
                              }}
                            />
                          </div>
                          <span className="text-sm font-bold font-numbers min-w-[45px]" style={{ color: COLORS[index % COLORS.length] }}>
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
