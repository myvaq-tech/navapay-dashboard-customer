import { useState, useEffect, useCallback, useRef } from 'react';
import ConfirmDialog from '@/react-app/components/ui/ConfirmDialog';
import SectionTabs from '@/react-app/components/SectionTabs';
import { invoiceSectionTabs } from '@/react-app/navigation/sectionTabs';
import { QRCodeSVG } from 'qrcode.react';
import Button from '@/react-app/components/Button';
import EmptyState from '@/react-app/components/EmptyState';
import { SkeletonList } from '@/react-app/components/LoadingSpinner';
import { paymentLinksService, PaymentLink, CreatePaymentLinkDto, toAbsoluteApiUrl, getErrorMessage } from '../services';
import type { PaymentLinkExpiryType } from '../services/paymentLinks.service';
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
  const [loadError, setLoadError] = useState<string | null>(null);
  // Cancelling a link cannot be undone: confirm first
  const [linkToCancel, setLinkToCancel] = useState<PaymentLink | null>(null);

  const fetchPaymentLinks = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await paymentLinksService.list({ limit: 100 });
      setPaymentLinks(response.data || []);
    } catch (error) {
      console.error('Failed to fetch payment links:', error);
      // Error state (with retry) instead of the misleading "no payment links" empty state
      setPaymentLinks([]);
      setLoadError(getErrorMessage(error, 'فشل في تحميل روابط الدفع'));
    } finally {
      setIsLoading(false);
    }
  }, []);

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
        <SectionTabs tabs={invoiceSectionTabs} label="أقسام الفواتير" className="mt-5" />
      </div>

      {/* Links List */}
      <div className="p-6">
        {isLoading ? (
          <SkeletonList />
        ) : loadError ? (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
            <EmptyState
              icon="error"
              title="تعذّر تحميل روابط الدفع"
              description={loadError}
              actionLabel="إعادة المحاولة"
              onAction={fetchPaymentLinks}
            />
          </div>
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
                      onClick={() => setLinkToCancel(link)}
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
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
            <EmptyState
              icon="link"
              title="لا توجد روابط دفع"
              description="أنشئ أول رابط دفع لك لتسهيل تحصيل المدفوعات"
              actionLabel="إنشاء رابط جديد"
              actionIcon="add"
              onAction={() => setShowCreateModal(true)}
            />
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
      <ConfirmDialog
        open={!!linkToCancel}
        onClose={() => setLinkToCancel(null)}
        title="إلغاء رابط الدفع"
        description={<>سيتوقف الرابط <bdi>{linkToCancel?.name}</bdi> عن استقبال المدفوعات. لا يمكن التراجع عن هذا الإجراء.</>}
        confirmLabel="إلغاء الرابط"
        cancelLabel="تراجع"
        onConfirm={async () => {
          if (!linkToCancel) return;
          const link = linkToCancel;
          try {
            // Cancels the link (POST /merchant/invoices/:id/cancel); paid or cancelled links are rejected
            await paymentLinksService.delete(link.id);
            showToast('success', 'تم إلغاء الرابط');
            fetchPaymentLinks();
          } catch (error) {
            showToast('error', getErrorMessage(error, 'فشل في حذف الرابط'), 6000);
          }
        }}
      />

      {showQRModal && (
        <QRModal link={showQRModal} onClose={() => setShowQRModal(null)} />
      )}
    </div>
  );
}

// خيارات صلاحية الرابط الجاهزة (expiresInHours = 24 / 168 / 720)
const EXPIRY_PRESETS: { id: Exclude<PaymentLinkExpiryType, 'date'>; label: string; hint?: string }[] = [
  { id: '24h', label: '24 ساعة', hint: 'الافتراضي' },
  { id: '7d', label: '7 أيام' },
  { id: '30d', label: '30 يوماً' },
];

function CreateLinkModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [amountType, setAmountType] = useState<'fixed' | 'open'>('fixed');
  const [amount, setAmount] = useState('');
  const [expiryType, setExpiryType] = useState<PaymentLinkExpiryType>('24h');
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
    // التاريخ المخصص يجب أن يكون غداً أو بعده (expiresInHours ≥ 1)
    if (expiryType === 'date' && expiryDate <= new Date().toLocaleDateString('en-CA')) {
      showToast('error', 'تاريخ الانتهاء يجب أن يكون في المستقبل');
      return;
    }
    setIsSubmitting(true);
    try {
      const data: CreatePaymentLinkDto = {
        name,
        customerPhone,
        customerName: customerName.trim() || undefined,
        amount: amountType === 'open' ? 'open' : parseFloat(amount),
        expiryType,
        expiresAt: expiryType === 'date' ? expiryDate : undefined
      };
      await paymentLinksService.create(data);
      showToast('success', 'تم إنشاء رابط الدفع');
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
            disabled={!name || !customerPhone || (amountType === 'fixed' && !amount) || (expiryType === 'date' && !expiryDate) || isSubmitting}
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
            <label className="block text-sm font-medium text-on-surface mb-2">اسم العميل (اختياري)</label>
            <input
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="مثال: أحمد محمد"
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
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
              {EXPIRY_PRESETS.map((preset) => (
                <label key={preset.id} className="flex items-center gap-3 p-3 border border-outline-variant rounded-np-md cursor-pointer hover:bg-surface-container-low">
                  <input
                    type="radio"
                    name="expiryType"
                    checked={expiryType === preset.id}
                    onChange={() => setExpiryType(preset.id)}
                    className="w-4 h-4 accent-primary"
                  />
                  <div className="flex-1">
                    <p className="font-medium text-on-surface">{preset.label}</p>
                    {preset.hint && <p className="text-sm text-on-surface-variant">{preset.hint}</p>}
                  </div>
                </label>
              ))}

              <label className="flex items-center gap-3 p-3 border border-outline-variant rounded-np-md cursor-pointer hover:bg-surface-container-low">
                <input
                  type="radio"
                  name="expiryType"
                  checked={expiryType === 'date'}
                  onChange={() => setExpiryType('date')}
                  className="w-4 h-4 accent-primary"
                />
                <span className="font-medium text-on-surface">ينتهي بتاريخ محدد</span>
              </label>

              {expiryType === 'date' && (
                <input
                  type="date"
                  min={(() => { const d = new Date(); d.setDate(d.getDate() + 1); return d.toLocaleDateString('en-CA'); })()}
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                />
              )}

              <p className="text-sm text-on-surface-variant">الرابط يُغلق تلقائياً بعد الدفع</p>
            </div>
          </div>
        </div>
    </Dialog>
  );
}

function QRModal({ link, onClose }: { link: PaymentLink; onClose: () => void }) {
  const { showToast } = useToast();
  const qrWrapRef = useRef<HTMLDivElement>(null);
  // نفس الرابط الذي يُنسخ بزر "نسخ الرابط"
  const qrValue = link.url ? toAbsoluteApiUrl(link.url) : '';

  // SVG → Image → Canvas → PNG (بدون مكتبات إضافية)
  const handleDownload = () => {
    const svg = qrWrapRef.current?.querySelector('svg');
    if (!svg) return;
    const svgUrl = URL.createObjectURL(
      new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml;charset=utf-8' }),
    );
    const img = new Image();
    img.onload = () => {
      const size = 1024;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      URL.revokeObjectURL(svgUrl);
      if (!ctx) {
        showToast('error', 'تعذّر تحميل الصورة');
        return;
      }
      ctx.fillStyle = '#ffffff'; // ds-allow: خلفية بيضاء ثابتة لصورة QR المُنزَّلة حتى تبقى قابلة للمسح
      ctx.fillRect(0, 0, size, size);
      ctx.drawImage(img, 0, 0, size, size);
      canvas.toBlob((blob) => {
        if (!blob) {
          showToast('error', 'تعذّر تحميل الصورة');
          return;
        }
        // تنقية اسم الملف من الأحرف غير الصالحة
        const safeName = link.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'payment-link';
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = `qr-${safeName}.png`;
        a.click();
        URL.revokeObjectURL(href);
      }, 'image/png');
    };
    img.onerror = () => {
      URL.revokeObjectURL(svgUrl);
      showToast('error', 'تعذّر تحميل الصورة');
    };
    img.src = svgUrl;
  };

  return (
    <Dialog open onClose={onClose} title={<>{link.name}</>} size="md" dismissible={false} className="text-center">
      <div>
        {/* QR Code: ألوان صريحة (أبيض/أسود) + quiet zone حتى يبقى قابلاً للمسح بغض النظر عن الثيم */}
        {qrValue ? (
          <div ref={qrWrapRef} className="rounded-np-md mb-6 inline-block overflow-hidden">
            <QRCodeSVG
              value={qrValue}
              size={256}
              bgColor="#ffffff" // ds-allow: QR يحتاج تبايناً ثابتاً (أبيض/أسود) ليبقى قابلاً للمسح في أي ثيم
              fgColor="#000000" // ds-allow: QR يحتاج تبايناً ثابتاً (أبيض/أسود) ليبقى قابلاً للمسح في أي ثيم
              marginSize={4}
              title="رمز QR لرابط الدفع"
            />
          </div>
        ) : (
          <p className="text-on-surface-variant mb-6">لا يتوفر رابط دفع لهذا السجل</p>
        )}

        <p className="text-on-surface-variant mb-6">امسح الرمز للدفع</p>

        <div className="flex gap-3">
          <Button variant="outline" fullWidth onClick={handleDownload} disabled={!qrValue}>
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
