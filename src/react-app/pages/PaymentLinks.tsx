import { useState, useEffect, useCallback } from 'react';
import Button from '@/react-app/components/Button';
import { SkeletonList } from '@/react-app/components/LoadingSpinner';
import { paymentLinksService, PaymentLink, CreatePaymentLinkDto, toAbsoluteApiUrl, getErrorMessage } from '../services';
import { useToast } from '@/react-app/contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';
import Dialog from '@/react-app/components/ui/Dialog';
import { StatusBadge, type BadgeStatus } from '@/react-app/components/ui/Badge';

export default function PaymentLinks() {
  const { showToast } = useToast();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showQRModal, setShowQRModal] = useState<PaymentLink | null>(null);
  const [paymentLinks, setPaymentLinks] = useState<PaymentLink[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchPaymentLinks = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await paymentLinksService.list({ limit: 100 });
      setPaymentLinks(response.data || []);
    } catch (error) {
      console.error('Failed to fetch payment links:', error);
      showToast('error', getErrorMessage(error, 'فشل في تحميل روابط الدفع'));
    } finally {
      setIsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchPaymentLinks();
  }, [fetchPaymentLinks]);

  const formatCurrency = (amount: number | 'open') => {
    if (amount === 'open') return 'مبلغ مفتوح';
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric' });
  };

  const getStatusBadge = (status: PaymentLink['status']) => {
    const badges = {
      active: { text: 'نشط', status: 'success' },
      disabled: { text: 'معطل', status: 'neutral' },
      expired: { text: 'منتهي', status: 'error' },
      paid: { text: 'مدفوع', status: 'success' }
    } as const satisfies Record<PaymentLink['status'], { text: string; status: BadgeStatus }>;
    return badges[status];
  };

  const handleCopyLink = (url: string) => {
    navigator.clipboard.writeText(toAbsoluteApiUrl(url));
    showToast('success', 'تم نسخ الرابط');
  };

  return (
    <div className="bg-surface-container-low">
      {/* Header */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-on-surface">روابط الدفع</h1>
          <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setShowCreateModal(true)}>
            رابط جديد
          </Button>
        </div>
      </div>

      {/* Links List */}
      <div className="p-6">
        {isLoading ? (
          <SkeletonList />
        ) : (
        <>
        <div className="grid grid-cols-1 gap-4">
          {paymentLinks.map(link => {
            const badge = getStatusBadge(link.status);

            return (
              <div
                key={link.id}
                className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 transition-shadow"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <Icon name="link" size={20} className="text-primary" />
                      <h3 className="text-lg font-bold text-on-surface">{link.name}</h3>
                      <StatusBadge status={badge.status}>{badge.text}</StatusBadge>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-on-surface-variant mb-3">
                      <code dir="ltr" className="bg-surface-container px-3 py-1 rounded-np-xs font-mono text-xs">
                        {link.url}
                      </code>
                      <button
                        onClick={() => handleCopyLink(link.url)}
                        className="p-1 hover:bg-surface-container-low rounded-np-xs transition-colors"
                        title="نسخ الرابط"
                      >
                        <Icon name="content_copy" size={16} className="text-primary" />
                      </button>
                    </div>
                    <div className="flex items-center gap-6 text-sm text-on-surface-variant">
                      <span className="font-medium text-on-surface">
                        المبلغ: <span className="font-numbers">{formatCurrency(link.amount)}</span>
                      </span>
                      <span>
                        الاستخدامات: <span className="font-numbers font-medium text-on-surface">{link.usageCount}</span>
                      </span>
                      <span>
                        أُنشئ: {formatDate(link.createdAt)}
                      </span>
                      {link.expiresAt && (
                        <span className="text-pending">
                          ينتهي: {formatDate(link.expiresAt)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowQRModal(link)}
                      className="p-2 hover:bg-surface-container-low rounded-full transition-colors"
                      title="عرض QR"
                    >
                      <Icon name="qr_code" size={20} className="text-primary" />
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          // Cancels the link (POST /merchant/invoices/:id/cancel); paid or cancelled links are rejected
                          await paymentLinksService.delete(link.id);
                          showToast('success', 'تم إلغاء الرابط');
                          fetchPaymentLinks();
                        } catch (error) {
                          showToast('error', getErrorMessage(error, 'فشل في حذف الرابط'), 6000);
                        }
                      }}
                      className="p-2 hover:bg-error-container rounded-full transition-colors"
                      title="حذف الرابط"
                    >
                      <Icon name="close" size={20} className="text-error" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Empty State */}
        {paymentLinks.length === 0 && (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-12 text-center">
            <div className="text-6xl mb-4">🔗</div>
            <h3 className="text-xl font-bold text-on-surface mb-2">لا توجد روابط دفع</h3>
            <p className="text-on-surface-variant mb-6">أنشئ أول رابط دفع لك لتسهيل تحصيل المدفوعات</p>
            <Button leftIcon={<Icon name="add" size={20} />} onClick={() => setShowCreateModal(true)}>
              إنشاء رابط جديد
            </Button>
          </div>
        )}
        </>
        )}
      </div>

      {/* Create Link Modal */}
      {showCreateModal && (
        <CreateLinkModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={() => {
            setShowCreateModal(false);
            fetchPaymentLinks();
          }}
        />
      )}

      {/* QR Modal */}
      {showQRModal && (
        <QRModal link={showQRModal} onClose={() => setShowQRModal(null)} />
      )}
    </div>
  );
}

function CreateLinkModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [amountType, setAmountType] = useState<'fixed' | 'open'>('fixed');
  const [amount, setAmount] = useState('');
  const [expiryType, setExpiryType] = useState<'unlimited' | 'date' | 'single'>('unlimited');
  const [expiryDate, setExpiryDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    // Match backend validation before submitting
    if (!/^[0-9+]+$/.test(customerPhone) || customerPhone.length > 20) {
      showToast('error', 'رقم الهاتف يجب أن يحتوي أرقاماً و + فقط');
      return;
    }
    if (amountType === 'fixed' && !(parseFloat(amount) >= 0.01)) {
      showToast('error', 'المبلغ يجب ألا يقل عن 0.01');
      return;
    }
    setIsSubmitting(true);
    try {
      const data: CreatePaymentLinkDto = {
        name,
        customerPhone,
        amount: amountType === 'open' ? 'open' : parseFloat(amount),
        expiryType,
        expiresAt: expiryType === 'date' ? expiryDate : undefined
      };
      await paymentLinksService.create(data);
      onSuccess();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنشاء رابط الدفع'), 6000);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title="إنشاء رابط دفع جديد" size="md" dismissible={false} footer={<>          <Button variant="outline" fullWidth onClick={onClose} disabled={isSubmitting}>
            إلغاء
          </Button>
          <Button
            fullWidth
            onClick={handleSubmit}
            disabled={!name || !customerPhone || (amountType === 'fixed' && !amount) || isSubmitting}
            leftIcon={isSubmitting ? <Icon name="progress_activity" className="animate-spin" size={20} /> : undefined}
          >
            {isSubmitting ? 'جاري الإنشاء...' : 'إنشاء الرابط'}
          </Button>
        </>}>
        <div className="space-y-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              اسم الرابط <span className="text-error">*</span>
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="مثال: دفع الاشتراك الشهري"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              هاتف العميل <span className="text-error">*</span>
            </label>
            <input
              type="tel"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              placeholder="مثال: +963911111111"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-numbers"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">نوع المبلغ</label>
            <div className="space-y-2">
              <label className="flex items-center gap-3 p-3 border border-outline-variant rounded-np-md cursor-pointer hover:bg-surface-container-low">
                <input
                  type="radio"
                  name="amountType"
                  checked={amountType === 'fixed'}
                  onChange={() => setAmountType('fixed')}
                  className="w-4 h-4 accent-primary"
                />
                <div className="flex-1">
                  <p className="font-medium text-on-surface">مبلغ ثابت</p>
                  <p className="text-sm text-on-surface-variant">حدد مبلغاً ثابتاً للدفع</p>
                </div>
              </label>

              {amountType === 'fixed' && (
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0"
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-numbers"
                />
              )}

              <label className="flex items-center gap-3 p-3 border border-outline-variant rounded-np-md cursor-pointer hover:bg-surface-container-low">
                <input
                  type="radio"
                  name="amountType"
                  checked={amountType === 'open'}
                  onChange={() => setAmountType('open')}
                  disabled // Open amounts are not supported by the backend
                  className="w-4 h-4 accent-primary"
                />
                <div className="flex-1">
                  <p className="font-medium text-on-surface">مبلغ مفتوح</p>
                  <p className="text-sm text-on-surface-variant">العميل يحدد المبلغ</p>
                </div>
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">صلاحية الرابط</label>
            <div className="space-y-2">
              <label className="flex items-center gap-3 p-3 border border-outline-variant rounded-np-md cursor-pointer hover:bg-surface-container-low">
                <input
                  type="radio"
                  name="expiryType"
                  checked={expiryType === 'unlimited'}
                  onChange={() => setExpiryType('unlimited')}
                  className="w-4 h-4 accent-primary"
                />
                <div className="flex-1">
                  <p className="font-medium text-on-surface">سنة واحدة</p>
                  <p className="text-sm text-on-surface-variant">الحد الأقصى للصلاحية بدون تاريخ محدد</p>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 border border-outline-variant rounded-np-md cursor-pointer hover:bg-surface-container-low">
                <input
                  type="radio"
                  name="expiryType"
                  checked={expiryType === 'date'}
                  onChange={() => setExpiryType('date')}
                  className="w-4 h-4 accent-primary"
                />
                <span className="font-medium text-on-surface">ينتهي بتاريخ</span>
              </label>

              {expiryType === 'date' && (
                <input
                  type="date"
                  min={new Date().toLocaleDateString('en-CA')}
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                />
              )}

              <label className="flex items-center gap-3 p-3 border border-outline-variant rounded-np-md cursor-pointer hover:bg-surface-container-low">
                <input
                  type="radio"
                  name="expiryType"
                  checked={expiryType === 'single'}
                  onChange={() => setExpiryType('single')}
                  className="w-4 h-4 accent-primary"
                />
                <div className="flex-1">
                  <p className="font-medium text-on-surface">استخدام واحد فقط</p>
                  <p className="text-sm text-on-surface-variant">صالح لسنة واحدة أو حتى يتم الدفع</p>
                </div>
              </label>
            </div>
          </div>
        </div>
    </Dialog>
  );
}

