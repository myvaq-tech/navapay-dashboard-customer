import { useState, useEffect } from 'react';
import { ComingSoonBadge } from '@/react-app/components/ui/ComingSoon';
import ConfirmDialog from '@/react-app/components/ui/ConfirmDialog';
import IconBadge from '@/react-app/components/ui/IconBadge';
import { useBreadcrumbLabel } from '@/react-app/navigation/BreadcrumbContext';
import { useParams, Link } from 'react-router';

import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { useToast } from '@/react-app/contexts/ToastContext';
import { ApiError } from '@/react-app/services/api';
import { employeesService, branchesService, Employee, Transaction, EMPLOYEE_PERMISSIONS, getErrorMessage } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';

export default function EmployeeDetails() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [employee, setEmployee] = useState<Employee | null>(null);
  // Breadcrumb shows the name already loaded by this page (display only)
  useBreadcrumbLabel(employee?.name);
  // Suspending locks the employee out: confirm first (activating runs directly, as before)
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  // The backend does not link payments to employees (GET /merchant/transactions has no employee filter or field),
  // so there is nothing to load here: the stats and the activity log show "غير متاح حالياً".
  // Kept (always empty) so the activity table and its details dialog stay in place for when the backend adds the link.
  const employeeTransactions: Transaction[] = [];
  const [isLoading, setIsLoading] = useState(true);
  const [isEditPermissionsOpen, setIsEditPermissionsOpen] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [isEditNameOpen, setIsEditNameOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [isChangePinOpen, setIsChangePinOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  // Failed employee load (null for a real 404) and the retry trigger
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      if (!id) return;

      setIsLoading(true);
      setLoadError(null);
      try {
        const employeeData = await employeesService.getById(id);

        // The backend returns branchId only; resolve the branch name for the "الفرع" card
        let branchName = employeeData.branchName;
        if (!branchName && employeeData.branchId) {
          try {
            branchName = (await branchesService.getById(employeeData.branchId)).name;
          } catch {
            // Branch not reachable: keep "غير محدد"
          }
        }
        setEmployee({ ...employeeData, branchName });
      } catch (error) {
        console.error('Failed to fetch employee data:', error);
        setEmployee(null);
        // "غير موجود" only for a real 404; anything else is a load error with retry
        if (!(error instanceof ApiError && error.statusCode === 404)) {
          setLoadError(getErrorMessage(error, 'فشل في تحميل الموظف'));
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchData();
  }, [id, reloadKey]);

  if (isLoading) {
    return (
      <>
        <div className="py-6">
          <SkeletonTable rows={8} />
        </div>
      </>
    );
  }

  if (!employee && loadError) {
    return (
      <>
        <EmptyState
          icon="error"
          title="تعذّر تحميل الموظف"
          description={loadError}
          actionLabel="إعادة المحاولة"
          onAction={() => setReloadKey((k) => k + 1)}
        />
      </>
    );
  }

  if (!employee) {
    return (
      <>
        <div className="text-center py-16">
          <h2 className="text-2xl font-bold text-on-surface mb-2">الموظف غير موجود</h2>
          <p className="text-on-surface-variant mb-6">لم يتم العثور على هذا الموظف</p>
          <Link to="/employees">
            <Button>العودة للموظفين</Button>
          </Link>
        </div>
      </>
    );
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('ar-SY-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return {
      date: date.toLocaleDateString('ar-SY-u-nu-latn', { month: 'short', day: 'numeric' }),
      time: date.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' })
    };
  };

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
      ? { text: 'نشط', class: 'bg-success-container text-success', icon: <Icon name="check_circle" size={16} /> }
      : { text: 'معلق', class: 'bg-surface-container text-on-surface', icon: <Icon name="error" size={16} /> };
  };

  const roleBadge = getRoleBadge(employee.role);

  // Permission cards: use the employee's real permissions (GET /merchant/employees/:id) when present,
  // otherwise fall back to the role table
  const hasPermissionList = Array.isArray(employee.permissions) && employee.permissions.length > 0;
  const isGranted = (permission: string, roles: string[]) =>
    hasPermissionList
      ? employee.permissions.includes(permission)
      : employee.role === 'owner' || roles.includes(employee.role);
  const statusBadge = getStatusBadge(employee.isActive);

  // Unchanged suspend / activate request (only the suspend path is confirmed first)
  const toggleStatus = async () => {
    try {
      // POST /:id/suspend | /:id/activate (backend refuses to suspend the owner)
      const updated = employee.isActive
        ? await employeesService.suspend(employee.id)
        : await employeesService.activate(employee.id);
      setEmployee({ ...employee, ...updated, permissions: employee.permissions, branchName: employee.branchName });
      showToast('success', updated.isActive ? 'تم تفعيل الحساب' : 'تم تعليق الحساب');
    } catch (error) {
      console.error('Failed to toggle status:', error);
      showToast('error', getErrorMessage(error, employee.isActive ? 'فشل في تعليق الحساب' : 'فشل في تفعيل الحساب'));
    }
  };

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="mb-6">

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-start justify-between mb-6">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 bg-ink-surface rounded-full flex items-center justify-center flex-shrink-0">
                  <span className="text-on-ink-surface font-bold text-3xl">
                    {employee.name.charAt(0)}
                  </span>
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-on-surface mb-1">{employee.name}</h1>
                  <div className="flex flex-wrap items-center gap-4 text-on-surface-variant mb-2">
                    <div className="flex items-center gap-2">
                      <Icon name="call" size={16} />
                      <span className="font-numbers"><bdi>{employee.phone}</bdi></span>
                    </div>
                    {employee.email && (
                      <div className="flex items-center gap-2">
                        <Icon name="mail" size={16} />
                        <span>{employee.email}</span>
                      </div>
                    )}
                    {employee.lastLoginAt && (
                      <div className="flex items-center gap-2">
                        <Icon name="calendar_today" size={16} />
                        <span>آخر دخول: {formatDate(employee.lastLoginAt)}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-np-xs text-xs font-medium ${roleBadge.class}`}>
                      {roleBadge.text}
                    </span>
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-np-xs text-xs font-medium ${statusBadge.class}`}>
                      {statusBadge.icon}
                      {statusBadge.text}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" leftIcon={<Icon name="edit" size={20} />} onClick={() => {
                  setEditName(employee.name);
                  setIsEditNameOpen(true);
                }}>
                  تعديل البيانات
                </Button>
                <Button
                  variant={employee.isActive ? 'outline' : 'primary'}
                  // Suspend shows a closed lock, activate an open one
                  leftIcon={<Icon name={employee.isActive ? 'lock' : 'lock_open'} size={20} />}
                  onClick={() => (employee.isActive ? setConfirmSuspend(true) : toggleStatus())}
                >
                  {employee.isActive ? 'تعليق الحساب' : 'تفعيل الحساب'}
                </Button>
              </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="shopping_bag" size={20} className="text-primary" />
                  <p className="text-sm text-on-surface">عدد العمليات</p>
                </div>
                <p className="text-lg font-bold text-on-surface-variant">غير متاح حالياً</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="attach_money" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">إجمالي المبيعات</p>
                </div>
                <p className="text-lg font-bold text-on-surface-variant">غير متاح حالياً</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="attach_money" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">متوسط العملية</p>
                </div>
                <p className="text-lg font-bold text-on-surface-variant">غير متاح حالياً</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="shopping_bag" size={20} className="text-on-surface" />
                  <p className="text-sm text-on-surface">الفرع</p>
                </div>
                <p className="text-lg font-bold text-on-surface truncate">{employee.branchName || 'غير محدد'}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Permissions Section */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <Icon name="shield" size={24} className="text-primary" />
              <div>
                <h2 className="text-xl font-bold text-on-surface">الصلاحيات والأذونات</h2>
                <p className="text-sm text-on-surface-variant">إدارة ما يمكن للموظف الوصول إليه</p>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icon name="edit" size={18} />}
              onClick={() => setIsEditPermissionsOpen(true)}
            >
              تعديل الصلاحيات
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <PermissionCard
              title="معالجة المدفوعات"
              description="استقبال الدفعات من العملاء عبر NFC و QR"
              granted={isGranted(EMPLOYEE_PERMISSIONS.PAYMENTS_ACCEPT, ['cashier', 'manager', 'admin'])}
            />
            <PermissionCard
              title="إصدار الفواتير"
              description="إنشاء وتعديل فواتير البيع للعملاء"
              granted={isGranted(EMPLOYEE_PERMISSIONS.INVOICES_CREATE, ['cashier', 'manager', 'admin', 'accountant'])}
            />
            <PermissionCard
              title="معالجة الاسترجاعات"
              description="إجراء عمليات استرجاع الأموال للعملاء"
              granted={isGranted(EMPLOYEE_PERMISSIONS.PAYMENTS_REFUND, ['manager', 'admin'])}
            />
            <PermissionCard
              title="عرض التقارير"
              description="الوصول إلى تقارير المبيعات والإحصائيات"
              granted={isGranted(EMPLOYEE_PERMISSIONS.REPORTS_VIEW, ['manager', 'admin', 'accountant'])}
            />
            <PermissionCard
              title="إدارة الموظفين"
              description="إضافة وتعديل وحذف حسابات الموظفين"
              granted={isGranted(EMPLOYEE_PERMISSIONS.EMPLOYEES_MANAGE, ['admin'])}
            />
            <PermissionCard
              title="إدارة الفروع"
              description="إنشاء وتعديل معلومات الفروع"
              granted={isGranted(EMPLOYEE_PERMISSIONS.BRANCHES_MANAGE, ['admin'])}
            />
            <PermissionCard
              title="إدارة الإعدادات"
              description="تعديل إعدادات المتجر والحساب"
              granted={isGranted(EMPLOYEE_PERMISSIONS.SETTINGS_MANAGE, ['admin'])}
            />
            <PermissionCard
              title="الدفعات الجماعية"
              description="إنشاء دفعات جماعية للرواتب والموردين"
              granted={isGranted(EMPLOYEE_PERMISSIONS.BULK_CREATE, ['admin', 'accountant'])}
            />
          </div>
        </div>

        {/* Security Section */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center gap-3 mb-6">
            <Icon name="lock" size={24} className="text-primary" />
            <div>
              <h2 className="text-xl font-bold text-on-surface">الأمان والخصوصية</h2>
              <p className="text-sm text-on-surface-variant">إعدادات الأمان وتسجيل الدخول</p>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <div>
                <p className="font-medium text-on-surface">رقم PIN</p>
                <p className="text-sm text-on-surface-variant">يستخدم لتسجيل الدخول إلى نقطة البيع</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-lg text-on-surface">****</span>
                <Button variant="outline" size="sm" onClick={() => {
                  setNewPin('');
                  setIsChangePinOpen(true);
                }}>
                  تغيير
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <div>
                <p className="font-medium text-on-surface">كلمة المرور</p>
                <p className="text-sm text-on-surface-variant">لتسجيل الدخول إلى لوحة التحكم</p>
              </div>
              <div className="flex items-center gap-2">
                <ComingSoonBadge />
                <Button variant="outline" size="sm" disabled title="قريباً">
                  إعادة تعيين
                </Button>
              </div>
            </div>

            <div className="flex items-center justify-between p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <div>
                <p className="font-medium text-on-surface">المصادقة الثنائية</p>
                <p className="text-sm text-on-surface-variant">طبقة حماية إضافية للحساب</p>
              </div>
              <div className="flex items-center gap-2">
                <ComingSoonBadge />
                <Button variant="outline" size="sm" disabled title="قريباً">
                  تفعيل
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Activity History */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant">
            <h2 className="text-xl font-bold text-on-surface">سجل النشاط</h2>
            <p className="text-sm text-on-surface-variant">غير متاح حالياً</p>
          </div>

          {employeeTransactions.length === 0 ? (
            <div className="text-center py-16">
              <Icon name="shopping_bag" size={64} className="mx-auto text-outline mb-4" />
              <h3 className="text-xl font-bold text-on-surface-variant mb-2">غير متاح حالياً</h3>
              <p className="text-on-surface-variant">تتبع عمليات كل موظف غير مدعوم بعد، لذلك لا يمكن عرض سجل نشاط هذا الموظف</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">رقم العملية</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">العميل</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">النوع</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الطريقة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">التاريخ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {employeeTransactions.map((transaction) => {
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
                          <span className="flex items-center gap-2 text-sm text-on-surface">
                            {transaction.type === 'payment'
                              ? <IconBadge icon="arrow_downward" tone="incoming" size={32} />
                              : <IconBadge icon="undo" size={32} />}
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
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-np-xs text-xs font-medium bg-surface-container-low text-primary">
                            {transaction.method === 'nfc' ? 'NFC' : transaction.method === 'qr' ? 'QR' : 'جوال'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm">
                            <p className="text-on-surface">{date}</p>
                            <p className="text-on-surface-variant font-numbers">{time}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <Button
                            size="sm"
                            variant="outline"
                            leftIcon={<Icon name="visibility" size={16} />}
                            onClick={() => setSelectedTransaction(transaction)}
                          >
                            عرض
                          </Button>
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
        <Dialog open onClose={() => setIsEditNameOpen(false)} title="تعديل اسم الموظف" size="md" dismissible={false} footer={<>              <Button fullWidth onClick={async () => {
                if (editName && editName !== employee.name) {
                  try {
                    const updated = await employeesService.update(employee.id, { name: editName });
                    // PUT returns the employee without permissions / branch name: keep the ones already shown
                    setEmployee({ ...employee, ...updated, permissions: employee.permissions, branchName: employee.branchName });
                    showToast('success', 'تم تحديث اسم الموظف بنجاح');
                  } catch (error) {
                    showToast('error', getErrorMessage(error, 'فشل في تحديث اسم الموظف'), 6000);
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
              placeholder="اسم الموظف"
            />
        </Dialog>
      )}

      {/* Change PIN Modal */}
      {isChangePinOpen && (
        <Dialog open onClose={() => setIsChangePinOpen(false)} title="تغيير رقم PIN" size="md" dismissible={false} footer={<>              <Button fullWidth onClick={async () => {
                if (!/^\d{4,6}$/.test(newPin)) {
                  showToast('error', 'يجب أن يكون PIN مكوناً من 4 إلى 6 أرقام');
                  return;
                }
                try {
                  await employeesService.resetPin(employee.id, newPin);
                  showToast('success', 'تم تغيير رقم PIN بنجاح');
                  setIsChangePinOpen(false);
                } catch (error) {
                  showToast('error', getErrorMessage(error, 'فشل في تغيير رقم PIN'));
                }
              }} disabled={newPin.length < 4 || newPin.length > 6}>
                تغيير PIN
              </Button>
              <Button variant="outline" fullWidth onClick={() => setIsChangePinOpen(false)}>
                إلغاء
              </Button>
        </>}>
            <p className="text-sm text-on-surface-variant mb-3">أدخل رقم PIN الجديد (4 - 6 أرقام)</p>
            <input
              type="password"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 mb-4 text-center text-2xl font-mono"
              placeholder="----"
              maxLength={6}
              dir="ltr"
            />
        </Dialog>
      )}

      {/* Edit Permissions Modal */}
      {isEditPermissionsOpen && (
        <EditPermissionsModal
          employee={employee}
          onClose={() => setIsEditPermissionsOpen(false)}
          onSave={(updated) => setEmployee(updated)}
        />
      )}

      {/* Transaction Details Modal */}
      {selectedTransaction && (
        <TransactionDetailsModal
          transaction={selectedTransaction}
          onClose={() => setSelectedTransaction(null)}
        />
      )}

      <ConfirmDialog
        open={confirmSuspend}
        onClose={() => setConfirmSuspend(false)}
        title="تعليق الحساب"
        description={<>لن يتمكن <bdi>{employee.name}</bdi> من تسجيل الدخول أو تنفيذ عمليات حتى تفعيل الحساب من جديد.</>}
        confirmLabel="تعليق الحساب"
        cancelLabel="تراجع"
        onConfirm={toggleStatus}
      />
    </>
  );
}

function PermissionCard({ title, description, granted }: { title: string; description: string; granted: boolean }) {
  return (
    <div className={`p-4 rounded-np-md border-2 transition-all ${
      granted
        ? 'bg-success-container border-success/30'
        : 'bg-surface-container-low border-outline-variant'
    }`}>
      <div className="flex items-start gap-3">
        <div className={`w-5 h-5 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 ${
          granted ? 'bg-success text-on-success' : 'bg-surface-container-highest text-on-surface-variant'
        }`}>
          {granted ? <Icon name="check_circle" size={14} /> : <Icon name="close" size={14} />}
        </div>
        <div>
          <p className="font-medium text-on-surface mb-1">{title}</p>
          <p className="text-sm text-on-surface-variant">{description}</p>
        </div>
      </div>
    </div>
  );
}

function EditPermissionsModal({ employee, onClose, onSave }: { employee: Employee; onClose: () => void; onSave: (updated: Employee) => void }) {
  const { showToast } = useToast();
  const [selectedRole, setSelectedRole] = useState(employee.role);
  const [isSaving, setIsSaving] = useState(false);

  const roles = [
    {
      value: 'admin',
      label: 'مدير',
      description: 'صلاحيات كاملة لإدارة المتجر والموظفين',
      color: 'red'
    },
    {
      value: 'manager',
      label: 'مشرف',
      description: 'إدارة العمليات اليومية والتقارير',
      color: 'primary'
    },
    {
      value: 'cashier',
      label: 'كاشير',
      description: 'معالجة المدفوعات وإصدار الفواتير فقط',
      color: 'accent'
    },
    {
      value: 'accountant',
      label: 'محاسب',
      description: 'الوصول إلى التقارير المالية والدفعات',
      color: 'secondary'
    }
  ];

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const updated = await employeesService.update(employee.id, { role: selectedRole });
      // Re-read the employee so the permission cards reflect the stored permissions (PUT returns none)
      let fresh: Employee = { ...employee, ...updated, permissions: employee.permissions };
      try {
        fresh = await employeesService.getById(employee.id);
      } catch {
        // Keep the PUT result
      }
      onSave({ ...fresh, branchName: employee.branchName });
      showToast('success', 'تم تحديث الدور بنجاح');
      onClose();
    } catch (error) {
      console.error('Failed to update role:', error);
      showToast('error', getErrorMessage(error, 'فشل في تحديث الدور'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title="تعديل الصلاحيات" description={<>{employee.name}</>} size="lg" dismissible={false} footer={<>          <Button variant="outline" onClick={onClose} fullWidth disabled={isSaving}>
            إلغاء
          </Button>
          <Button fullWidth onClick={handleSave} disabled={isSaving}>
            {isSaving ? <Icon name="progress_activity" className="animate-spin" size={20} /> : 'حفظ التغييرات'}
          </Button>
        </>}>
        <div className="space-y-3 mb-6">
          {roles.map((role) => (
            <button
              key={role.value}
              type="button"
              onClick={() => setSelectedRole(role.value as Employee['role'])}
              aria-pressed={selectedRole === role.value}
              className={`press w-full p-4 rounded-np-md border-2 text-start transition-colors ${
                selectedRole === role.value
                  ? 'border-on-surface bg-surface-container'
                  : 'border-outline-variant hover:bg-surface-container-low'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-1 ${
                  selectedRole === role.value
                    ? 'border-primary bg-primary'
                    : 'border-outline'
                }`}>
                  {selectedRole === role.value && (
                    <div className="w-2 h-2 bg-on-primary rounded-full" />
                  )}
                </div>
                <div className="flex-1">
                  <p className="font-bold text-on-surface mb-1">{role.label}</p>
                  <p className="text-sm text-on-surface-variant">{role.description}</p>
                </div>
              </div>
            </button>
          ))}
        </div>
    </Dialog>
  );
}

function TransactionDetailsModal({ transaction, onClose }: { transaction: Transaction; onClose: () => void }) {
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('ar-SY-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <Dialog open onClose={onClose} title="تفاصيل العملية" description={<bdi>{transaction.id}</bdi>} size="lg" dismissible={false}>
        <div className="space-y-4">
          {/* Amount */}
          <div className="bg-surface-container-low rounded-np-md p-6 text-center border border-outline-variant">
            <p className="text-sm text-on-surface-variant mb-2">المبلغ</p>
            <p className={`text-4xl font-bold font-numbers ${
              transaction.type === 'payment' ? 'text-success' : 'text-error'
            }`}>
              {formatCurrency(transaction.amount)}
            </p>
          </div>

          {/* Details Grid */}
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">اسم العميل</p>
              <p className="font-medium text-on-surface">{transaction.customerName}</p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">رقم الجوال</p>
              <p className="font-medium text-on-surface font-numbers"><bdi>{transaction.customerPhone}</bdi></p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">طريقة الدفع</p>
              <p className="font-medium text-on-surface">
                {transaction.method === 'nfc' ? 'NFC - تقريب الجوال' :
                 transaction.method === 'qr' ? 'QR - مسح الرمز' :
                 'رقم الجوال'}
              </p>
            </div>
            <div className="p-4 bg-surface-container-low rounded-np-md border border-outline-variant">
              <p className="text-sm text-on-surface-variant mb-1">التاريخ والوقت</p>
              <p className="font-medium text-on-surface text-sm">{formatDateTime(transaction.createdAt)}</p>
            </div>
          </div>

          <Button variant="outline" fullWidth onClick={onClose}>
            إغلاق
          </Button>
        </div>
    </Dialog>
  );
}
