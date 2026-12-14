import { useState, useEffect, useCallback } from 'react';
import { ComingSoonBadge } from '@/react-app/components/ui/ComingSoon';

import { useSearchParams } from 'react-router';
import Button from '@/react-app/components/Button';
import Dialog from '@/react-app/components/ui/Dialog';
import { StatusBadge } from '@/react-app/components/ui/Badge';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { ApiError, authService, getErrorMessage } from '../services';
import type { CurrentSessionInfo, UserDevice, UserSession } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';

const TAB_IDS = ['profile', 'store', 'security', 'notifications', 'billing', 'receipt'] as const;
type Tab = (typeof TAB_IDS)[number];

export default function Settings() {
  const [searchParams, setSearchParams] = useSearchParams();
  // Unknown ?tab= values fall back to the profile tab instead of rendering an empty panel
  const requestedTab = searchParams.get('tab');
  const activeTab: Tab = (TAB_IDS as readonly string[]).includes(requestedTab ?? '') ? (requestedTab as Tab) : 'profile';

  // replace: switching tabs does not add browser-history steps (one back press leaves Settings)
  const setActiveTab = (tab: Tab) => {
    setSearchParams({ tab }, { replace: true });
  };

  const tabs = [
    { id: 'profile' as Tab, label: 'الملف الشخصي', icon: 'person' as const },
    { id: 'store' as Tab, label: 'بيانات المتجر', icon: 'store' as const },
    { id: 'security' as Tab, label: 'الأمان', icon: 'shield' as const },
    { id: 'notifications' as Tab, label: 'الإشعارات', icon: 'notifications' as const },
    { id: 'billing' as Tab, label: 'الفواتير والباقة', icon: 'credit_card' as const },
    { id: 'receipt' as Tab, label: 'تخصيص الإيصال', icon: 'receipt' as const },
  ];

  return (
    <>
      <div className="animate-fadeIn">
        {/* Header */}
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-6 mb-6">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-ink-surface rounded-full flex items-center justify-center">
              <Icon name="settings" size={28} className="text-on-ink-surface" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-on-surface">الإعدادات</h1>
              <p className="text-on-surface-variant">إدارة حسابك ومعلومات المتجر</p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar Navigation */}
          <div className="lg:col-span-1">
            <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 space-y-1">
              {tabs.map((tab) => {
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-full transition-all ${
                      activeTab === tab.id
                        ? 'bg-primary text-on-primary '
                        : 'text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    <Icon name={tab.icon} size={20} />
                    <span className="font-medium">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Content Area */}
          <div className="lg:col-span-3">
            {activeTab === 'profile' && <ProfileSettings />}
            {activeTab === 'store' && <StoreSettings />}
            {activeTab === 'security' && <SecuritySettings />}
            {activeTab === 'notifications' && <NotificationsSettings />}
            {activeTab === 'billing' && <BillingSettings />}
            {activeTab === 'receipt' && <ReceiptSettings />}
          </div>
        </div>
      </div>
    </>
  );
}

function ProfileSettings() {
  const { user, updateUserProfile } = useAuth();
  const { showToast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || ''
  });

  // User data is refreshed from the backend (/users/me) after render: sync the form when it arrives
  useEffect(() => {
    if (!user) return;
    setFormData({
      name: user.name || '',
      email: user.email || '',
      phone: user.phone || '',
    });
  }, [user]);

  const handleSave = async () => {
    // Match backend validation (UpdateProfileDto: fullName 2-100 chars, valid email)
    const name = formData.name.trim();
    if (name.length < 2 || name.length > 100) {
      showToast('error', 'الاسم يجب أن يكون من 2 إلى 100 حرف');
      return;
    }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      showToast('error', 'البريد الإلكتروني غير صالح');
      return;
    }
    setIsLoading(true);
    try {
      // User profile (PATCH /users/me), not the store profile
      await updateUserProfile({
        fullName: name,
        // null clears the email (backend: @IsOptional() @IsEmail(), nullable column)
        email: formData.email.trim() || null,
      });
      showToast('success', 'تم حفظ الملف الشخصي');
    } catch (error) {
      console.error('Failed to update profile:', error);
      showToast('error', getErrorMessage(error, 'فشل في حفظ الملف الشخصي'), 6000);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
      <div className="p-6 border-b border-outline-variant">
        <h2 className="text-xl font-bold text-on-surface">الملف الشخصي</h2>
        <p className="text-sm text-on-surface-variant">قم بتحديث معلوماتك الشخصية</p>
      </div>

      <div className="p-6 space-y-6">
        {/* Avatar */}
        <div className="flex items-center gap-6">
          <div className="relative">
            <div className="w-24 h-24 bg-ink-surface rounded-full flex items-center justify-center">
              <span className="text-on-ink-surface font-bold text-4xl">
                {formData.name.charAt(0)}
              </span>
            </div>
            {/* Backend has no user avatar yet (no field and no upload endpoint) */}
            <button disabled className="absolute bottom-0 start-0 w-8 h-8 bg-surface-container-lowest border border-outline-variant rounded-full flex items-center justify-center opacity-38 cursor-not-allowed">
              <Icon name="photo_camera" size={16} className="text-on-surface-variant" />
            </button>
          </div>
          <div>
            <h3 className="font-bold text-on-surface mb-1">{formData.name}</h3>
            <p className="text-sm text-on-surface-variant mb-2">{user?.role === 'owner' ? 'مالك' : user?.role === 'admin' ? 'مدير' : 'موظف'}</p>
            <Button variant="outline" size="sm" leftIcon={<Icon name="upload" size={16} />} disabled>
              تغيير الصورة (قريباً)
            </Button>
          </div>
        </div>

        {/* Form Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              الاسم الكامل
            </label>
            <div className="relative">
              <Icon name="person" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Icon name="mail" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              رقم الجوال
            </label>
            <div className="relative">
              <Icon name="call" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              {/* Phone is the login identity and is not accepted by PATCH /users/me */}
              <input
                type="tel"
                value={formData.phone}
                readOnly
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4 cursor-not-allowed font-numbers"
              />
            </div>
            <p className="text-xs text-on-surface-variant mt-1">رقم الجوال مرتبط بتسجيل الدخول ولا يمكن تعديله</p>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end pt-4 border-t border-outline-variant">
          <Button
            leftIcon={isLoading ? <Icon name="progress_activity" size={20} className="animate-spin" /> : <Icon name="save" size={20} />}
            onClick={handleSave}
            disabled={isLoading}
          >
            {isLoading ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// Legacy English business type values (registration from the dashboard stores the Arabic text directly)
const businessTypeLabels: Record<string, string> = {
  retail: 'تجزئة',
  restaurant: 'مطعم',
  service: 'خدمات',
  wholesale: 'جملة',
  other: 'أخرى',
};

function StoreSettings() {
  const { merchant, updateProfile } = useAuth();
  const { showToast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    name: merchant?.name || '',
    type: merchant?.type || '',
    email: merchant?.contactEmail || '',
    phone: merchant?.phone || '',
    address: typeof merchant?.address === 'string' ? merchant.address : ''
  });

  // Merchant profile is loaded from the backend after render (stored data may be stale): sync the form when it arrives
  useEffect(() => {
    if (!merchant) return;
    setFormData((prev) => ({
      ...prev,
      name: merchant.name || '',
      type: merchant.type || prev.type,
      email: merchant.contactEmail || '',
      phone: merchant.phone || '',
      address: typeof merchant.address === 'string' ? merchant.address : '',
    }));
  }, [merchant]);

  const handleSave = async () => {
    // Match backend validation (UpdateMerchantDto: businessNameAr 2-100, contactPhone, contactEmail)
    const name = formData.name.trim();
    if (name.length < 2 || name.length > 100) {
      showToast('error', 'اسم المتجر يجب أن يكون من 2 إلى 100 حرف');
      return;
    }
    if (formData.phone && !/^\+?[0-9]{10,15}$/.test(formData.phone)) {
      showToast('error', 'رقم الهاتف يجب أن يكون من 10 إلى 15 رقماً ويمكن أن يبدأ بـ +');
      return;
    }
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      showToast('error', 'البريد الإلكتروني غير صالح');
      return;
    }
    setIsLoading(true);
    try {
      await updateProfile({
        businessNameAr: name,
        // null clears the contact email (backend: @IsOptional() @IsEmail(), nullable column)
        contactEmail: formData.email.trim() || null,
        contactPhone: formData.phone || undefined,
        address: formData.address || undefined,
      });
      showToast('success', 'تم حفظ بيانات المتجر');
    } catch (error) {
      console.error('Failed to update store:', error);
      showToast('error', getErrorMessage(error, 'فشل في حفظ بيانات المتجر'), 6000);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
      <div className="p-6 border-b border-outline-variant">
        <h2 className="text-xl font-bold text-on-surface">بيانات المتجر</h2>
        <p className="text-sm text-on-surface-variant">معلومات متجرك وبيانات الاتصال</p>
      </div>

      <div className="p-6 space-y-6">
        {/* Store Logo */}
        <div className="flex items-center gap-6">
          <div className="w-24 h-24 bg-surface-container-low rounded-full flex items-center justify-center border-2 border-dashed border-outline-variant overflow-hidden">
            {/* Logo from the backend (logoUrl) when set; uploading is not supported (the backend accepts a URL only, no upload endpoint) */}
            {merchant?.logo ? (
              <img src={merchant.logo} alt="شعار المتجر" className="w-full h-full object-cover" />
            ) : (
              <Icon name="store" size={32} className="text-primary" />
            )}
          </div>
          <div>
            <h3 className="font-bold text-on-surface mb-1">شعار المتجر</h3>
            <p className="text-sm text-on-surface-variant mb-2">سيظهر على الإيصالات وروابط الدفع</p>
            <Button variant="outline" size="sm" leftIcon={<Icon name="upload" size={16} />} disabled>
              رفع شعار (قريباً)
            </Button>
          </div>
        </div>

        {/* Form Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              اسم المتجر
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              نوع النشاط
            </label>
            {/* businessType cannot be updated (not in UpdateMerchantDto) and is free text from registration: read-only */}
            <input
              type="text"
              value={businessTypeLabels[formData.type] || formData.type || '-'}
              readOnly
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 cursor-not-allowed"
            />
            <p className="text-xs text-on-surface-variant mt-1">نوع النشاط يُحدد عند التسجيل ولا يمكن تعديله</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Icon name="mail" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              رقم الهاتف
            </label>
            <div className="relative">
              <Icon name="call" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
              <input
                type="tel"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4 font-numbers"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-on-surface mb-2">
              العنوان
            </label>
            <div className="relative">
              <Icon name="location_on" className="absolute start-3 top-3 text-on-surface-variant" size={20} />
              <textarea
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                rows={3}
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4 resize-none"
              />
            </div>
          </div>
        </div>

        {/* Store ID */}
        <div className="bg-surface-container-low rounded-np-md p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-on-surface-variant mb-1">معرف المتجر</p>
              <p className="font-mono text-lg font-bold text-on-surface">{merchant?.id || '-'}</p>
            </div>
            <div>
              <p className="text-sm font-medium text-on-surface-variant mb-1">نوع الباقة</p>
              <p className="font-mono text-lg font-bold text-on-surface">{merchant?.plan === 'enterprise' ? 'Enterprise' : 'POS'}</p>
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end pt-4 border-t border-outline-variant">
          <Button
            leftIcon={isLoading ? <Icon name="progress_activity" size={20} className="animate-spin" /> : <Icon name="save" size={20} />}
            onClick={handleSave}
            disabled={isLoading}
          >
            {isLoading ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================
// Security tab
// ============================================

const PIN_PATTERN = /^\d{4,6}$/;
const OTP_PATTERN = /^\d{4,8}$/;
const DIGITS_ONLY = /\D/g;

const securityInputClass =
  'w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 font-numbers';

function formatSecurityDate(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('ar-SY-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function deviceIconName(type?: string): 'desktop_windows' | 'mobile' {
  const t = (type || '').toLowerCase();
  return t === 'web' || t === 'desktop' || t === 'browser' ? 'desktop_windows' : 'mobile';
}

/** Confirmation dialog for destructive security actions */
function SecurityConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  isBusy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  isBusy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      hideClose={isBusy}
      dismissible={!isBusy}
      footer={
        <>
          <Button variant="outline" className="flex-1" onClick={onClose} disabled={isBusy}>
            إلغاء
          </Button>
          <Button variant="danger" className="flex-1" onClick={onConfirm} isLoading={isBusy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <p className="type-body-medium text-on-surface-variant">{description}</p>
    </Dialog>
  );
}

/** Two-step PIN change: request OTP, then confirm with OTP + current PIN + new PIN */
function ChangePinDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { showToast } = useToast();
  const [step, setStep] = useState<1 | 2>(1);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [form, setForm] = useState({ otp: '', currentPin: '', newPin: '', confirmNewPin: '' });

  useEffect(() => {
    if (!open) return;
    setStep(1);
    setIsBusy(false);
    setError(null);
    setNotice(null);
    setForm({ otp: '', currentPin: '', newPin: '', confirmNewPin: '' });
  }, [open]);

  const setField = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value.replace(DIGITS_ONLY, '') }));
  };

  const requestOtp = async () => {
    setIsBusy(true);
    setError(null);
    try {
      await authService.requestPinChangeOtp();
      setForm({ otp: '', currentPin: '', newPin: '', confirmNewPin: '' });
      setNotice(null);
      setStep(2);
      showToast('success', 'تم إرسال رمز التحقق');
    } catch (err) {
      setError(getErrorMessage(err, 'فشل في إرسال رمز التحقق'));
    } finally {
      setIsBusy(false);
    }
  };

  const validate = (): string | null => {
    if (!OTP_PATTERN.test(form.otp)) return 'رمز التحقق يجب أن يتكون من 4 إلى 8 أرقام';
    if (!PIN_PATTERN.test(form.currentPin)) return 'الرمز السري الحالي يجب أن يتكون من 4 إلى 6 أرقام';
    if (!PIN_PATTERN.test(form.newPin)) return 'الرمز السري الجديد يجب أن يتكون من 4 إلى 6 أرقام';
    if (form.newPin !== form.confirmNewPin) return 'الرمز السري الجديد وتأكيده غير متطابقين';
    if (form.newPin === form.currentPin) return 'الرمز السري الجديد يجب أن يختلف عن الحالي';
    return null;
  };

  const confirmChange = async () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setIsBusy(true);
    setError(null);
    setNotice(null);
    try {
      await authService.changePinWithOtp(form.otp, form.currentPin, form.newPin, form.confirmNewPin);
      showToast('success', 'تم تغيير الرمز السري بنجاح');
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'فشل في تغيير الرمز السري'));
      if (err instanceof ApiError && err.statusCode === 401) {
        // The backend invalidates the OTP when the current PIN is wrong: a new code is required
        setForm({ otp: '', currentPin: '', newPin: '', confirmNewPin: '' });
        setNotice('تم إبطال رمز التحقق. اطلب رمزاً جديداً ثم أعد المحاولة.');
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="تغيير الرمز السري"
      description={step === 1 ? 'سنرسل رمز تحقق لتأكيد العملية' : 'أدخل رمز التحقق والرمز السري الحالي والجديد'}
      size="md"
      hideClose={isBusy}
      dismissible={!isBusy}
      footer={
        step === 1 ? (
          <>
            <Button variant="outline" className="flex-1" onClick={onClose} disabled={isBusy}>
              إلغاء
            </Button>
            <Button className="flex-1" onClick={requestOtp} isLoading={isBusy}>
              إرسال رمز التحقق
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" className="flex-1" onClick={onClose} disabled={isBusy}>
              إلغاء
            </Button>
            <Button className="flex-1" onClick={confirmChange} isLoading={isBusy}>
              تغيير الرمز
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {step === 1 ? (
          <p className="type-body-medium text-on-surface-variant">
            لتغيير الرمز السري سيتم إرسال رمز تحقق إلى حسابك، ثم ستحتاج لإدخاله مع الرمز السري الحالي.
          </p>
        ) : (
          <>
            <div>
              <label htmlFor="pin-otp" className="mb-2 block type-body-small text-on-surface">رمز التحقق</label>
              <input
                id="pin-otp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                value={form.otp}
                onChange={(e) => setField('otp', e.target.value)}
                disabled={isBusy}
                className={securityInputClass}
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={requestOtp}
                  disabled={isBusy}
                  className="type-body-small text-on-surface underline disabled:opacity-38"
                >
                  إعادة إرسال رمز التحقق
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setError(null);
                    setNotice(null);
                  }}
                  disabled={isBusy}
                  className="type-body-small text-on-surface-variant underline disabled:opacity-38"
                >
                  رجوع
                </button>
              </div>
            </div>
            <div>
              <label htmlFor="pin-current" className="mb-2 block type-body-small text-on-surface">الرمز السري الحالي</label>
              <input
                id="pin-current"
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                maxLength={6}
                value={form.currentPin}
                onChange={(e) => setField('currentPin', e.target.value)}
                disabled={isBusy}
                className={securityInputClass}
              />
            </div>
            <div>
              <label htmlFor="pin-new" className="mb-2 block type-body-small text-on-surface">الرمز السري الجديد</label>
              <input
                id="pin-new"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={form.newPin}
                onChange={(e) => setField('newPin', e.target.value)}
                disabled={isBusy}
                className={securityInputClass}
              />
              <p className="mt-1 type-body-small text-on-surface-variant">من 4 إلى 6 أرقام</p>
            </div>
            <div>
              <label htmlFor="pin-confirm" className="mb-2 block type-body-small text-on-surface">تأكيد الرمز السري الجديد</label>
              <input
                id="pin-confirm"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                maxLength={6}
                value={form.confirmNewPin}
                onChange={(e) => setField('confirmNewPin', e.target.value)}
                disabled={isBusy}
                className={securityInputClass}
              />
            </div>
          </>
        )}

        {notice && <p className="type-body-small text-on-surface-variant">{notice}</p>}
        {error && (
          <p role="alert" className="type-body-small text-error">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

function SecurityListState({
  isLoading,
  error,
  isEmpty,
  emptyText,
  onRetry,
}: {
  isLoading: boolean;
  error: string | null;
  isEmpty: boolean;
  emptyText: string;
  onRetry: () => void;
}) {
  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-3 text-sm text-on-surface-variant">
        <Icon name="progress_activity" size={20} className="animate-spin" />
        جاري التحميل...
      </div>
    );
  }
  if (error) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 py-2">
        <p className="text-sm text-error">{error}</p>
        <Button variant="outline" size="sm" leftIcon={<Icon name="refresh" size={16} />} onClick={onRetry}>
          إعادة المحاولة
        </Button>
      </div>
    );
  }
  if (isEmpty) {
    return <p className="py-2 text-sm text-on-surface-variant">{emptyText}</p>;
  }
  return null;
}

function SecuritySettings() {
  const { showToast } = useToast();

  const [currentSession, setCurrentSession] = useState<CurrentSessionInfo | null>(null);

  const [sessions, setSessions] = useState<UserSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState<string | null>(null);

  const [devices, setDevices] = useState<UserDevice[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(true);
  const [devicesError, setDevicesError] = useState<string | null>(null);

  const [showPinDialog, setShowPinDialog] = useState(false);
  const [showEndAllDialog, setShowEndAllDialog] = useState(false);
  const [isEndingSessions, setIsEndingSessions] = useState(false);
  const [sessionToRevoke, setSessionToRevoke] = useState<UserSession | null>(null);
  const [isRevoking, setIsRevoking] = useState(false);
  const [deviceToRemove, setDeviceToRemove] = useState<UserDevice | null>(null);
  const [isRemovingDevice, setIsRemovingDevice] = useState(false);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const [list, current] = await Promise.all([authService.getSessions(), authService.getCurrentSession()]);
      setSessions(list);
      setCurrentSession(current);
    } catch (error) {
      setSessionsError(getErrorMessage(error, 'تعذّر تحميل الجلسات النشطة'));
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const loadDevices = useCallback(async () => {
    setDevicesLoading(true);
    setDevicesError(null);
    try {
      const [list, current] = await Promise.all([authService.getDevices(), authService.getCurrentSession()]);
      setDevices(list);
      setCurrentSession(current);
    } catch (error) {
      setDevicesError(getErrorMessage(error, 'تعذّر تحميل الأجهزة المرتبطة'));
    } finally {
      setDevicesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
    void loadDevices();
  }, [loadSessions, loadDevices]);

  const handleEndAllSessions = async () => {
    setIsEndingSessions(true);
    try {
      const result = await authService.logoutAll();
      showToast('success', `تم إنهاء ${result.terminatedSessions} جلسة`);
      // All sessions are terminated (tokens already cleared): go to login
      window.location.href = import.meta.env.BASE_URL + 'login';
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنهاء الجلسات'), 6000);
      setShowEndAllDialog(false);
    } finally {
      setIsEndingSessions(false);
    }
  };

  const handleRevokeSession = async () => {
    if (!sessionToRevoke) return;
    setIsRevoking(true);
    try {
      await authService.revokeSession(sessionToRevoke.sessionId);
      showToast('success', 'تم إنهاء الجلسة');
      setSessionToRevoke(null);
      await loadSessions();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنهاء الجلسة'), 6000);
      setSessionToRevoke(null);
    } finally {
      setIsRevoking(false);
    }
  };

  const handleRemoveDevice = async () => {
    if (!deviceToRemove) return;
    setIsRemovingDevice(true);
    try {
      // The backend expects the device id string (not the row id)
      await authService.removeDevice(deviceToRemove.deviceId);
      showToast('success', 'تمت إزالة الجهاز');
      setDeviceToRemove(null);
      // Removing a device also ends its session: refresh both lists
      await Promise.all([loadDevices(), loadSessions()]);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إزالة الجهاز'), 6000);
      setDeviceToRemove(null);
    } finally {
      setIsRemovingDevice(false);
    }
  };

  return (
    <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
      <div className="p-6 border-b border-outline-variant">
        <h2 className="text-xl font-bold text-on-surface">الأمان</h2>
        <p className="text-sm text-on-surface-variant">إعدادات الأمان وحماية الحساب</p>
      </div>

      <div className="p-6 space-y-4">
        {/* Change PIN */}
        <div className="p-4 bg-surface-container-low rounded-np-md">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-bold text-on-surface mb-1">الرمز السري (PIN)</h3>
              <p className="text-sm text-on-surface-variant">رمز التحقق لتأكيد العمليات المالية</p>
            </div>
            <Button variant="outline" size="sm" leftIcon={<Icon name="lock" size={16} />} onClick={() => setShowPinDialog(true)}>
              تغيير
            </Button>
          </div>
        </div>

        {/* OTP Login: the backend requires OTP only for phone login; email and password login has no OTP */}
        <div className="p-4 bg-surface-container-low rounded-np-md">
          <div>
            <h3 className="font-bold text-on-surface mb-1">رمز التحقق عند الدخول</h3>
            <p className="text-sm text-on-surface-variant">تسجيل الدخول برقم الجوال يتطلب رمز OTP يُرسل برسالة SMS</p>
          </div>
        </div>

        {/* Active Sessions */}
        <div className="p-4 bg-surface-container-low rounded-np-md">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-bold text-on-surface">الجلسات النشطة</h3>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Icon name="refresh" size={16} />}
                onClick={() => void loadSessions()}
                disabled={sessionsLoading}
              >
                تحديث
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowEndAllDialog(true)}
                disabled={isEndingSessions}
              >
                {isEndingSessions ? 'جاري الإنهاء...' : 'إنهاء الكل'}
              </Button>
            </div>
          </div>
          <p className="text-sm text-on-surface-variant mb-3">
            سيتم تسجيل خروجك من جميع الأجهزة
          </p>

          <SecurityListState
            isLoading={sessionsLoading}
            error={sessionsError}
            isEmpty={sessions.length === 0}
            emptyText="لا توجد جلسات نشطة"
            onRetry={() => void loadSessions()}
          />

          {!sessionsLoading && !sessionsError && sessions.length > 0 && (
            <ul className="divide-y divide-outline-variant">
              {sessions.map((session) => {
                const isCurrent = session.sessionId === currentSession?.sessionId;
                return (
                  <li key={session.sessionId} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon name={deviceIconName(session.deviceType)} size={24} className="shrink-0 text-on-surface-variant" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-on-surface">{session.deviceName || 'جهاز غير معروف'}</p>
                          {isCurrent && <StatusBadge status="success">الجلسة الحالية</StatusBadge>}
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          عنوان IP: <bdi className="font-numbers">{session.ipAddress || '—'}</bdi>
                          {' • '}
                          آخر نشاط: <bdi className="font-numbers">{formatSecurityDate(session.lastActiveAt)}</bdi>
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isCurrent || !currentSession}
                      onClick={() => setSessionToRevoke(session)}
                    >
                      إنهاء
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Linked Devices */}
        <div className="p-4 bg-surface-container-low rounded-np-md">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="font-bold text-on-surface">الأجهزة المرتبطة</h3>
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Icon name="refresh" size={16} />}
              onClick={() => void loadDevices()}
              disabled={devicesLoading}
            >
              تحديث
            </Button>
          </div>

          <SecurityListState
            isLoading={devicesLoading}
            error={devicesError}
            isEmpty={devices.length === 0}
            emptyText="لا توجد أجهزة مرتبطة"
            onRetry={() => void loadDevices()}
          />

          {!devicesLoading && !devicesError && devices.length > 0 && (
            <ul className="divide-y divide-outline-variant">
              {devices.map((device) => {
                const isCurrent = device.deviceId === currentSession?.deviceId;
                return (
                  <li key={device.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Icon
                        name={device.deviceId.startsWith('web') ? 'desktop_windows' : 'mobile'}
                        size={24}
                        className="shrink-0 text-on-surface-variant"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-medium text-on-surface">{device.deviceName || 'جهاز غير معروف'}</p>
                          {isCurrent && <StatusBadge status="success">الجهاز الحالي</StatusBadge>}
                          {device.isPrimary && <StatusBadge status="info">أساسي</StatusBadge>}
                        </div>
                        <p className="text-xs text-on-surface-variant">
                          {[device.osVersion, device.appVersion].filter(Boolean).join(' • ') || '—'}
                          {' • '}
                          آخر استخدام: <bdi className="font-numbers">{formatSecurityDate(device.lastUsedAt)}</bdi>
                        </p>
                      </div>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Icon name="delete" size={16} />}
                      disabled={isCurrent || !currentSession}
                      onClick={() => setDeviceToRemove(device)}
                    >
                      إزالة
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <ChangePinDialog open={showPinDialog} onClose={() => setShowPinDialog(false)} />

      <SecurityConfirmDialog
        open={showEndAllDialog}
        title="إنهاء جميع الجلسات"
        description="سيتم تسجيل خروجك من جميع الأجهزة بما فيها هذا الجهاز، وستحتاج لتسجيل الدخول من جديد."
        confirmLabel="إنهاء الكل"
        isBusy={isEndingSessions}
        onConfirm={() => void handleEndAllSessions()}
        onClose={() => setShowEndAllDialog(false)}
      />

      <SecurityConfirmDialog
        open={sessionToRevoke !== null}
        title="إنهاء الجلسة"
        description={`سيتم تسجيل الخروج من الجهاز "${sessionToRevoke?.deviceName || 'غير معروف'}".`}
        confirmLabel="إنهاء الجلسة"
        isBusy={isRevoking}
        onConfirm={() => void handleRevokeSession()}
        onClose={() => setSessionToRevoke(null)}
      />

      <SecurityConfirmDialog
        open={deviceToRemove !== null}
        title="إزالة الجهاز"
        description={`سيتم إزالة الجهاز "${deviceToRemove?.deviceName || 'غير معروف'}" وإنهاء جلسته.`}
        confirmLabel="إزالة الجهاز"
        isBusy={isRemovingDevice}
        onConfirm={() => void handleRemoveDevice()}
        onClose={() => setDeviceToRemove(null)}
      />
    </div>
  );
}

function NotificationsSettings() {
  const [settings, setSettings] = useState({
    paymentNotifications: true,
    invoiceNotifications: true,
    refundNotifications: true,
    systemNotifications: false,
    emailNotifications: true,
    smsNotifications: false
  });

  const toggle = (key: keyof typeof settings) => {
    setSettings({ ...settings, [key]: !settings[key] });
  };

  const { showToast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  // Try to fetch saved settings from API
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { api } = await import('../services/api');
        const response = await api.get<any>('/notifications/settings');
        if (response.success && response.data) {
          setSettings(prev => ({ ...prev, ...response.data }));
        }
      } catch {
        // Use defaults if endpoint not available
      }
    };
    fetchSettings();
  }, []);

  const handleSaveNotifications = async () => {
    setIsSaving(true);
    try {
      const { api } = await import('../services/api');
      await api.patch('/notifications/settings', settings);
      showToast('success', 'تم حفظ إعدادات الإشعارات');
    } catch {
      showToast('error', 'فشل في حفظ الإعدادات');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
      <div className="p-6 border-b border-outline-variant">
        <h2 className="text-xl font-bold text-on-surface">الإشعارات</h2>
        <p className="text-sm text-on-surface-variant">تحكم في كيفية تلقي الإشعارات</p>
      </div>

      <div className="p-6 space-y-6">
        {/* Notification Types */}
        <div>
          <h3 className="font-bold text-on-surface mb-4">أنواع الإشعارات</h3>
          <div className="space-y-3">
            <ToggleSetting
              label="إشعارات الدفع"
              description="تنبيهات عند استلام دفعات جديدة"
              enabled={settings.paymentNotifications}
              onToggle={() => toggle('paymentNotifications')}
            />
            <ToggleSetting
              label="إشعارات الفواتير"
              description="تنبيهات عن الفواتير المستحقة والمدفوعة"
              enabled={settings.invoiceNotifications}
              onToggle={() => toggle('invoiceNotifications')}
            />
            <ToggleSetting
              label="إشعارات الاسترجاع"
              description="تنبيهات عند معالجة عمليات الاسترجاع"
              enabled={settings.refundNotifications}
              onToggle={() => toggle('refundNotifications')}
            />
            <ToggleSetting
              label="إشعارات النظام"
              description="تحديثات وأخبار المنصة"
              enabled={settings.systemNotifications}
              onToggle={() => toggle('systemNotifications')}
            />
          </div>
        </div>

        {/* Notification Channels */}
        <div className="pt-6 border-t border-outline-variant">
          <h3 className="font-bold text-on-surface mb-4">قنوات الإشعارات</h3>
          <div className="space-y-3">
            <ToggleSetting
              label="البريد الإلكتروني"
              description="إرسال الإشعارات عبر البريد"
              enabled={settings.emailNotifications}
              onToggle={() => toggle('emailNotifications')}
            />
            <ToggleSetting
              label="الرسائل النصية"
              description="إرسال الإشعارات عبر SMS"
              enabled={settings.smsNotifications}
              onToggle={() => toggle('smsNotifications')}
            />
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end pt-4 border-t border-outline-variant">
          <Button
            leftIcon={isSaving ? <Icon name="progress_activity" size={20} className="animate-spin" /> : <Icon name="save" size={20} />}
            onClick={handleSaveNotifications}
            disabled={isSaving}
          >
            {isSaving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </Button>
        </div>
      </div>
    </div>
  );
}

function BillingSettings() {
  const { merchant } = useAuth();
  const currentPlan = merchant?.plan || 'pos';

  return (
    <div className="space-y-6">
      {/* Current Plan */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
        <div className="p-6 border-b border-outline-variant">
          <h2 className="text-xl font-bold text-on-surface">الباقة الحالية</h2>
          <p className="text-sm text-on-surface-variant">معلومات اشتراكك وطرق الدفع</p>
        </div>

        <div className="p-6">
          <div className="bg-surface-container-low rounded-np-md p-6 border border-outline-variant">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-2xl font-bold text-on-surface mb-1">
                  {currentPlan === 'enterprise' ? 'Enterprise' : 'POS'}
                </h3>
                <p className="text-on-surface-variant">
                  {currentPlan === 'enterprise' ? 'للشركات الكبيرة' : 'للشركات الصغيرة'}
                </p>
              </div>
              <div className="text-end">
                {/* No billing backend yet (merchant-plans has no controller): no invented price */}
                <p className="text-lg font-bold text-on-surface-variant">غير متاح حالياً</p>
                <p className="text-sm text-on-surface-variant">سعر الاشتراك</p>
              </div>
            </div>

            {currentPlan === 'pos' ? (
              <Button fullWidth disabled>
                الترقية إلى Enterprise (قريباً)
              </Button>
            ) : (
              <div className="bg-surface-container-lowest/80 rounded-np-md p-4">
                <p className="text-sm text-on-surface-variant mb-2">
                  تاريخ التجديد التالي: <span className="font-bold text-on-surface-variant">غير متاح حالياً</span>
                </p>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled>
                    إلغاء الاشتراك
                  </Button>
                  <ComingSoonBadge />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Payment Method */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
        <div className="p-6 border-b border-outline-variant">
          <h2 className="text-xl font-bold text-on-surface">طريقة الدفع</h2>
        </div>

        <div className="p-6">
          <div className="bg-surface-container-low rounded-np-md p-4 mb-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-8 bg-ink-surface rounded-np-sm flex items-center justify-center">
                  <Icon name="credit_card" size={20} className="text-on-ink-surface" />
                </div>
                <div>
                  <p className="font-bold text-on-surface-variant">غير متاح حالياً</p>
                  <p className="text-sm text-on-surface-variant">تاريخ الانتهاء: —</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <ComingSoonBadge />
                <Button variant="outline" size="sm" disabled>
                  تعديل
                </Button>
              </div>
            </div>
          </div>

          <Button variant="outline" fullWidth disabled>
            إضافة طريقة دفع جديدة (قريباً)
          </Button>
        </div>
      </div>

      {/* Billing History */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
        <div className="p-6 border-b border-outline-variant">
          <h2 className="text-xl font-bold text-on-surface">سجل الفواتير</h2>
        </div>

        <div className="divide-y divide-outline-variant">
          {/* Placeholder rows only: the billing history has no backend source yet */}
          {[0, 1, 2].map((i) => (
            <div key={i} className="p-6 flex items-center justify-between hover:bg-surface-container-low transition-colors">
              <div>
                <p className="font-bold text-on-surface-variant">—</p>
                <p className="text-sm text-on-surface-variant">فاتورة شهرية</p>
              </div>
              <div className="text-end">
                <p className="font-bold text-on-surface-variant">—</p>
                <p className="text-sm text-on-surface-variant">غير متاح حالياً</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ReceiptSettings() {
  const { showToast } = useToast();
  // Real merchant data for the preview (placeholders when missing)
  const { merchant } = useAuth();
  const [isSaving, setIsSaving] = useState(false);
  const [settings, setSettings] = useState({
    showLogo: true,
    showAddress: true,
    showPhone: true,
    showEmail: false,
    footerText: 'شكراً لتعاملكم معنا',
    showQR: true
  });

  // Try to fetch saved settings from API
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { api } = await import('../services/api');
        const response = await api.get<any>('/merchant/receipt-settings');
        if (response.success && response.data) {
          setSettings(prev => ({ ...prev, ...response.data }));
        }
      } catch {
        // Use defaults if endpoint not available
      }
    };
    fetchSettings();
  }, []);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Settings */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
        <div className="p-6 border-b border-outline-variant">
          <h2 className="text-xl font-bold text-on-surface">تخصيص الإيصال</h2>
          <p className="text-sm text-on-surface-variant">خصص شكل الإيصالات المطبوعة</p>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <h3 className="font-bold text-on-surface mb-4">عناصر الإيصال</h3>
            <div className="space-y-3">
              <ToggleSetting
                label="إظهار الشعار"
                enabled={settings.showLogo}
                onToggle={() => setSettings({ ...settings, showLogo: !settings.showLogo })}
              />
              <ToggleSetting
                label="إظهار العنوان"
                enabled={settings.showAddress}
                onToggle={() => setSettings({ ...settings, showAddress: !settings.showAddress })}
              />
              <ToggleSetting
                label="إظهار الهاتف"
                enabled={settings.showPhone}
                onToggle={() => setSettings({ ...settings, showPhone: !settings.showPhone })}
              />
              <ToggleSetting
                label="إظهار البريد الإلكتروني"
                enabled={settings.showEmail}
                onToggle={() => setSettings({ ...settings, showEmail: !settings.showEmail })}
              />
              <ToggleSetting
                label="إظهار رمز QR"
                enabled={settings.showQR}
                onToggle={() => setSettings({ ...settings, showQR: !settings.showQR })}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-on-surface mb-2">
              نص التذييل
            </label>
            <textarea
              value={settings.footerText}
              onChange={(e) => setSettings({ ...settings, footerText: e.target.value })}
              rows={3}
              className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 resize-none"
              placeholder="أضف رسالة شكر أو ملاحظة"
            />
          </div>

          <div className="flex justify-end pt-4 border-t border-outline-variant">
            <Button
              leftIcon={isSaving ? <Icon name="progress_activity" size={20} className="animate-spin" /> : <Icon name="save" size={20} />}
              disabled={isSaving}
              onClick={async () => {
                setIsSaving(true);
                try {
                  const { api } = await import('../services/api');
                  await api.patch('/merchant/receipt-settings', settings);
                  showToast('success', 'تم حفظ إعدادات الإيصال');
                } catch {
                  showToast('error', 'فشل في حفظ الإعدادات');
                } finally {
                  setIsSaving(false);
                }
              }}
            >
              {isSaving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
            </Button>
          </div>
        </div>
      </div>

      {/* Preview */}
      <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest">
        <div className="p-6 border-b border-outline-variant">
          <h2 className="text-xl font-bold text-on-surface">معاينة</h2>
          <p className="text-sm text-on-surface-variant">شكل الإيصال النهائي</p>
        </div>

        <div className="p-6">
          <div className="bg-surface-container-lowest border border-outline-variant rounded-np-md p-8 font-mono text-sm">
            {/* Logo */}
            {settings.showLogo && (
              <div className="text-center mb-4">
                <div className="w-16 h-16 bg-surface-container-low rounded-full mx-auto flex items-center justify-center mb-2 overflow-hidden">
                  {merchant?.logo ? (
                    <img src={merchant.logo} alt="شعار المتجر" className="w-full h-full object-cover" />
                  ) : (
                    <Icon name="store" size={32} className="text-primary" />
                  )}
                </div>
                <h3 className="font-bold text-lg">{merchant?.name || 'اسم المتجر'}</h3>
              </div>
            )}

            {/* Store Info */}
            <div className="text-center mb-6 space-y-1 text-on-surface-variant">
              {settings.showAddress && <p>{(typeof merchant?.address === 'string' && merchant.address) || 'عنوان المتجر'}</p>}
              {settings.showPhone && <p className="font-numbers" dir="ltr">{merchant?.phone || '+963 XXX XXX XXX'}</p>}
              {settings.showEmail && <p>{merchant?.contactEmail || 'email@example.com'}</p>}
            </div>

            {/* Divider */}
            <div className="border-t-2 border-dashed border-outline-variant my-4"></div>

            {/* Transaction Details */}
            <div className="space-y-2 mb-4">
              <div className="flex justify-between">
                <span>التاريخ:</span>
                <span className="font-numbers">2026-01-20</span>
              </div>
              <div className="flex justify-between">
                <span>رقم العملية:</span>
                <span className="font-numbers">TXN-123456</span>
              </div>
              <div className="flex justify-between">
                <span>الطريقة:</span>
                <span>NFC</span>
              </div>
            </div>

            {/* Divider */}
            <div className="border-t-2 border-dashed border-outline-variant my-4"></div>

            {/* Amount */}
            <div className="flex justify-between text-lg font-bold mb-6">
              <span>المبلغ:</span>
              <span className="font-numbers">250,000 ل.س</span>
            </div>

            {/* QR Code */}
            {settings.showQR && (
              <div className="flex justify-center mb-4">
                <div className="w-24 h-24 bg-surface-container rounded-full flex items-center justify-center">
                  <span className="text-xs text-on-surface-variant">QR Code</span>
                </div>
              </div>
            )}

            {/* Footer */}
            {settings.footerText && (
              <div className="text-center text-on-surface-variant mt-4 pt-4 border-t border-outline-variant">
                {settings.footerText}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ToggleSetting({ label, description, enabled, onToggle }: {
  label: string;
  description?: string;
  enabled: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="flex items-center justify-between p-3 bg-surface-container-low rounded-np-md">
      <div className="flex-1">
        <p className="font-medium text-on-surface">{label}</p>
        {description && <p className="text-sm text-on-surface-variant">{description}</p>}
      </div>
      <button
        onClick={onToggle}
        className={`relative w-12 h-6 rounded-full transition-colors ${
          enabled ? 'bg-primary' : 'bg-surface-container-highest'
        }`}
      >
        <div
          className={`absolute top-0.5 start-0.5 w-5 h-5 bg-surface-container-lowest rounded-full transition-transform motion-reduce:transition-none ${
            enabled ? 'ltr:translate-x-6 rtl:-translate-x-6' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
