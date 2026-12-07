import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router';

import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { useToast } from '@/react-app/contexts/ToastContext';
import { branchesService, employeesService, transactionsService, Branch, BranchStats, Employee, Transaction } from '../services';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Icon } from '@/react-app/components/ui/Icon';
import { chart } from '@/react-app/styles/chart';
import Dialog from '@/react-app/components/ui/Dialog';
import Chip from '@/react-app/components/ui/Chip';

export default function BranchDetails() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [branch, setBranch] = useState<Branch | null>(null);
  const [branchStats, setBranchStats] = useState<BranchStats | null>(null);
  const [isEditNameOpen, setIsEditNameOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [branchEmployees, setBranchEmployees] = useState<Employee[]>([]);
  const [branchTransactions, setBranchTransactions] = useState<Transaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [periodFilter, setPeriodFilter] = useState<'week' | 'month' | 'year'>('month');

  useEffect(() => {
    const fetchData = async () => {
      if (!id) return;

      setIsLoading(true);
      try {
        const [branchData, statsData, employeesData, transactionsData] = await Promise.all([
          branchesService.getById(id),
          branchesService.getStats(id),
          employeesService.list({ branchId: id }),
          transactionsService.list({ branchId: id, limit: 50 })
        ]);

        // The branches API returns managerEmployeeId only: resolve the manager's name
        let managerName = branchData.managerName;
        if (!managerName && branchData.managerEmployeeId) {
          managerName = (employeesData.data || []).find(e => e.id === branchData.managerEmployeeId)?.name;
          if (!managerName) {
            try {
              managerName = (await employeesService.getById(branchData.managerEmployeeId)).name;
            } catch {
              // Manager not reachable: the manager line stays hidden
            }
          }
        }
        setBranch({ ...branchData, managerName });
        setBranchStats(statsData);
        setBranchEmployees(employeesData.data || []);
        setBranchTransactions(transactionsData.data || []);
      } catch (error) {
        console.error('Failed to fetch branch data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [id]);

  if (isLoading) {
    return (
      <>
        <div className="py-6">
          <SkeletonTable rows={8} />
        </div>
      </>
    );
  }

  if (!branch) {
    return (
      <>
        <div className="text-center py-16">
          <h2 className="text-2xl font-bold text-on-surface mb-2">الفرع غير موجود</h2>
          <p className="text-on-surface-variant mb-6">لم يتم العثور على هذا الفرع</p>
          <Link to="/branches">
            <Button>العودة للفروع</Button>
          </Link>
        </div>
      </>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return {
      date: date.toLocaleDateString('ar-SY-u-nu-latn', { month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })
    };
  };

  // Calculate stats
  const totalTransactions = branchTransactions.length;
  const totalSales = branchTransactions
    .filter(t => t.type === 'payment')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalRefunds = branchTransactions
    .filter(t => t.type === 'refund')
    .reduce((sum, t) => sum + t.amount, 0);
  // Average from the same source as the sales / transactions cards (branch stats), falling back to the loaded transactions
  const averageTransaction = branchStats && branchStats.monthTransactions > 0
    ? branchStats.monthSales / branchStats.monthTransactions
    : totalTransactions > 0 ? totalSales / totalTransactions : 0;

  // Calculate employee sales from transactions
  const getEmployeeSales = (employeeId: string) => {
    return branchTransactions
      .filter(t => t.employeeId === employeeId && t.type === 'payment')
      .reduce((sum, t) => sum + t.amount, 0);
  };

  const getEmployeeTransactionsCount = (employeeId: string) => {
    return branchTransactions.filter(t => t.employeeId === employeeId).length;
  };

  // Top performing employee
  const employeesWithSales = branchEmployees.map(emp => ({
    ...emp,
    totalSales: getEmployeeSales(emp.id),
    transactionsCount: getEmployeeTransactionsCount(emp.id)
  }));

  const topEmployee = employeesWithSales.reduce(
    (top, emp) => (emp.totalSales || 0) > (top?.totalSales || 0) ? emp : top,
    employeesWithSales[0] || null
  );

  // Sales chart data — computed from actual branch transactions
  const dayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const salesChartData = (() => {
    const last7Days: { day: string; amount: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayStr = d.toISOString().split('T')[0];
      const dayTotal = branchTransactions
        .filter(t => t.createdAt?.startsWith(dayStr))
        .reduce((sum, t) => sum + (t.amount || 0), 0);
      last7Days.push({ day: dayNames[d.getDay()], amount: dayTotal });
    }
    return last7Days;
  })();

  return (
    <>
      <BackButton to="/branches" label="الفروع" />
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="mb-6">

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-start justify-between mb-6">
              <div className="flex items-center gap-4">
                <div className={`w-16 h-16 rounded-full flex items-center justify-center flex-shrink-0 ${
                  branch.isMain ? 'bg-ink-surface' : 'bg-surface-container-high'
                }`}>
                  <Icon name="apartment" size={32} className={branch.isMain ? 'text-on-ink-surface' : 'text-on-surface-variant'} />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-on-surface mb-1">{branch.name}</h1>
                  <div className="flex flex-wrap items-center gap-4 text-on-surface-variant mb-2">
                    <div className="flex items-center gap-2">
                      <Icon name="location_on" size={16} />
                      <span>{branch.address}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Icon name="call" size={16} />
                      <span className="font-numbers"><bdi>{branch.phone}</bdi></span>
                    </div>
                    {branch.managerName && (
                      <div className="flex items-center gap-2">
                        <Icon name="person" size={16} />
                        <span>المدير: {branch.managerName}</span>
                      </div>
                    )}
                  </div>
                  {branch.isMain && (
                    <span className="inline-flex items-center px-3 py-1 rounded-np-xs text-xs font-medium bg-surface-container text-primary">
                      الفرع الرئيسي
                    </span>
                  )}
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" leftIcon={<Icon name="edit" size={20} />} onClick={() => {
                  setEditName(branch.name);
                  setIsEditNameOpen(true);
                }}>
                  تعديل البيانات
                </Button>
              </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="group" size={20} className="text-primary" />
                  <p className="text-sm text-on-surface">عدد الموظفين</p>
                </div>
                <p className="text-3xl font-bold text-primary font-numbers">{branchStats?.employeesCount || branch.employeesCount}</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="attach_money" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">إجمالي المبيعات</p>
                </div>
                <p className="text-2xl font-bold text-success font-numbers">
                  {formatCurrency(branchStats?.monthSales || 0)}
                </p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="shopping_bag" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">عدد العمليات</p>
                </div>
                <p className="text-3xl font-bold text-success font-numbers">{branchStats?.monthTransactions || totalTransactions}</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="trending_up" size={20} className="text-on-surface" />
                  <p className="text-sm text-on-surface">متوسط العملية</p>
                </div>
                <p className="text-xl font-bold text-on-surface font-numbers">
                  {formatCurrency(averageTransaction)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Sales Chart */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-on-surface">تقرير المبيعات</h2>
              <p className="text-sm text-on-surface-variant">أداء الفرع خلال الفترة المحددة</p>
            </div>
            <div className="flex gap-2">
              <Chip selected={periodFilter === 'week'}
                onClick={() => setPeriodFilter('week')}>
                أسبوع
              </Chip>
              <Chip selected={periodFilter === 'month'}
                onClick={() => setPeriodFilter('month')}>
                شهر
              </Chip>
              <Chip selected={periodFilter === 'year'}
                onClick={() => setPeriodFilter('year')}>
                سنة
              </Chip>
            </div>
          </div>

          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={chart.grid} />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip cursor={chart.barCursor}
                  formatter={(value) => formatCurrency(Number(value))}
                  contentStyle={chart.tooltip}
                />
                <Bar dataKey="amount" fill={chart.primary} radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6 pt-6 border-t border-outline-variant">
            <div className="text-center p-4 bg-success-container rounded-np-md">
              <p className="text-sm text-on-surface-variant mb-1">إجمالي المبيعات</p>
              <p className="text-2xl font-bold text-success font-numbers">
                {formatCurrency(totalSales)}
              </p>
            </div>
            <div className="text-center p-4 bg-error-container rounded-np-md">
              <p className="text-sm text-on-surface-variant mb-1">إجمالي الاسترجاعات</p>
              <p className="text-2xl font-bold text-error font-numbers">
                {formatCurrency(totalRefunds)}
              </p>
            </div>
            <div className="text-center p-4 bg-surface-container rounded-np-md">
              <p className="text-sm text-on-surface-variant mb-1">صافي المبيعات</p>
              <p className="text-2xl font-bold text-primary font-numbers">
                {formatCurrency(totalSales - totalRefunds)}
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Top Performers */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
            <div className="p-6 border-b border-outline-variant">
              <h2 className="text-xl font-bold text-on-surface">أفضل الموظفين</h2>
              <p className="text-sm text-on-surface-variant">الموظفون الأكثر مبيعاً هذا الشهر</p>
            </div>
            <div className="p-6">
              {employeesWithSales.length === 0 ? (
                <div className="text-center py-8">
                  <Icon name="group" size={48} className="mx-auto text-outline mb-3" />
                  <p className="text-on-surface-variant">لا يوجد موظفين في هذا الفرع</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {employeesWithSales
                    .sort((a, b) => (b.totalSales || 0) - (a.totalSales || 0))
                    .slice(0, 5)
                    .map((emp, index) => (
                      <div
                        key={emp.id}
                        className="flex items-center gap-4 p-3 bg-surface-container-low rounded-np-md hover:bg-surface-container-low transition-colors"
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 font-bold ${
                          index === 0 ? 'bg-primary text-on-primary' :
                          index === 1 ? 'bg-success text-on-success' :
                          index === 2 ? 'bg-ink-surface text-on-ink-surface' :
                          'bg-surface-container-highest text-on-surface'
                        }`}>
                          {index + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-on-surface truncate">{emp.name}</p>
                          <p className="text-sm text-on-surface-variant font-numbers">
                            {emp.transactionsCount || 0} عملية
                          </p>
                        </div>
                        <div className="text-end">
                          <p className="font-bold text-success font-numbers">
                            {formatCurrency(emp.totalSales || 0)}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>

          {/* Quick Stats */}
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
            <div className="p-6 border-b border-outline-variant">
              <h2 className="text-xl font-bold text-on-surface">إحصائيات سريعة</h2>
              <p className="text-sm text-on-surface-variant">ملخص أداء الفرع</p>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-surface-container-low rounded-full flex items-center justify-center">
                    <Icon name="calendar_today" size={20} className="text-primary" />
                  </div>
                  <div>
                    <p className="font-medium text-on-surface">عدد أيام العمل</p>
                    <p className="text-sm text-on-surface-variant">هذا الشهر</p>
                  </div>
                </div>
                <p className="text-2xl font-bold text-primary font-numbers">20</p>
              </div>

              <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-surface-container-low rounded-full flex items-center justify-center">
                    <Icon name="attach_money" size={20} className="text-success" />
                  </div>
                  <div>
                    <p className="font-medium text-on-surface">متوسط المبيعات اليومية</p>
                    <p className="text-sm text-on-surface-variant">هذا الشهر</p>
                  </div>
                </div>
                <p className="text-xl font-bold text-success font-numbers">
                  {formatCurrency((branchStats?.monthSales || 0) / 20)}
                </p>
              </div>

              <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-surface-container-low rounded-full flex items-center justify-center">
                    <Icon name="trending_up" size={20} className="text-success" />
                  </div>
                  <div>
                    <p className="font-medium text-on-surface">النمو مقارنة بالشهر الماضي</p>
                    <p className="text-sm text-on-surface-variant">معدل التحسن</p>
                  </div>
                </div>
                <p className="text-2xl font-bold text-success font-numbers">+12%</p>
              </div>

              {topEmployee && (
                <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-primary rounded-full flex items-center justify-center">
                      <Icon name="person" size={20} className="text-on-ink-surface" />
                    </div>
                    <div>
                      <p className="font-medium text-on-surface">موظف الشهر</p>
                      <p className="text-sm text-on-surface-variant">{topEmployee.name}</p>
                    </div>
                  </div>
                  <p className="text-xl font-bold text-primary font-numbers">
                    {formatCurrency(topEmployee.totalSales || 0)}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Employees List */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mb-6">
          <div className="px-6 py-4 border-b border-outline-variant flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-on-surface">قائمة الموظفين</h2>
              <p className="text-sm text-on-surface-variant">
                <span className="font-bold font-numbers">{employeesWithSales.length}</span> موظف
              </p>
            </div>
            <Link to="/employees">
              <Button variant="outline" size="sm">
                عرض الكل
              </Button>
            </Link>
          </div>

          {employeesWithSales.length === 0 ? (
            <div className="text-center py-16">
              <Icon name="group" size={64} className="mx-auto text-outline mb-4" />
              <h3 className="text-xl font-bold text-on-surface mb-2">لا يوجد موظفين</h3>
              <p className="text-on-surface-variant mb-6">لم يتم تعيين موظفين لهذا الفرع بعد</p>
              <Link to="/employees">
                <Button>إضافة موظف</Button>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-outline-variant">
              {employeesWithSales.map((employee) => (
                <div key={employee.id} className="p-6 flex items-center justify-between hover:bg-surface-container-low transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-surface-container-low rounded-full flex items-center justify-center">
                      <span className="text-primary font-bold text-lg">
                        {employee.name.charAt(0)}
                      </span>
                    </div>
                    <div>
                      <p className="font-bold text-on-surface">{employee.name}</p>
                      <p className="text-sm text-on-surface-variant">
                        {employee.role === 'admin' ? 'مدير' :
                         employee.role === 'manager' ? 'مشرف' :
                         employee.role === 'cashier' ? 'كاشير' :
                         employee.role === 'accountant' ? 'محاسب' : employee.role}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-end">
                      <p className="text-sm text-on-surface-variant">العمليات</p>
                      <p className="font-bold text-on-surface font-numbers">
                        {employee.transactionsCount || 0}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-sm text-on-surface-variant">المبيعات</p>
                      <p className="font-bold text-success font-numbers">
                        {formatCurrency(employee.totalSales || 0)}
                      </p>
                    </div>
                    <Link to={`/employees/${employee.id}`}>
                      <Button variant="outline" size="sm" leftIcon={<Icon name="keyboard_arrow_right" size={16} />}>
                        التفاصيل
                      </Button>
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Transactions */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant">
            <h2 className="text-xl font-bold text-on-surface">العمليات الأخيرة</h2>
            <p className="text-sm text-on-surface-variant">
              آخر <span className="font-bold font-numbers">{Math.min(branchTransactions.length, 10)}</span> عملية
            </p>
          </div>

          {branchTransactions.length === 0 ? (
            <div className="text-center py-16">
              <Icon name="shopping_bag" size={64} className="mx-auto text-outline mb-4" />
              <h3 className="text-xl font-bold text-on-surface mb-2">لا توجد عمليات</h3>
              <p className="text-on-surface-variant">لم يتم تسجيل أي عمليات في هذا الفرع بعد</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">رقم العملية</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">العميل</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الموظف</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">النوع</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">التاريخ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {branchTransactions.slice(0, 10).map((transaction) => {
                    const { date, time } = formatDateTime(transaction.createdAt);

                    return (
                      <tr key={transaction.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-6 py-4">
                          <span className="font-mono text-sm text-on-surface">{transaction.id}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div>
                            <p className="font-medium text-on-surface">{transaction.customerName}</p>
                            <p className="text-sm text-on-surface-variant font-numbers"><bdi>{transaction.customerPhone}</bdi></p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-on-surface">{transaction.employeeName || '-'}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-np-xs text-xs font-medium ${
                            transaction.type === 'payment' ? 'bg-success-container text-success' : 'bg-error-container text-error'
                          }`}>
                            {transaction.type === 'payment' ? 'دفع' : 'استرجاع'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`font-bold font-numbers ${
                            transaction.type === 'payment' ? 'text-success' : 'text-error'
                          }`}>
                            {formatCurrency(transaction.amount)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm">
                            <p className="text-on-surface">{date}</p>
                            <p className="text-on-surface-variant font-numbers">{time}</p>
                          </div>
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

      {/* Edit Name Modal */}
      {isEditNameOpen && (
        <Dialog open onClose={() => setIsEditNameOpen(false)} title="تعديل اسم الفرع" size="md" dismissible={false} footer={<>              <Button fullWidth onClick={async () => {
                if (editName && editName !== branch.name) {
                  try {
                    const updated = await branchesService.update(branch.id, { name: editName });
                    // Keep the resolved manager name (the API does not return it)
                    setBranch({ ...updated, managerName: updated.managerName || branch.managerName });
                    showToast('success', 'تم تحديث اسم الفرع بنجاح');
                  } catch {
                    showToast('error', 'فشل في تحديث اسم الفرع');
                  }
                }
                setIsEditNameOpen(false);
              }} disabled={!editName.trim()}>
                حفظ
              </Button>
              <Button variant="outline" fullWidth onClick={() => setIsEditNameOpen(false)}>
                إلغاء
              </Button>
        </>}>
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 mb-4"
              placeholder="اسم الفرع"
            />
        </Dialog>
      )}
    </>
  );
}
