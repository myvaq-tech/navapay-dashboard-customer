import { useState, useEffect } from 'react';

import Button from '@/react-app/components/Button';
import CreateBulkTransferModal, { NewBulkTransfer } from '@/react-app/components/CreateBulkTransferModal';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { payrollService, employeesService, getErrorMessage, BulkTransfer, BulkTransferStats } from '../services';
import type { BulkTransferStatus } from '../services/payroll.service';
import { useToast } from '@/react-app/contexts/ToastContext';
import { Link, useNavigate } from 'react-router';
import { Icon } from '@/react-app/components/ui/Icon';

export default function Payroll() {
  const { isEnterprise } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [bulkTransfers, setBulkTransfers] = useState<BulkTransfer[]>([]);
  const [stats, setStats] = useState<BulkTransferStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Failed list request (message) / failed stats request: error state with retry and "—" instead of empty results and zeros
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statsFailed, setStatsFailed] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'payroll' | 'suppliers' | 'refunds' | 'other'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BulkTransferStatus>('all');
  // أسماء الموظفين لعرض createdBy (الخادم يُرجع معرّف الموظف أو null عند إنشاء المالك)
  const [employeeNames, setEmployeeNames] = useState<Record<string, string>>({});

  const fetchBulkTransfers = async () => {
    if (!isEnterprise) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setLoadError(null);
    setStatsFailed(false);
    try {
      // الخادم يفلتر حسب الحالة فقط؛ النوع والبحث يُطبّقان على القائمة المحمّلة أدناه
      // الإحصائيات قسم ثانوي: فشلها يُظهر "—" في البطاقات ولا يُخفي القائمة
      const [transfersResult, statsResult] = await Promise.allSettled([
        payrollService.list({
          limit: 100,
          status: statusFilter === 'all' ? undefined : statusFilter,
        }),
        payrollService.getStats()
      ]);
      if (transfersResult.status === 'rejected') {
        throw transfersResult.reason;
      }
      setBulkTransfers(transfersResult.value.data || []);
      if (statsResult.status === 'fulfilled') {
        setStats(statsResult.value);
      } else {
        console.error('Failed to fetch bulk transfer stats:', statsResult.reason);
        setStats(null);
        setStatsFailed(true);
      }
    } catch (error) {
      console.error('Failed to fetch bulk transfers:', error);
      // حالة خطأ مع إعادة المحاولة بدل قائمة فارغة وأصفار (مثلاً رسالة 403 من الخادم)
      setBulkTransfers([]);
      setStats(null);
      setStatsFailed(true);
      setLoadError(getErrorMessage(error, 'فشل في تحميل الدفعات الجماعية'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchBulkTransfers();
  }, [isEnterprise, statusFilter]);

  useEffect(() => {
    if (!isEnterprise) return;
    employeesService.list()
      .then((response) => setEmployeeNames(Object.fromEntries((response.data || []).map(e => [e.id, e.name]))))
      .catch(() => { /* نعرض المعرّف كما هو */ });
  }, [isEnterprise]);

  const getCreatorName = (createdBy?: string | null) =>
    !createdBy ? 'المالك' : employeeNames[createdBy] || createdBy;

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

  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      await payrollService.downloadTemplate(typeFilter === 'all' ? 'payroll' : typeFilter);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل تنزيل النموذج'), 6000);
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleCreateTransfer = async (transferData: NewBulkTransfer) => {
    try {
      const created = await payrollService.create({
        name: transferData.name,
        type: transferData.type,
        source: transferData.source,
        recipients: transferData.recipients,
      });
      showToast('success', `تم إنشاء الدفعة الجماعية كمسودة (${transferData.recipients.length} مستلم)`);
      // نفتح الدفعة مباشرة لمراجعتها وتعديلها قبل الاعتماد
      navigate(`/payroll/${created.id}`);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنشاء الدفعة الجماعية'), 6000);
      // نُعيد الخطأ كي تبقى النافذة مفتوحة ولا تُفقد البيانات المُدخلة
      throw error;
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
            نظام الرواتب والدفعات الجماعية متاح فقط في الباقة Enterprise. قم بالترقية للاستفادة من هذه الميزة.
          </p>
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-8">
            <h3 className="font-bold text-on-surface mb-4">ما الذي ستحصل عليه؟</h3>
            <ul className="text-start space-y-3 text-on-surface">
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>إرسال رواتب الموظفين دفعة واحدة</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>دفع الموردين والمقاولين بسهولة</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>معالجة استرجاعات متعددة في آن واحد</span>
              </li>
              <li className="flex items-start gap-3">
                <span className="text-success text-xl">✓</span>
                <span>تتبع حالة كل دفعة وتقارير مفصلة</span>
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

  // الحالة مفلترة من الخادم؛ النوع والبحث (رقم الدفعة أو الاسم) هنا
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const filteredTransfers = bulkTransfers.filter(t =>
    (typeFilter === 'all' || t.type === typeFilter) &&
    (!normalizedSearch ||
      t.id.toLowerCase().includes(normalizedSearch) ||
      (t.name || '').toLowerCase().includes(normalizedSearch)));

  // Get stats from API response or calculate from local data
  const totalTransfers = stats?.totalTransfers ?? bulkTransfers.length;
  const completedTransfers = stats?.completedTransfers ?? bulkTransfers.filter(t => t.status === 'completed').length;
  const totalAmount = stats?.totalAmount ?? bulkTransfers
    .filter(t => t.status === 'completed')
    .reduce((sum, t) => sum + t.totalAmount, 0);
  const totalRecipients = stats?.totalRecipients ?? bulkTransfers
    .filter(t => t.status === 'completed')
    .reduce((sum, t) => sum + t.recipientsCount, 0);

  const getTypeBadge = (type: BulkTransfer['type']) => {
    const badges = {
      payroll: { text: 'رواتب', class: 'bg-surface-container text-primary' },
      suppliers: { text: 'موردين', class: 'bg-success-container text-success' },
      refunds: { text: 'استرجاعات', class: 'bg-pending-container text-on-pending-container' },
      other: { text: 'أخرى', class: 'bg-surface-container text-on-surface' }
    };
    return badges[type];
  };

  const getStatusBadge = (status: BulkTransfer['status']) => {
    const badges = {
      draft: { text: 'مسودة', class: 'bg-surface-container text-on-surface', icon: null },
      // الموافقة تنقل الدفعة إلى pending بانتظار التنفيذ
      pending: { text: 'بانتظار التنفيذ', class: 'bg-pending-container text-pending', icon: <Icon name="error" size={14} /> },
      processing: { text: 'قيد المعالجة', class: 'bg-surface-container text-primary', icon: null },
      completed: { text: 'مكتملة', class: 'bg-success-container text-success', icon: <Icon name="check_circle" size={14} /> },
      partially_failed: { text: 'مكتملة جزئياً', class: 'bg-error-container text-error', icon: <Icon name="error" size={14} /> },
      failed: { text: 'فاشلة', class: 'bg-error-container text-error', icon: <Icon name="error" size={14} /> }
    };
    return badges[status];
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
                <h1 className="text-3xl font-bold text-on-surface">الرواتب والدفعات الجماعية</h1>
                <p className="text-on-surface-variant">إدارة دفعات الموظفين والموردين</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                leftIcon={<Icon name="download" size={20} />}
                onClick={handleDownloadTemplate}
                isLoading={isDownloadingTemplate}
                disabled={isDownloadingTemplate}
              >
                نموذج Excel
              </Button>
              <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsCreateModalOpen(true)}>
                دفعة جديدة
              </Button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="group" size={20} className="text-primary" />
                <p className="text-sm text-on-surface">إجمالي الدفعات</p>
              </div>
              <p className="text-3xl font-bold text-primary font-numbers">{statsFailed ? '—' : totalTransfers}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="check_circle" size={20} className="text-success" />
                <p className="text-sm text-on-surface">الدفعات المكتملة</p>
              </div>
              <p className="text-3xl font-bold text-success font-numbers">{statsFailed ? '—' : completedTransfers}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="attach_money" size={20} className="text-success" />
                <p className="text-sm text-on-surface">إجمالي المبالغ</p>
              </div>
              <p className="text-2xl font-bold text-success font-numbers">{statsFailed ? '—' : formatCurrency(totalAmount)}</p>
            </div>

            <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
              <div className="flex items-center gap-2 mb-2">
                <Icon name="trending_up" size={20} className="text-on-surface" />
                <p className="text-sm text-on-surface">عدد المستلمين</p>
              </div>
              <p className="text-3xl font-bold text-on-surface font-numbers">{statsFailed ? '—' : totalRecipients}</p>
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
                placeholder="ابحث برقم الدفعة أو الاسم..."
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>

            {/* Type Filter */}
            <div>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                <option value="all">كل الأنواع</option>
                <option value="payroll">رواتب</option>
                <option value="suppliers">موردين</option>
                <option value="refunds">استرجاعات</option>
                <option value="other">أخرى</option>
              </select>
            </div>

            {/* Status Filter */}
            <div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              >
                <option value="all">كل الحالات</option>
                <option value="completed">مكتملة</option>
                <option value="processing">قيد المعالجة</option>
                <option value="pending">قيد الانتظار</option>
                <option value="draft">مسودة</option>
                <option value="partially_failed">مكتملة جزئياً</option>
                <option value="failed">فاشلة</option>
              </select>
            </div>
          </div>
        </div>

        {/* Transfers List */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          {isLoading ? (
            <SkeletonTable rows={8} />
          ) : loadError ? (
            <EmptyState
              icon="error"
              title="تعذّر تحميل الدفعات الجماعية"
              description={loadError}
              actionLabel="إعادة المحاولة"
              onAction={fetchBulkTransfers}
            />
          ) : filteredTransfers.length === 0 ? (
            <div className="text-center py-16">
              <Icon name="group" size={64} className="mx-auto text-outline mb-4" />
              <h3 className="text-xl font-bold text-on-surface mb-2">
                {searchQuery ? 'لا توجد نتائج' : 'لا توجد دفعات جماعية بعد'}
              </h3>
              <p className="text-on-surface-variant mb-6">
                {searchQuery ? 'جرب البحث بكلمات مختلفة' : 'ابدأ بإنشاء دفعتك الأولى'}
              </p>
              {!searchQuery && (
                <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setIsCreateModalOpen(true)}>
                  دفعة جديدة
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">رقم الدفعة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">اسم الدفعة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">النوع</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المستلمون</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ الإجمالي</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الحالة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">التاريخ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredTransfers.map((transfer) => {
                    const typeBadge = getTypeBadge(transfer.type);
                    const statusBadge = getStatusBadge(transfer.status);

                    return (
                      <tr key={transfer.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-6 py-4">
                          <span className="font-mono text-sm text-on-surface">{transfer.id}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div>
                            <p className="font-bold text-on-surface">
                              {transfer.name}
                              {transfer.source === 'import' && (
                                <span className="ms-2 inline-flex items-center gap-1 rounded-np-xs bg-surface-container px-2 py-0.5 text-xs font-medium text-on-surface-variant">
                                  <Icon name="upload_file" size={12} />
                                  مستوردة
                                </span>
                              )}
                            </p>
                            <p className="text-sm text-on-surface-variant">بواسطة {getCreatorName(transfer.createdBy)}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-3 py-1 rounded-np-xs text-xs font-medium ${typeBadge.class}`}>
                            {typeBadge.text}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-on-surface font-numbers">{transfer.recipientsCount}</p>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-bold text-on-surface font-numbers">
                            {formatCurrency(transfer.totalAmount)}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-np-xs text-xs font-medium ${statusBadge.class}`}>
                            {statusBadge.icon}
                            {statusBadge.text}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <p className="text-sm text-on-surface-variant">{formatDate(transfer.createdAt)}</p>
                        </td>
                        <td className="px-6 py-4">
                          <Link
                            to={`/payroll/${transfer.id}`}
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

      {/* Create Bulk Transfer Modal */}
      <CreateBulkTransferModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateTransfer}
      />
    </>
  );
}
