import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router';

import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonTable } from '@/react-app/components/LoadingSpinner';
import { ApiError } from '@/react-app/services/api';
import { payrollService, employeesService, reportsService, getErrorMessage, BulkTransferDetails, BulkTransferRecipient } from '../services';
import { useToast } from '@/react-app/contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';
import Input from '@/react-app/components/Input';
import BulkAdjustDialog, { AppliedAdjustment } from '@/react-app/components/BulkAdjustDialog';
import { isBulkConflict } from '../services/payroll.service';
import { duplicatePhones, formatSyrianMobile, normalizeSyrianMobile, parseWholeAmount, recipientError } from '../utils/bulkPayroll';

type RowDraft = { name: string; phone: string; amount: string };

type ActionKey = 'approve' | 'execute' | 'delete' | 'retry' | 'export-csv' | 'export-json';

// تحديث الحالة تلقائياً أثناء processing: كل 3 ثوانٍ، ويتوقف بعد هذا العدد من الإخفاقات المتتالية
const POLL_INTERVAL_MS = 3000;
const POLL_MAX_FAILURES = 3;

export default function PayrollDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [transfer, setTransfer] = useState<BulkTransferDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // فشل التحميل الأولي (null عند 404 حقيقي) + زر إعادة المحاولة
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // إجراء قيد التنفيذ (يعطّل بقية الأزرار) + نافذة التأكيد (execute / delete فقط)
  const [busyAction, setBusyAction] = useState<ActionKey | null>(null);
  const [confirmAction, setConfirmAction] = useState<'execute' | 'delete' | null>(null);
  const busy = busyAction !== null;
  // اسم منشئ الدفعة: createdBy معرّف موظف، أو null عند إنشائها من حساب المالك
  const [employeeNames, setEmployeeNames] = useState<Record<string, string>>({});
  // Draft editing: per-row edit / add / delete, selection for bulk adjustment, undo of the last adjustment
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rowDraft, setRowDraft] = useState<RowDraft>({ name: '', phone: '', amount: '' });
  const [rowError, setRowError] = useState<string | null>(null);
  const [isSavingRow, setIsSavingRow] = useState(false);
  const [deleteItemId, setDeleteItemId] = useState<string | null>(null);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [lastAdjustment, setLastAdjustment] = useState<AppliedAdjustment | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);

  useEffect(() => {
    employeesService.list()
      .then((response) => setEmployeeNames(Object.fromEntries((response.data || []).map(e => [e.id, e.name]))))
      .catch(() => { /* نعرض المعرّف كما هو */ });
  }, []);

  useEffect(() => {
    const fetchTransferDetails = async () => {
      if (!id) return;
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await payrollService.getById(id);
        setTransfer(data);
      } catch (error) {
        console.error('Failed to fetch transfer details:', error);
        setTransfer(null);
        // "غير موجودة" only for a real 404; anything else is a load error with retry
        if (!(error instanceof ApiError && error.statusCode === 404)) {
          setLoadError(getErrorMessage(error, 'فشل في تحميل الدفعة'));
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchTransferDetails();
  }, [id, reloadKey]);

  // إعادة جلب الدفعة بعد أي إجراء؛ الفشل هنا صامت (نُبقي آخر حالة معروضة)
  const syncTransfer = useCallback(async () => {
    if (!id) return;
    try {
      setTransfer(await payrollService.getById(id));
    } catch {
      /* نُبقي الحالة المعروضة */
    }
  }, [id]);

  // 409: الدفعة عُدّلت من مكان آخر أو لم تعد مسودة → نعيد التحميل ونلغي التعديل الجاري
  const handleConflict = useCallback(async () => {
    showToast('warning', 'تم تعديل الدفعة من مكان آخر أو تغيّرت حالتها، تم تحديث البيانات', 6000);
    setEditingId(null);
    setLastAdjustment(null);
    await syncTransfer();
  }, [showToast, syncTransfer]);

  const startEdit = (recipient: BulkTransferRecipient | null) => {
    setRowError(null);
    if (recipient) {
      setEditingId(recipient.id);
      setRowDraft({ name: recipient.name, phone: formatSyrianMobile(recipient.phone), amount: String(recipient.amount) });
    } else {
      setEditingId('new');
      setRowDraft({ name: '', phone: '', amount: '' });
    }
  };

  const saveRow = async () => {
    if (!id || !transfer || editingId === null) return;
    const error = recipientError(rowDraft);
    if (error) {
      setRowError(error);
      return;
    }
    const patch = { name: rowDraft.name.trim(), phone: normalizeSyrianMobile(rowDraft.phone)!, amount: parseWholeAmount(rowDraft.amount)! };
    setIsSavingRow(true);
    try {
      if (editingId === 'new') {
        await payrollService.addItems(id, [patch], transfer.version);
        showToast('success', 'تمت إضافة المستلم');
      } else {
        await payrollService.updateItem(id, editingId, patch, transfer.version ?? 1);
        showToast('success', 'تم حفظ التعديل');
      }
      setEditingId(null);
      setLastAdjustment(null);
      await syncTransfer();
    } catch (error) {
      if (isBulkConflict(error)) await handleConflict();
      else setRowError(getErrorMessage(error, 'فشل حفظ المستلم'));
    } finally {
      setIsSavingRow(false);
    }
  };

  const confirmDeleteItem = async () => {
    if (!id || !transfer || !deleteItemId) return;
    setIsSavingRow(true);
    try {
      await payrollService.removeItem(id, deleteItemId, transfer.version);
      showToast('success', 'تم حذف المستلم');
      setSelectedIds((prev) => { const next = new Set(prev); next.delete(deleteItemId); return next; });
      setLastAdjustment(null);
      await syncTransfer();
    } catch (error) {
      if (isBulkConflict(error)) await handleConflict();
      else showToast('error', getErrorMessage(error, 'فشل حذف المستلم'), 6000);
    } finally {
      setDeleteItemId(null);
      setIsSavingRow(false);
    }
  };

  // التراجع: نعيد المبالغ السابقة كما هي (المبالغ ذات الكسور القديمة لا يمكن استرجاعها: التراجع معطّل عندها)
  const handleUndo = async () => {
    if (!id || !transfer || !lastAdjustment) return;
    setIsUndoing(true);
    try {
      await payrollService.setAmounts(id, lastAdjustment.previous, transfer.version ?? 1);
      showToast('success', 'تم التراجع عن التعديل الجماعي');
      setLastAdjustment(null);
      await syncTransfer();
    } catch (error) {
      if (isBulkConflict(error)) await handleConflict();
      else showToast('error', getErrorMessage(error, 'فشل التراجع'), 6000);
    } finally {
      setIsUndoing(false);
    }
  };

  // التنفيذ غير متزامن: نتابع الحالة كل 3 ثوانٍ ما دامت processing فقط
  const isProcessing = transfer?.status === 'processing';
  useEffect(() => {
    if (!id || !isProcessing) return;
    let cancelled = false;
    let inFlight = false; // لا طلبات متداخلة
    let failures = 0;

    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const data = await payrollService.getById(id);
        if (!cancelled) {
          setTransfer(data);
          failures = 0;
        }
      } catch {
        // فشل الخلفية صامت؛ بعد عدة إخفاقات متتالية نوقف المتابعة وننبّه مرة واحدة
        failures += 1;
        if (failures >= POLL_MAX_FAILURES && !cancelled) {
          clearInterval(timer);
          showToast('warning', 'تعذّر تحديث حالة الدفعة تلقائياً، حدّث الصفحة لمعرفة آخر حالة', 6000);
        }
      } finally {
        inFlight = false;
      }
    };

    const timer = setInterval(tick, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [id, isProcessing, showToast]);

  const handleRetryFailed = async () => {
    if (!id || busy) return;
    setBusyAction('retry');
    try {
      await payrollService.retryFailed(id);
      showToast('success', 'تمت إعادة جدولة التحويلات الفاشلة');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إعادة المحاولة'), 6000);
    } finally {
      await syncTransfer();
      setBusyAction(null);
    }
  };

  // draft (بها بنود) → pending
  const handleApprove = async () => {
    if (!id || busy) return;
    setBusyAction('approve');
    try {
      await payrollService.approve(id);
      showToast('success', 'تم اعتماد الدفعة وهي الآن بانتظار التنفيذ');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في اعتماد الدفعة'), 6000);
    } finally {
      // نعيد المزامنة حتى عند الفشل لأن نتيجة الطلب قد تكون غير معروفة
      await syncTransfer();
      setBusyAction(null);
    }
  };

  // pending (بها بنود) → processing؛ يُستدعى بعد نافذة التأكيد فقط
  const handleExecute = async () => {
    if (!id || busy) return;
    setBusyAction('execute');
    try {
      await payrollService.execute(id);
      showToast('success', 'بدأ تنفيذ الدفعة، سيتم تحديث الحالة تلقائياً');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في تنفيذ الدفعة'), 6000);
    } finally {
      await syncTransfer();
      setConfirmAction(null);
      setBusyAction(null);
    }
  };

  // حذف المسودة ثم العودة لقائمة الدفعات
  const handleDelete = async () => {
    if (!id || busy) return;
    setBusyAction('delete');
    try {
      await payrollService.cancel(id);
      showToast('success', 'تم حذف الدفعة');
      navigate('/payroll');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في حذف الدفعة'), 6000);
      await syncTransfer();
      setConfirmAction(null);
      setBusyAction(null);
    }
  };

  // GET /merchant/bulk-transfers/:id/export (JSON؛ ملف CSV يُولَّد في الواجهة)
  const handleExport = async (format: 'csv' | 'json') => {
    if (!id || busy) return;
    setBusyAction(format === 'csv' ? 'export-csv' : 'export-json');
    try {
      const { data, filename } = await payrollService.export(id, format);
      reportsService.downloadFile(data, filename, format);
      showToast('success', 'تم تصدير الدفعة');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في تصدير الدفعة'), 6000);
    } finally {
      setBusyAction(null);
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

  if (!transfer && loadError) {
    return (
      <>
        <EmptyState
          icon="error"
          title="تعذّر تحميل الدفعة"
          description={loadError}
          actionLabel="إعادة المحاولة"
          onAction={() => setReloadKey((k) => k + 1)}
        />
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
      processing: { text: 'قيد المعالجة', class: 'bg-surface-container text-primary', icon: null },
      completed: { text: 'مكتملة', class: 'bg-success-container text-success', icon: <Icon name="check_circle" size={16} /> },
      partially_failed: { text: 'مكتملة جزئياً', class: 'bg-error-container text-error', icon: <Icon name="error" size={16} /> },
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
  const canRetry = transfer.status === 'failed' || transfer.status === 'partially_failed';
  // approve: draft بها بنود؛ execute: pending بها بنود؛ delete: draft فقط (الخادم يرفض غير ذلك بـ 400)
  const hasItems = recipients.length > 0;
  const canApprove = transfer.status === 'draft' && hasItems;
  const canExecute = transfer.status === 'pending' && hasItems;
  const canDelete = transfer.status === 'draft';
  // تعديل المستلمين والمبالغ مسموح للمسودة فقط (الخادم يرفض غير ذلك بـ 409)
  const isEditable = transfer.status === 'draft';
  const duplicates = duplicatePhones(recipients.map(r => r.phone));
  const allSelected = recipients.length > 0 && recipients.every(r => selectedIds.has(r.id));
  const toggleSelected = (itemId: string) =>
    setSelectedIds((prev) => { const next = new Set(prev); if (next.has(itemId)) next.delete(itemId); else next.add(itemId); return next; });
  const undoBlocked = lastAdjustment?.previous.some(p => !Number.isInteger(p.amount)) ?? false;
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
              <div className="flex flex-wrap justify-end gap-2">
                {isEditable && hasItems && (
                  <Button variant="outline" leftIcon={<Icon name="tune" size={20} />} onClick={() => setIsAdjustOpen(true)} disabled={busy || isSavingRow}>
                    تعديل جماعي للمبالغ
                  </Button>
                )}
                {canApprove && (
                  <Button leftIcon={<Icon name="check_circle" size={20} />} onClick={handleApprove} isLoading={busyAction === 'approve'} disabled={busy}>
                    اعتماد
                  </Button>
                )}
                {canExecute && (
                  <Button leftIcon={<Icon name="play_arrow" size={20} />} onClick={() => setConfirmAction('execute')} disabled={busy}>
                    تنفيذ
                  </Button>
                )}
                {canRetry && (
                  <Button leftIcon={<Icon name="refresh" size={20} />} onClick={handleRetryFailed} isLoading={busyAction === 'retry'} disabled={busy}>
                    إعادة المحاولة
                  </Button>
                )}
                <Button variant="outline" leftIcon={<Icon name="download" size={20} />} onClick={() => handleExport('csv')} isLoading={busyAction === 'export-csv'} disabled={busy}>
                  تصدير CSV
                </Button>
                <Button variant="outline" leftIcon={<Icon name="download" size={20} />} onClick={() => handleExport('json')} isLoading={busyAction === 'export-json'} disabled={busy}>
                  تصدير JSON
                </Button>
                {canDelete && (
                  <Button variant="danger" leftIcon={<Icon name="delete" size={20} />} onClick={() => setConfirmAction('delete')} disabled={busy}>
                    حذف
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
          <div className="px-6 py-4 border-b border-outline-variant flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-on-surface">
                قائمة المستلمين
                {transfer.source === 'import' && (
                  <span className="ms-2 inline-flex items-center gap-1 rounded-np-xs bg-surface-container px-2 py-0.5 text-xs font-medium text-on-surface-variant align-middle">
                    <Icon name="upload_file" size={12} />
                    مستوردة من ملف
                  </span>
                )}
              </h2>
              <p className="text-sm text-on-surface-variant">
                عرض <span className="font-bold font-numbers">{recipients.length}</span> مستلم
                {isEditable && selectedIds.size > 0 && <> · محدد <span className="font-bold font-numbers">{selectedIds.size}</span></>}
                {duplicates.size > 0 && <span className="text-on-pending-container"> · <span className="font-numbers">{duplicates.size}</span> رقم مكرر</span>}
              </p>
            </div>
            {isEditable && (
              <Button size="sm" variant="outline" leftIcon={<Icon name="add" size={18} />} onClick={() => startEdit(null)} disabled={editingId !== null || isSavingRow}>
                إضافة مستلم
              </Button>
            )}
          </div>
          {!isEditable && transfer.status !== 'draft' && (
            <p className="px-6 py-2 text-xs text-on-surface-variant border-b border-outline-variant">
              لا يمكن تعديل المستلمين أو المبالغ بعد اعتماد الدفعة.
            </p>
          )}
          {isEditable && lastAdjustment && (
            <div className="px-6 py-3 border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-on-surface">
                تم تطبيق: {lastAdjustment.description}
                {undoBlocked && <span className="block text-xs text-on-surface-variant">لا يمكن التراجع تلقائياً لأن المبالغ السابقة تحتوي كسوراً.</span>}
              </p>
              <div className="flex gap-2">
                {!undoBlocked && (
                  <Button size="sm" variant="outline" leftIcon={<Icon name="undo" size={18} />} onClick={handleUndo} isLoading={isUndoing} disabled={isUndoing}>
                    تراجع
                  </Button>
                )}
                <Button size="sm" variant="ghost" onClick={() => setLastAdjustment(null)} disabled={isUndoing}>إخفاء</Button>
              </div>
            </div>
          )}

          {recipients.length === 0 && editingId !== 'new' ? (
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
                    {isEditable && (
                      <th className="ps-6 py-4 text-start">
                        <input
                          type="checkbox"
                          aria-label="تحديد الكل"
                          checked={allSelected}
                          onChange={() => setSelectedIds(allSelected ? new Set() : new Set(recipients.map(r => r.id)))}
                        />
                      </th>
                    )}
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">#</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الاسم</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">رقم الجوال</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">المبلغ</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">الحالة</th>
                    <th className="px-6 py-4 text-start text-xs font-medium text-on-surface-variant uppercase">وقت المعالجة</th>
                    {isEditable && <th className="px-6 py-4"><span className="sr-only">إجراءات</span></th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {recipients.map((recipient, index) => {
                    const badge = getRecipientStatusBadge(recipient.status);
                    const isEditing = isEditable && editingId === recipient.id;
                    const duplicate = duplicates.has(normalizeSyrianMobile(recipient.phone) ?? recipient.phone);

                    return (
                      <tr key={recipient.id} className="hover:bg-surface-container-low transition-colors align-top">
                        {isEditable && (
                          <td className="ps-6 py-4">
                            <input
                              type="checkbox"
                              aria-label={`تحديد ${recipient.name}`}
                              checked={selectedIds.has(recipient.id)}
                              onChange={() => toggleSelected(recipient.id)}
                            />
                          </td>
                        )}
                        <td className="px-6 py-4">
                          <span className="text-on-surface-variant font-numbers">{index + 1}</span>
                        </td>
                        {isEditing ? (
                          <>
                            <td className="px-6 py-3">
                              <Input aria-label="الاسم" value={rowDraft.name} onChange={(e) => setRowDraft({ ...rowDraft, name: e.target.value })} />
                              {rowError && <p className="text-xs text-error mt-1">{rowError}</p>}
                            </td>
                            <td className="px-6 py-3">
                              <Input aria-label="رقم الجوال" dir="ltr" inputMode="tel" className="font-numbers" value={rowDraft.phone} onChange={(e) => setRowDraft({ ...rowDraft, phone: e.target.value })} />
                            </td>
                            <td className="px-6 py-3">
                              <Input aria-label="المبلغ (ل.س)" dir="ltr" inputMode="numeric" className="font-numbers" value={rowDraft.amount} onChange={(e) => setRowDraft({ ...rowDraft, amount: e.target.value })} />
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-6 py-4">
                              <p className="font-bold text-on-surface">{recipient.name}</p>
                              {isEditable && duplicate && (
                                <span className="mt-1 inline-flex items-center gap-1 text-xs text-on-pending-container">
                                  <Icon name="warning" size={14} /> رقم مكرر
                                </span>
                              )}
                            </td>
                            <td className="px-6 py-4">
                              <span className="font-numbers text-on-surface"><bdi>{recipient.phone}</bdi></span>
                            </td>
                            <td className="px-6 py-4">
                              <span className="font-bold text-on-surface font-numbers">
                                {formatCurrency(recipient.amount)}
                              </span>
                            </td>
                          </>
                        )}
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
                        {isEditable && (
                          <td className="px-4 py-3 whitespace-nowrap">
                            {isEditing ? (
                              <>
                                <button type="button" aria-label="حفظ" onClick={saveRow} disabled={isSavingRow} className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-success hover:bg-success-container disabled:opacity-38">
                                  <Icon name="check" size={20} />
                                </button>
                                <button type="button" aria-label="إلغاء" onClick={() => setEditingId(null)} disabled={isSavingRow} className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container disabled:opacity-38">
                                  <Icon name="close" size={20} />
                                </button>
                              </>
                            ) : (
                              <>
                                <button type="button" aria-label={`تعديل ${recipient.name}`} onClick={() => startEdit(recipient)} disabled={editingId !== null || isSavingRow} className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container disabled:opacity-38">
                                  <Icon name="edit" size={20} />
                                </button>
                                <button type="button" aria-label={`حذف ${recipient.name}`} onClick={() => setDeleteItemId(recipient.id)} disabled={editingId !== null || isSavingRow} className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-error hover:bg-error-container disabled:opacity-38">
                                  <Icon name="delete" size={20} />
                                </button>
                              </>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {isEditable && editingId === 'new' && (
                    <tr className="bg-surface-container-low align-top">
                      <td className="ps-6 py-4" />
                      <td className="px-6 py-4 text-on-surface-variant">جديد</td>
                      <td className="px-6 py-3">
                        <Input aria-label="الاسم" value={rowDraft.name} onChange={(e) => setRowDraft({ ...rowDraft, name: e.target.value })} placeholder="الاسم" autoFocus />
                        {rowError && <p className="text-xs text-error mt-1">{rowError}</p>}
                      </td>
                      <td className="px-6 py-3">
                        <Input aria-label="رقم الجوال" dir="ltr" inputMode="tel" className="font-numbers" placeholder="09xxxxxxxx" value={rowDraft.phone} onChange={(e) => setRowDraft({ ...rowDraft, phone: e.target.value })} />
                      </td>
                      <td className="px-6 py-3">
                        <Input aria-label="المبلغ (ل.س)" dir="ltr" inputMode="numeric" className="font-numbers" placeholder="0" value={rowDraft.amount} onChange={(e) => setRowDraft({ ...rowDraft, amount: e.target.value })} />
                      </td>
                      <td className="px-6 py-4" />
                      <td className="px-6 py-4" />
                      <td className="px-4 py-3 whitespace-nowrap">
                        <button type="button" aria-label="حفظ" onClick={saveRow} disabled={isSavingRow} className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-success hover:bg-success-container disabled:opacity-38">
                          <Icon name="check" size={20} />
                        </button>
                        <button type="button" aria-label="إلغاء" onClick={() => setEditingId(null)} disabled={isSavingRow} className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container disabled:opacity-38">
                          <Icon name="close" size={20} />
                        </button>
                      </td>
                    </tr>
                  )}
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

      {/* تأكيد التنفيذ / الحذف (approve بلا تأكيد) */}
      <Dialog
        open={confirmAction !== null}
        onClose={() => { if (!busy) setConfirmAction(null); }}
        title={confirmAction === 'execute' ? 'تأكيد تنفيذ الدفعة' : 'تأكيد حذف الدفعة'}
        size="md"
        dismissible={!busy}
        hideClose={busy}
        footer={<>
          <Button variant="outline" fullWidth onClick={() => setConfirmAction(null)} disabled={busy}>
            إلغاء
          </Button>
          <Button
            fullWidth
            variant={confirmAction === 'delete' ? 'danger' : 'primary'}
            onClick={confirmAction === 'execute' ? handleExecute : handleDelete}
            isLoading={busy}
          >
            {confirmAction === 'execute' ? 'تأكيد التنفيذ' : 'تأكيد الحذف'}
          </Button>
        </>}
      >
        <div className="space-y-4 mb-2">
          <div className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-on-surface-variant">اسم الدفعة:</span>
              <span className="font-bold text-on-surface">{transfer.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">عدد المستلمين:</span>
              <span className="font-bold text-on-surface font-numbers">{recipients.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-on-surface-variant">المبلغ الإجمالي:</span>
              <span className="font-bold text-on-surface font-numbers">{formatCurrency(transfer.totalAmount)}</span>
            </div>
          </div>
          {confirmAction === 'execute' ? (
            <div className="flex items-start gap-3 p-4 bg-pending-container rounded-np-md">
              <Icon name="warning" size={20} className="text-pending flex-shrink-0 mt-0.5" />
              <p className="text-sm text-on-surface">
                سيتم تحويل أموال حقيقية إلى {recipients.length} مستلم بإجمالي {formatCurrency(transfer.totalAmount)}. لا يمكن التراجع عن التحويلات بعد بدء التنفيذ.
              </p>
            </div>
          ) : (
            <p className="text-sm text-on-surface-variant">سيتم حذف هذه المسودة نهائياً ولا يمكن استرجاعها.</p>
          )}
        </div>
      </Dialog>

      {/* تأكيد حذف مستلم من المسودة */}
      <Dialog
        open={deleteItemId !== null}
        onClose={() => { if (!isSavingRow) setDeleteItemId(null); }}
        title="حذف المستلم"
        size="sm"
        dismissible={!isSavingRow}
        footer={<>
          <Button variant="outline" fullWidth onClick={() => setDeleteItemId(null)} disabled={isSavingRow}>إلغاء</Button>
          <Button variant="danger" fullWidth onClick={confirmDeleteItem} isLoading={isSavingRow}>تأكيد الحذف</Button>
        </>}
      >
        <p className="text-sm text-on-surface">
          سيتم حذف «{recipients.find(r => r.id === deleteItemId)?.name}» من هذه المسودة وإعادة حساب الإجمالي.
        </p>
      </Dialog>

      {isEditable && (
        <BulkAdjustDialog
          open={isAdjustOpen}
          onClose={() => setIsAdjustOpen(false)}
          transferId={transfer.id}
          version={transfer.version ?? 1}
          recipients={recipients.map(r => ({ id: r.id, name: r.name, amount: r.amount }))}
          selectedIds={new Set(recipients.filter(r => selectedIds.has(r.id)).map(r => r.id))}
          onApplied={async (result) => {
            setLastAdjustment(result);
            await syncTransfer();
          }}
          onConflict={handleConflict}
        />
      )}
    </>
  );
}
