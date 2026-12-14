import { useState, useEffect } from 'react';
import SectionTabs from '@/react-app/components/SectionTabs';
import { getCustomerSectionTabs } from '@/react-app/navigation/sectionTabs';

import Button from '@/react-app/components/Button';
import AddEmployeeModal from '@/react-app/components/AddEmployeeModal';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { employeesService, branchesService, Employee, CreateEmployeeDto, getErrorMessage } from '../services';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router';
import { Icon } from '@/react-app/components/ui/Icon';

export default function Employees() {
  const { isEnterprise } = useAuth();
  const { showToast } = useToast();
  // Branch id -> name (the employees API returns branchId only)
  const [branchNames, setBranchNames] = useState<Record<string, string>>({});
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'manager' | 'cashier' | 'accountant'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('ar-SY-u-nu-latn', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Load employees
  useEffect(() => {
    const loadEmployees = async () => {
      if (!isEnterprise) {
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setLoadError(null);
      try {
        const params: { role?: string; branchId?: string } = {};
        if (roleFilter !== 'all') params.role = roleFilter;

        // Branch names are cosmetic: a failed branches request must not hide the employees list
        const [response, branches] = await Promise.allSettled([
          employeesService.list(params),
          branchesService.list(),
        ]);
        if (response.status === 'rejected') {
          throw response.reason;
        }
        const names = branches.status === 'fulfilled'
          ? Object.fromEntries(branches.value.map(b => [b.id, b.name]))
          : {};
        setBranchNames(names);
        setEmployees((response.value.data ?? []).map(e => ({
          ...e,
          branchName: e.branchName || (e.branchId ? names[e.branchId] : undefined),
        })));
      } catch (error) {
        console.error('Failed to load employees:', error);
        // Error state (with retry), e.g. a 403 plan message from the backend, instead of an empty list
        setEmployees([]);
        setLoadError(getErrorMessage(error, 'فشل في تحميل الموظفين'));
      } finally {
        setIsLoading(false);
      }
    };

    loadEmployees();
  }, [isEnterprise, roleFilter, reloadKey]);

  const handleAddEmployee = async (employeeData: {
    name: string;
    phone: string;
    email: string;
    role: 'admin' | 'manager' | 'cashier' | 'accountant';
    branch: string;
    pin: string;
  }) => {
    try {
      const createData: CreateEmployeeDto = {
        name: employeeData.name,
        phone: employeeData.phone,
        email: employeeData.email || undefined,
        role: employeeData.role,
        pinCode: employeeData.pin,
        permissions: [],
        branchId: employeeData.branch || undefined
      };

      const newEmployee = await employeesService.create(createData);
      setEmployees([
        { ...newEmployee, branchName: newEmployee.branchName || (newEmployee.branchId ? branchNames[newEmployee.branchId] : undefined) },
        ...employees,
      ]);
      setIsAddModalOpen(false);
      showToast('success', 'تمت إضافة الموظف بنجاح');
      return true;
    } catch (error) {
      console.error('Failed to create employee:', error);
      showToast('error', getErrorMessage(error, 'فشل في إضافة الموظف'));
      return false;
    }
  };

  if (!isEnterprise) {
    return (
      <>
        <div className="max-w-2xl mx-auto text-center py-16">
          <div className="w-20 h-20 bg-ink-surface rounded-full flex items-center justify-center mx-auto mb-6">
            <Icon name="workspace_premium" size={40} className="text-on-ink-surface" />
          </div>
          <h2 className="text-3xl font-bold text-on-surface mb-4">ميزة مخصصة للباقة Enterprise</h2>
          <p className="text-lg text-on-surface-variant mb-8">
            إدارة الموظفين والفروع متاحة فقط في الباقة Enterprise. قم بالترقية للاستفادة من هذه الميزة.
          </p>
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-8">
            <h3 className="font-bold text-on-surface mb-4">ما الذي ستحصل عليه؟</h3>
            <ul className="text-start space-y-3 text-on-surface">
              <li className="flex items-start gap-3">
                <Icon name="check" size={24} className="text-success shrink-0" />
                <span>إضافة موظفين غير محدودين مع صلاحيات مخصصة</span>
              </li>
              <li className="flex items-start gap-3">
                <Icon name="check" size={24} className="text-success shrink-0" />
                <span>إدارة فروع متعددة وتتبع أداء كل فرع</span>
              </li>
              <li className="flex items-start gap-3">
                <Icon name="check" size={24} className="text-success shrink-0" />
                <span>تقارير تفصيلية لأداء الموظفين والفروع</span>
              </li>
              <li className="flex items-start gap-3">
                <Icon name="check" size={24} className="text-success shrink-0" />
                <span>نظام رواتب متكامل ودفعات جماعية</span>
              </li>
            </ul>
          </div>
          <Button size="lg" disabled>
            الترقية للباقة Enterprise (قريباً)
          </Button>
        </div>
      </>
    );
  }

  // Filter employees
  const filteredEmployees = employees.filter(employee => {
    const isActive = employee.isActive;
    if (statusFilter === 'active' && !isActive) return false;
    if (statusFilter === 'suspended' && isActive) return false;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        employee.name.toLowerCase().includes(query) ||
        employee.phone.includes(query) ||
        (employee.email && employee.email.toLowerCase().includes(query)) ||
        (employee.branchName && employee.branchName.toLowerCase().includes(query))
      );
    }

    return true;
  });

  // Calculate stats
  const totalEmployees = employees.length;
  const activeEmployees = employees.filter(e => e.isActive).length;
  // Per-employee sales are not tracked by the backend (payments are not linked to employees),
  // so the sales / top employee cards show "غير متاح حالياً" instead of a zero or the first employee

  const getRoleBadge = (role: Employee['role']) => {
    const badges: Record<string, { text: string; class: string }> = {
      owner: { text: 'مالك', class: 'bg-surface-container text-on-surface-variant' },
      admin: { text: 'مدير', class: 'bg-error-container text-error' },
      manager: { text: 'مشرف', class: 'bg-surface-container text-primary' },
      cashier: { text: 'كاشير', class: 'bg-success-container text-success' },
      accountant: { text: 'محاسب', class: 'bg-surface-container-high text-on-surface' }
    };
    return badges[role] || { text: role, class: 'bg-surface-container text-on-surface' };
  };

  const getStatusBadge = (isActive: boolean) => {
    return isActive
      ? { text: 'نشط', class: 'bg-success-container text-success' }
      : { text: 'معلق', class: 'bg-surface-container text-on-surface' };
  };

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
                <Icon name="group" size={28} className="text-on-ink-surface" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-on-surface">الموظفين</h1>
                <p className="text-on-surface-variant">إدارة وتتبع فريق العمل</p>
              </div>
            </div>
            <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsAddModalOpen(true)}>
              إضافة موظف
            </Button>
          </div>

          <SectionTabs tabs={getCustomerSectionTabs(isEnterprise)} label="أقسام العملاء" className="mb-6" />

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="group" size={20} className="text-primary" />
                <p className="text-sm text-on-surface">إجمالي الموظفين</p>
              </div>
              <p className="text-3xl font-bold text-primary font-numbers">{loadError ? '—' : totalEmployees}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="group" size={20} className="text-success" />
                <p className="text-sm text-on-surface">الموظفون النشطون</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">{loadError ? '—' : activeEmployees}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="attach_money" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي المبيعات</p>
              </div>
              <p className="text-lg font-bold text-on-surface-variant">غير متاح حالياً</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="trending_up" size={20} className="text-on-surface" />
                <p className="text-sm text-on-surface">أفضل موظف</p>
              </div>
              <p className="text-lg font-bold text-on-surface-variant">غير متاح حالياً</p>
              <p className="text-sm text-on-surface-variant">تتبع المبيعات لكل موظف غير مدعوم بعد</p>
            </div>
          </div>
        </div>

        {/* Filters and Search */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Search */}
            <div className="relative">
              <Icon name="search" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم، الجوال، أو الفرع..."
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>

            {/* Role Filter */}
            <div>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'all' | 'admin' | 'manager' | 'cashier' | 'accountant')}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                <option value="all">كل الصلاحيات</option>
                <option value="admin">مدير</option>
                <option value="manager">مشرف</option>
                <option value="cashier">كاشير</option>
                <option value="accountant">محاسب</option>
              </select>
            </div>

            {/* Status Filter */}
            <div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'suspended')}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                <option value="all">كل الحالات</option>
                <option value="active">نشط</option>
                <option value="suspended">معلق</option>
              </select>
            </div>
          </div>
        </div>

        {/* Employees List */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          {isLoading ? (
            <SkeletonTable rows={8} />
          ) : loadError ? (
            <EmptyState
              icon="error"
              title="تعذّر تحميل الموظفين"
              description={loadError}
              actionLabel="إعادة المحاولة"
              onAction={() => setReloadKey((k) => k + 1)}
            />
          ) : filteredEmployees.length === 0 ? (
<EmptyState
                icon={searchQuery ? 'search' : 'group'}
                title={searchQuery ? 'لا توجد نتائج' : 'لا يوجد موظفين بعد'}
                description={searchQuery ? 'جرب البحث بكلمات مختلفة' : 'ابدأ بإضافة موظفك الأول'}
                actionLabel={searchQuery ? undefined : 'إضافة موظف'}
                actionIcon="add"
                onAction={() => setIsAddModalOpen(true)}
              />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الموظف</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">معلومات الاتصال</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الصلاحية</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الفرع</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الإحصائيات</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">آخر دخول</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الحالة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredEmployees.map((employee) => {
                    const roleBadge = getRoleBadge(employee.role);
                    const statusBadge = getStatusBadge(employee.isActive);

                    return (
                      <tr key={employee.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-surface-container-low rounded-full flex items-center justify-center flex-shrink-0">
                              <span className="text-primary font-bold text-lg">
                                {employee.name.charAt(0)}
                              </span>
                            </div>
                            <div>
                              <p className="font-bold text-on-surface">{employee.name}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 text-sm text-on-surface">
                              <Icon name="call" size={14} />
                              <span className="font-numbers"><bdi>{employee.phone}</bdi></span>
                            </div>
                            {employee.email && (
                              <div className="flex items-center gap-2 text-sm text-on-surface-variant">
                                <Icon name="mail" size={14} />
                                <span>{employee.email}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-3 py-1 rounded-np-xs text-xs font-medium ${roleBadge.class}`}>
                            {roleBadge.text}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-on-surface">{employee.branchName || '-'}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm">
                            <p className="text-on-surface font-numbers">-</p>
                            <p className="text-on-surface-variant font-numbers">-</p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-on-surface-variant font-numbers">
                            {employee.lastLoginAt ? formatDateTime(employee.lastLoginAt) : '-'}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-np-xs text-xs font-medium ${statusBadge.class}`}>
                            {statusBadge.text}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <Link
                            to={`/employees/${employee.id}`}
                            className="inline-flex items-center gap-1 text-primary hover:text-primary font-medium transition-colors"
                          >
                            <span>التفاصيل</span>
                            <Icon name="keyboard_arrow_right" size={16} />
                          </Link>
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

      {/* Add Employee Modal */}
      <AddEmployeeModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onSubmit={handleAddEmployee}
      />
    </>
  );
}
