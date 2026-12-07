import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { SkeletonList } from '@/react-app/components/LoadingSpinner';
import { useAuth } from '../contexts/AuthContext';
import { recurringInvoicesService, RecurringInvoice, CreateRecurringInvoiceDto, getErrorMessage } from '../services';
import type { RecurringGeneratedInvoice } from '../services/recurringInvoices.service';
import { useToast } from '@/react-app/contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';
import Chip from '@/react-app/components/ui/Chip';

type TabType = 'active' | 'paused' | 'ended';

export default function RecurringInvoices() {
  const { isEnterprise } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  // /invoices/recurring/:id (existing "عرض" button) shows the schedule details
  const { id: detailId } = useParams<{ id: string }>();
  const [showActionsMenu, setShowActionsMenu] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabType>('active');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [recurringInvoices, setRecurringInvoices] = useState<RecurringInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchRecurringInvoices = async () => {
    if (!isEnterprise) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const response = await recurringInvoicesService.list({ limit: 100 });
      setRecurringInvoices(response.data || []);
    } catch (error) {
      console.error('Failed to fetch recurring invoices:', error);
      showToast('error', getErrorMessage(error, 'فشل في تحميل الفواتير الدورية'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchRecurringInvoices();
  }, [isEnterprise]);

  if (!isEnterprise) {
    return <UpgradeModal />;
  }

  if (detailId) {
    return <RecurringInvoiceDetails id={detailId} />;
  }

  // DELETE /merchant/recurring-invoices/:id cancels the schedule (shown under "منتهية")
  const handleEnd = async (invoice: RecurringInvoice) => {
    setShowActionsMenu(null);
    if (!window.confirm(`هل أنت متأكد من إنهاء الفاتورة الدورية "${invoice.name}"؟ لا يمكن التراجع عن هذا الإجراء.`)) return;
    try {
      await recurringInvoicesService.end(invoice.id);
      showToast('warning', `تم إنهاء الفاتورة الدورية ${invoice.name}`);
      fetchRecurringInvoices();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنهاء الفاتورة الدورية'), 6000);
    }
  };

  const handlePause = async (invoice: RecurringInvoice) => {
    setShowActionsMenu(null);
    try {
      await recurringInvoicesService.pause(invoice.id);
      fetchRecurringInvoices();
    } catch (error) {
      console.error('Failed to pause:', error);
      showToast('error', getErrorMessage(error, 'فشل في إيقاف الفاتورة الدورية'), 6000);
    }
  };

  const handleResume = async (invoice: RecurringInvoice) => {
    setShowActionsMenu(null);
    try {
      await recurringInvoicesService.resume(invoice.id);
      fetchRecurringInvoices();
    } catch (error) {
      console.error('Failed to resume:', error);
      showToast('error', getErrorMessage(error, 'فشل في استئناف الفاتورة الدورية'), 6000);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  const getFrequencyText = (frequency: RecurringInvoice['frequency']) => {
    const texts = {
      daily: 'يومي',
      weekly: 'أسبوعي',
      monthly: 'شهري',
      yearly: 'سنوي'
    };
    return texts[frequency];
  };

  const getStatusBadge = (status: RecurringInvoice['status']) => {
    const badges = {
      active: { text: 'نشط', class: 'bg-success-container text-success' },
      paused: { text: 'متوقف', class: 'bg-pending-container text-pending' },
      ended: { text: 'منتهي', class: 'bg-surface-container text-on-surface-variant' }
    };
    return badges[status];
  };

  const countByStatus = (status: TabType) => {
    return recurringInvoices.filter(inv => inv.status === status).length;
  };

  const filteredInvoices = recurringInvoices.filter(inv => inv.status === activeTab);

  const tabs: { id: TabType; label: string }[] = [
    { id: 'active', label: 'نشطة' },
    { id: 'paused', label: 'متوقفة' },
    { id: 'ended', label: 'منتهية' }
  ];

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-on-surface">الفواتير الدورية</h1>
            <p className="text-on-surface-variant mt-1">إنشاء فواتير تلقائية بشكل دوري</p>
          </div>
          <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setShowCreateModal(true)}>
            فاتورة دورية جديدة
          </Button>
        </div>

        {/* Tabs */}
        <div className="flex gap-2">
          {tabs.map(tab => (
            <Chip selected={activeTab === tab.id}
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}>
              {tab.label} ({countByStatus(tab.id)})
            </Chip>
          ))}
        </div>
      </div>

      {/* Invoices List */}
      <div className="p-6">
        {isLoading ? (
          <SkeletonList />
        ) : (
        <div className="space-y-4">
          {filteredInvoices.length === 0 ? (
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-12 text-center">
              <div className="text-6xl mb-4">🔄</div>
              <h3 className="text-xl font-bold text-on-surface mb-2">
                لا توجد فواتير {activeTab === 'active' ? 'نشطة' : activeTab === 'paused' ? 'متوقفة' : 'منتهية'}
              </h3>
              <p className="text-on-surface-variant mb-6">
                أنشئ فواتير دورية لأتمتة عملية الفوترة
              </p>
              <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setShowCreateModal(true)}>
                إنشاء فاتورة دورية
              </Button>
            </div>
          ) : (
            filteredInvoices.map(invoice => {
              const badge = getStatusBadge(invoice.status);

              return (
                <div
                  key={invoice.id}
                  className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 transition-shadow"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 bg-surface-container rounded-full flex items-center justify-center">
                          <span className="text-xl">🔄</span>
                        </div>
                        <div>
                          <h3 className="text-lg font-bold text-on-surface">{invoice.name}</h3>
                          <p className="text-sm text-on-surface-variant">{invoice.customerName}</p>
                        </div>
                        <span className={`px-3 py-1 rounded-np-sm text-sm font-medium ${badge.class}`}>
                          {badge.text}
                        </span>
                      </div>

                      <div className="flex items-center gap-6 text-sm text-on-surface-variant mt-4">
                        <div>
                          <span className="text-on-surface-variant">المبلغ: </span>
                          <span className="font-bold text-on-surface font-numbers">
                            {formatCurrency(invoice.amount)}
                          </span>
                        </div>
                        <div>
                          <span className="text-on-surface-variant">التكرار: </span>
                          <span className="font-medium text-on-surface">
                            {getFrequencyText(invoice.frequency)}
                          </span>
                        </div>
                        {invoice.status === 'active' && (
                          <div>
                            <span className="text-on-surface-variant">الفاتورة القادمة: </span>
                            <span className="font-medium text-primary">
                              {formatDate(invoice.nextDate)}
                            </span>
                          </div>
                        )}
                        <div>
                          <span className="text-on-surface-variant">بدأت: </span>
                          <span className="font-medium text-on-surface">
                            {formatDate(invoice.startDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {invoice.status === 'active' && (
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Icon name="pause" size={16} />}
                          onClick={() => handlePause(invoice)}
                        >
                          إيقاف
                        </Button>
                      )}
                      {invoice.status === 'paused' && (
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Icon name="play_arrow" size={16} />}
                          onClick={() => handleResume(invoice)}
                        >
                          استئناف
                        </Button>
                      )}
                      <Button size="sm" variant="outline" leftIcon={<Icon name="visibility" size={16} />} onClick={() => navigate(`/invoices/recurring/${invoice.id}`)}>
                        عرض
                      </Button>
                      <div className="relative">
                        <button
                          className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
                          onClick={() => setShowActionsMenu(showActionsMenu === invoice.id ? null : invoice.id)}
                        >
                          <Icon name="more_vert" size={18} className="text-on-surface-variant" />
                        </button>
                        {showActionsMenu === invoice.id && (
                          <>
                            <div className="fixed inset-0 z-10" onClick={() => setShowActionsMenu(null)} />
                            <div className="absolute end-0 top-full mt-1 rounded-np-md border border-outline-variant bg-surface-container-lowest py-2 z-20 min-w-48 animate-scaleIn">
                              <button
                                onClick={() => { setShowActionsMenu(null); navigate(`/invoices/recurring/${invoice.id}`); }}
                                className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm"
                              >
                                <Icon name="visibility" size={16} />
                                عرض
                              </button>
                              {invoice.status === 'active' && (
                                <button
                                  onClick={() => handlePause(invoice)}
                                  className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm"
                                >
                                  <Icon name="pause" size={16} />
                                  إيقاف
                                </button>
                              )}
                              {invoice.status === 'paused' && (
                                <button
                                  onClick={() => handleResume(invoice)}
                                  className="w-full px-4 py-2.5 text-start hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-2 text-sm"
                                >
                                  <Icon name="play_arrow" size={16} />
                                  استئناف
                                </button>
                              )}
                              {invoice.status !== 'ended' && (
                                <button
                                  onClick={() => handleEnd(invoice)}
                                  className="w-full px-4 py-2.5 text-start hover:bg-error-container transition-colors text-error flex items-center gap-2 text-sm"
                                >
                                  <Icon name="close" size={16} />
                                  إنهاء
                                </button>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <CreateRecurringInvoiceModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            fetchRecurringInvoices();
          }}
        />
      )}
    </div>
  );
}

function CreateRecurringInvoiceModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'yearly'>('monthly');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [sendAuto, setSendAuto] = useState(true);
  const [reminder, setReminder] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    setIsSubmitting(true);
    try {
      const data: CreateRecurringInvoiceDto = {
        name,
        customerId,
        amount: parseFloat(amount),
        frequency,
        startDate,
        endDate: endDate || undefined,
        sendAuto,
        sendReminder: reminder
      };
      await recurringInvoicesService.create(data);
      onSuccess();
    } catch {
      showToast('error', 'فشل في إنشاء الفاتورة الدورية');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title="إنشاء فاتورة دورية جديدة" size="lg" dismissible={false} footer={<>          <Button variant="outline" fullWidth onClick={onClose} disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button
            fullWidth
            onClick={handleSubmit}
            disabled={!name || !customerId || !amount || !startDate || isSubmitting}
            leftIcon={isSubmitting ? <Icon name="progress_activity" className="animate-spin" size={20} /> : undefined}
          >
            {isSubmitting ? 'جاري الإنشاء...' : 'إنشاء'}
          </Button>
        </>}>
        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              اسم الفاتورة <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: اشتراك صيانة شهري"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              العميل <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              placeholder="ابحث عن عميل أو أدخل رقم الجوال"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              المبلغ <span className="text-error">*</span>
            </label>
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-numbers"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              التكرار <span className="text-error">*</span>
            </label>
            <div className="grid grid-cols-4 gap-2">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map(freq => (
                <Chip selected={frequency === freq}
                  key={freq}
                  onClick={() => setFrequency(freq)}>
                  {freq === 'daily' ? 'يومي' :
                   freq === 'weekly' ? 'أسبوعي' :
                   freq === 'monthly' ? 'شهري' : 'سنوي'}
                </Chip>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-on-surface mb-2">
                تاريخ البدء <span className="text-error">*</span>
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-on-surface mb-2">
                تاريخ الانتهاء (اختياري)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
              />
            </div>
          </div>

          <div className="space-y-3 p-4 bg-surface-container-low rounded-np-md">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={sendAuto}
                onChange={(e) => setSendAuto(e.target.checked)}
                className="w-4 h-4 accent-primary"
              />
              <span className="text-sm text-on-surface">إرسال تلقائي للعميل</span>
            </label>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={reminder}
                onChange={(e) => setReminder(e.target.checked)}
                className="w-4 h-4 accent-primary"
              />
              <span className="text-sm text-on-surface">تذكير قبل الاستحقاق</span>
            </label>
          </div>
        </div>
    </Dialog>
  );
}

// Schedule details: GET /merchant/recurring-invoices/:id and /:id/invoices (generated payments)
function RecurringInvoiceDetails({ id }: { id: string }) {
  const { showToast } = useToast();
  const [schedule, setSchedule] = useState<RecurringInvoice | null>(null);
  const [generated, setGenerated] = useState<RecurringGeneratedInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      try {
        const data = await recurringInvoicesService.getById(id);
        if (!cancelled) setSchedule(data);
      } catch (error) {
        if (!cancelled) showToast('error', getErrorMessage(error, 'فشل في تحميل الفاتورة الدورية'));
      }
      try {
        const res = await recurringInvoicesService.getGeneratedInvoices(id, { limit: 50 });
        if (!cancelled) setGenerated(res.data || []);
      } catch (error) {
        if (!cancelled) showToast('error', getErrorMessage(error, 'فشل في تحميل الفواتير المُنشأة'));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [id, showToast]);

  const formatCurrency = (amount: number) => new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' });
  const frequencyText: Record<RecurringInvoice['frequency'], string> = { daily: 'يومي', weekly: 'أسبوعي', monthly: 'شهري', yearly: 'سنوي' };
  const statusBadges: Record<RecurringInvoice['status'], { text: string; class: string }> = {
    active: { text: 'نشط', class: 'bg-success-container text-success' },
    paused: { text: 'متوقف', class: 'bg-pending-container text-pending' },
    ended: { text: 'منتهي', class: 'bg-surface-container text-on-surface-variant' },
  };
  const paymentStatusText: Record<string, string> = { completed: 'مكتملة', pending: 'قيد المعالجة', failed: 'فاشلة' };

  return (
    <div className="bg-surface-container-low">
      <BackButton to="/invoices/recurring" label="الفواتير الدورية" />
      {isLoading ? (
        <div className="p-6"><SkeletonList /></div>
      ) : !schedule ? (
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-12 text-center">
          <h2 className="text-2xl font-bold text-on-surface">الفاتورة الدورية غير موجودة</h2>
        </div>
      ) : (
        <>
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6">
            <div className="flex items-center gap-3 mb-4">
              <h1 className="text-2xl md:text-3xl font-bold text-on-surface">{schedule.name}</h1>
              {statusBadges[schedule.status] && (
                <span className={`px-3 py-1 rounded-np-sm text-sm font-medium ${statusBadges[schedule.status].class}`}>
                  {statusBadges[schedule.status].text}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
              <div>
                <span className="text-on-surface-variant">العميل: </span>
                <span className="font-medium text-on-surface font-numbers">{schedule.customerName}</span>
              </div>
              <div>
                <span className="text-on-surface-variant">المبلغ: </span>
                <span className="font-bold text-on-surface font-numbers">{formatCurrency(schedule.amount)}</span>
              </div>
              <div>
                <span className="text-on-surface-variant">التكرار: </span>
                <span className="font-medium text-on-surface">{frequencyText[schedule.frequency] || schedule.frequency}</span>
              </div>
              <div>
                <span className="text-on-surface-variant">بدأت: </span>
                <span className="font-medium text-on-surface">{formatDate(schedule.startDate)}</span>
              </div>
              {schedule.status === 'active' && schedule.nextDate && (
                <div>
                  <span className="text-on-surface-variant">الفاتورة القادمة: </span>
                  <span className="font-medium text-primary">{formatDate(schedule.nextDate)}</span>
                </div>
              )}
              {schedule.endDate && (
                <div>
                  <span className="text-on-surface-variant">تنتهي: </span>
                  <span className="font-medium text-on-surface">{formatDate(schedule.endDate)}</span>
                </div>
              )}
              <div>
                <span className="text-on-surface-variant">عدد الفواتير المُنشأة: </span>
                <span className="font-medium text-on-surface font-numbers">{schedule.invoicesGenerated ?? 0}</span>
              </div>
            </div>
          </div>

          <div className="p-4 md:p-6">
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 md:p-6">
              <h3 className="text-lg font-bold text-on-surface mb-4">الفواتير المُنشأة</h3>
              {generated.length === 0 ? (
                <p className="text-sm text-on-surface-variant text-center py-6">لا توجد فواتير مُنشأة بعد</p>
              ) : (
                <div className="space-y-2">
                  {generated.map(item => (
                    <div key={item.id} className="flex items-center justify-between p-3 bg-surface-container-low rounded-np-md text-sm">
                      <div>
                        <p className="font-medium text-on-surface">{formatDate(item.createdAt)}</p>
                        {item.referenceNumber && <p className="text-xs text-on-surface-variant font-mono">{item.referenceNumber}</p>}
                      </div>
                      <span className="text-on-surface-variant">{paymentStatusText[item.status] || item.status}</span>
                      <span className="font-bold text-on-surface font-numbers">{formatCurrency(item.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function UpgradeModal() {
  return (
    <div className="bg-surface-container-low flex items-center justify-center p-4">
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest max-w-2xl w-full p-8 text-center">
        <div className="w-20 h-20 bg-pending-container rounded-full flex items-center justify-center mx-auto mb-6">
          <span className="text-4xl">🔒</span>
        </div>

        <h2 className="text-3xl font-bold text-on-surface mb-4">
          الفواتير الدورية متاحة في باقة Enterprise
        </h2>

        <p className="text-on-surface-variant mb-8">
          قم بالترقية إلى باقة Enterprise للحصول على الفواتير الدورية وميزات متقدمة أخرى
        </p>

        {/* Comparison */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
          <div className="border-2 border-outline-variant rounded-np-md p-6 text-start">
            <h3 className="text-lg font-bold text-on-surface mb-4">باقة POS</h3>
            <div className="space-y-2 text-sm text-on-surface-variant">
              <p>✓ نقطة البيع</p>
              <p>✓ 50 فاتورة/شهر</p>
              <p>✓ روابط الدفع</p>
              <p>✓ التقارير الأساسية</p>
              <p className="text-on-surface-variant">✗ الفواتير الدورية</p>
              <p className="text-on-surface-variant">✗ الموظفين والفروع</p>
            </div>
          </div>

          <div className="border-2 border-primary rounded-np-md p-6 text-start bg-surface-container">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-primary">باقة Enterprise</h3>
              <span className="bg-primary text-on-primary text-xs px-2 py-1 rounded-np-sm">موصى به</span>
            </div>
            <div className="space-y-2 text-sm text-on-surface">
              <p>✓ كل ميزات POS</p>
              <p>✓ فواتير غير محدودة</p>
              <p>✓ الفواتير الدورية</p>
              <p>✓ الموظفين والصلاحيات</p>
              <p>✓ الفروع المتعددة</p>
              <p>✓ التقارير المتقدمة</p>
              <p>✓ API Access</p>
            </div>
            <div className="mt-6 p-4 bg-surface-container-lowest rounded-np-md">
              <p className="text-2xl font-bold text-primary mb-1">500,000 ل.س/شهر</p>
              <p className="text-xs text-on-surface-variant">تُدفع سنوياً</p>
            </div>
          </div>
        </div>

        <div className="flex gap-4 justify-center">
          <Button variant="outline" onClick={() => window.history.back()}>
            العودة
          </Button>
          <Button size="lg" disabled>
            ترقية للـ Enterprise (قريباً)
          </Button>
        </div>
      </div>
    </div>
  );
}