function QRModal({ link, onClose }: { link: PaymentLink; onClose: () => void }) {
  return (
    <Dialog open onClose={onClose} title={<>{link.name}</>} size="md" dismissible={false} className="text-center">
      {/* data-qr-modal: scope for the QR download lookup below ("[data-qr-modal] canvas") */}
      <div data-qr-modal>
        {/* QR Code */}
        <div className="bg-surface-container-lowest p-6 rounded-np-md mb-6 inline-block">
          <div data-qr-placeholder className="w-64 h-64 bg-ink-surface rounded-np-md flex items-center justify-center">
            <Icon name="qr_code" size={200} className="text-on-ink-surface" />
          </div>
        </div>

        <p className="text-on-surface-variant mb-6">امسح الرمز للدفع</p>

        <div className="flex gap-3">
          <Button variant="outline" fullWidth onClick={() => {
            const canvas = document.querySelector('[data-qr-modal] canvas') as HTMLCanvasElement;
            if (canvas) {
              const url = canvas.toDataURL('image/png');
              const a = document.createElement('a');
              a.href = url;
              a.download = `qr-${link.name}.png`;
              a.click();
            } else {
              // Fallback: download the QR container as image
              const el = document.querySelector('[data-qr-placeholder]') as HTMLElement;
              if (el) {
                window.print();
              }
            }
          }}>
            تحميل QR
          </Button>
          <Button variant="outline" fullWidth onClick={() => window.print()}>
            طباعة
          </Button>
        </div>

        <Button variant="ghost" onClick={onClose} className="mt-4">
          إغلاق
        </Button>
      </div>
    </Dialog>
  );
}
