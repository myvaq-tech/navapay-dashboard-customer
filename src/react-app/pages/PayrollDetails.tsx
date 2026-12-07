import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router';

import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { payrollService, employeesService, getErrorMessage, BulkTransferDetails, BulkTransferRecipient } from '../services';
import { useToast } from '@/react-app/contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';

export default function PayrollDetails() {
  const { id } = useParams<{ id: string }>();
  const { showToast } = useToast();
  const [transfer, setTransfer] = useState<BulkTransferDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // اسم منشئ الدفعة: createdBy معرّف موظف، أو null عند إنشائها من حساب المالك
  const [employeeNames, setEmployeeNames] = useState<Record<string, string>>({});

  useEffect(() => {
    employeesService.list()
      .then((response) => setEmployeeNames(Object.fromEntries((response.data || []).map(e => [e.id, e.name]))))
      .catch(() => { /* نعرض المعرّف كما هو */ });
  }, []);

  useEffect(() => {
    const fetchTransferDetails = async () => {
      if (!id) return;
      setIsLoading(true);
      try {
        const data = await payrollService.getById(id);
        setTransfer(data);
      } catch (error) {
        console.error('Failed to fetch transfer details:', error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchTransferDetails();
  }, [id]);

  const handleRetryFailed = async () => {
    if (!id) return;
    try {
      await payrollService.retryFailed(id);
      showToast('success', 'تمت إعادة جدولة التحويلات الفاشلة');
      // Refresh the data
      const data = await payrollService.getById(id);
      setTransfer(data);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إعادة المحاولة'), 6000);
    }
  };

  if (isLoading) {
    return (
      <>
        <div className="py-6">
          <SkeletonTable rows={8} />
        </div>
      </>
    );
  }

  if (!transfer) {
    return (
      <>
        <div className="text-center py-16">
          <h2 className="text-2xl font-bold text-on-surface mb-2">الدفعة غير موجودة</h2>
          <p className="text-on-surface-variant mb-6">لم يتم العثور على هذه الدفعة الجماعية</p>
          <Link to="/payroll">
            <Button>العودة للدفعات الجماعية</Button>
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

  const formatDateTime = (dateString: string) => {
    return new Date(dateString).toLocaleString('ar-SY-u-nu-latn', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const recipients = transfer.recipients || [];

  const getTypeBadge = (type: BulkTransferDetails['type']) => {
    const badges = {
      payroll: { text: 'رواتب', class: 'bg-surface-container text-primary' },
      suppliers: { text: 'موردين', class: 'bg-success-container text-success' },
      refunds: { text: 'استرجاعات', class: 'bg-pending-container text-on-pending-container' },
      other: { text: 'أخرى', class: 'bg-surface-container text-on-surface' }
    };
    return badges[type];
  };

  const getStatusBadge = (status: BulkTransferDetails['status']) => {
    const badges = {
      draft: { text: 'مسودة', class: 'bg-surface-container text-on-surface', icon: null },
      // الموافقة تنقل الدفعة إلى pending بانتظار التنفيذ
      pending: { text: 'بانتظار التنفيذ', class: 'bg-pending-container text-pending', icon: <Icon name="error" size={16} /> },
      approved: { text: 'تمت الموافقة', class: 'bg-info-container text-info', icon: <Icon name="check_circle" size={16} /> },
      processing: { text: 'قيد المعالجة', class: 'bg-surface-container text-primary', icon: null },
      completed: { text: 'مكتملة', class: 'bg-success-container text-success', icon: <Icon name="check_circle" size={16} /> },
      partial_failed: { text: 'مكتملة جزئياً', class: 'bg-error-container text-error', icon: <Icon name="error" size={16} /> },
      failed: { text: 'فاشلة', class: 'bg-error-container text-error', icon: <Icon name="cancel" size={16} /> }
    };
    return badges[status];
  };

  const getRecipientStatusBadge = (status: BulkTransferRecipient['status']) => {
    const badges = {
      completed: { text: 'مكتملة', class: 'bg-success-container text-success', icon: <Icon name="check_circle" size={14} /> },
      pending: { text: 'قيد الانتظار', class: 'bg-pending-container text-pending', icon: <Icon name="error" size={14} /> },
      failed: { text: 'فاشلة', class: 'bg-error-container text-error', icon: <Icon name="cancel" size={14} /> }
    };
    return badges[status];
  };

  const typeBadge = getTypeBadge(transfer.type);
  const statusBadge = getStatusBadge(transfer.status);

  // Calculate stats
  const completedCount = recipients.filter(r => r.status === 'completed').length;
  const failedCount = recipients.filter(r => r.status === 'failed').length;
  const pendingCount = recipients.filter(r => r.status === 'pending').length;
  const successRate = recipients.length > 0 ? Math.round((completedCount / recipients.length) * 100) : 0;
  // الخادم يسمح بإعادة المحاولة فقط للدفعات بحالة failed أو partially_failed
  const canRetry = transfer.status === 'failed' || transfer.status === 'partial_failed';
  const creatorName = !transfer.createdBy ? 'المالك' : employeeNames[transfer.createdBy] || transfer.createdBy;

  return (
    <>
      <BackButton to="/payroll" label="الدفعات الجماعية" />
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="mb-6">

          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6">
            <div className="flex items-start justify-between mb-6">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h1 className="text-3xl font-bold text-on-surface">{transfer.name}</h1>
                  <span className={`inline-flex items-center px-3 py-1 rounded-np-xs text-xs font-medium ${typeBadge.class}`}>
                    {typeBadge.text}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-on-surface-variant mb-3">
                  <span className="font-mono text-sm">{transfer.id}</span>
                  <div className="flex items-center gap-2">
                    <Icon name="calendar_today" size={16} />
                    <span>{formatDate(transfer.createdAt)}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Icon name="person" size={16} />
                    <span>بواسطة {creatorName}</span>
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium ${statusBadge.class}`}>
                  {statusBadge.icon}
                  {statusBadge.text}
                </span>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" leftIcon={<Icon name="download" size={20} />} onClick={() => window.print()}>
                  طباعة
                </Button>
                {canRetry && (
                  <Button leftIcon={<Icon name="refresh" size={20} />} onClick={handleRetryFailed}>
                    إعادة المحاولة
                  </Button>
                )}
              </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="group" size={20} className="text-primary" />
                  <p className="text-sm text-on-surface">إجمالي المستلمين</p>
                </div>
                <p className="text-3xl font-bold text-primary font-numbers">{recipients.length}</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-success/20">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="check_circle" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">المكتملة</p>
                </div>
                <p className="text-3xl font-bold text-success font-numbers">{completedCount}</p>
                <p className="text-sm text-success mt-1">نسبة النجاح: {successRate}%</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="attach_money" size={20} className="text-success" />
                  <p className="text-sm text-on-surface">المبلغ الإجمالي</p>
                </div>
                <p className="text-2xl font-bold text-success font-numbers">{formatCurrency(transfer.totalAmount)}</p>
              </div>

              <div className="bg-surface-container-low rounded-np-md p-4 border border-outline-variant">
                <div className="flex items-center gap-2 mb-2">
                  <Icon name="attach_money" size={20} className="text-on-surface" />
                  <p className="text-sm text-on-surface">متوسط المبلغ</p>
                </div>
                <p className="text-xl font-bold text-on-surface font-numbers">
                  {formatCurrency(recipients.length > 0 ? transfer.totalAmount / recipients.length : 0)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Status Summary */}
        {(failedCount > 0 || pendingCount > 0) && (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
            <h2 className="text-lg font-bold text-on-surface mb-4">ملخص الحالة</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {pendingCount > 0 && (
                <div className="flex items-center gap-3 p-4 bg-pending-container rounded-np-md border border-pending/30">
                  <Icon name="error" size={24} className="text-pending flex-shrink-0" />
                  <div>
                    <p className="font-bold text-on-surface font-numbers">{pendingCount} دفعة</p>
                    <p className="text-sm text-on-surface-variant">قيد الانتظار</p>
                  </div>
                </div>
              )}
              {failedCount > 0 && (
                <div className="flex items-center gap-3 p-4 bg-error-container rounded-np-md border border-error/20">
                  <Icon name="cancel" size={24} className="text-error flex-shrink-0" />
                  <div>
                    <p className="font-bold text-on-surface font-numbers">{failedCount} دفعة</p>
                    <p className="text-sm text-on-surface-variant">فاشلة - تحتاج إعادة محاولة</p>
                  </div>
                </div>
              )}
              {completedCount > 0 && (
                <div className="flex items-center gap-3 p-4 bg-success-container rounded-np-md border border-success/20">
                  <Icon name="check_circle" size={24} className="text-success flex-shrink-0" />
                  <div>
                    <p className="font-bold text-on-surface font-numbers">{completedCount} دفعة</p>
                    <p className="text-sm text-on-surface-variant">مكتملة بنجاح</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Recipients List */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          <div className="px-6 py-4 border-b border-outline-variant">
            <h2 className="text-xl font-bold text-on-surface">قائمة المستلمين</h2>
            <p className="text-sm text-on-surface-variant">
              عرض <span className="font-bold font-numbers">{recipients.length}</span> مستلم
            </p>
          </div>

          {recipients.length === 0 ? (
            <div className="text-center py-16">
              <Icon name="group" size={64} className="mx-auto text-outline mb-4" />
              <h3 className="text-xl font-bold text-on-surface mb-2">لا يوجد مستلمين</h3>
              <p className="text-on-surface-variant">لم يتم إضافة أي مستلمين لهذه الدفعة</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">#</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الاسم</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">رقم الجوال</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الحالة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">وقت المعالجة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {recipients.map((recipient, index) => {
                    const badge = getRecipientStatusBadge(recipient.status);

                    return (
                      <tr key={recipient.id} className="hover:bg-surface-container-low transition-colors">
                        <td className="px-6 py-4">
                          <span className="text-on-surface-variant font-numbers">{index + 1}</span>
                        </td>
                        <td className="px-6 py-4">
                          <p className="font-bold text-on-surface">{recipient.name}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-numbers text-on-surface"><bdi>{recipient.phone}</bdi></span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-bold text-on-surface font-numbers">
                            {formatCurrency(recipient.amount)}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-np-xs text-xs font-medium ${badge.class}`}>
                            {badge.icon}
                            {badge.text}
                          </span>
                          {recipient.failureReason && (
                            <p className="text-xs text-error mt-1">{recipient.failureReason}</p>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          {recipient.processedAt ? (
                            <span className="text-sm text-on-surface-variant font-numbers">
                              {formatDateTime(recipient.processedAt)}
                            </span>
                          ) : (
                            <span className="text-sm text-on-surface-variant">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Summary Footer */}
        <div className="mt-6 bg-surface-container-low rounded-np-md p-6 border border-outline-variant">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-bold text-on-surface mb-3">معلومات الدفعة</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">رقم الدفعة:</span>
                  <span className="font-mono font-medium text-on-surface">{transfer.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">تاريخ الإنشاء:</span>
                  <span className="font-medium text-on-surface">{formatDate(transfer.createdAt)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">أنشئت بواسطة:</span>
                  <span className="font-medium text-on-surface">{creatorName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">نوع الدفعة:</span>
                  <span className="font-medium text-on-surface">{typeBadge.text}</span>
                </div>
              </div>
            </div>
            <div>
              <h3 className="font-bold text-on-surface mb-3">الملخص المالي</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">عدد المستلمين:</span>
                  <span className="font-bold text-on-surface font-numbers">{recipients.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">المبلغ الإجمالي:</span>
                  <span className="font-bold text-on-surface font-numbers">{formatCurrency(transfer.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-on-surface-variant">متوسط المبلغ:</span>
                  <span className="font-bold text-on-surface font-numbers">
                    {formatCurrency(recipients.length > 0 ? transfer.totalAmount / recipients.length : 0)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-outline-variant">
                  <span className="text-on-surface font-bold">نسبة النجاح:</span>
                  <span className="font-bold text-success font-numbers">{successRate}%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
