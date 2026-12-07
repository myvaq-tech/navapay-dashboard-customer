import { useState, useEffect } from 'react';

import { api } from '@/react-app/services/api';
import { Icon } from '@/react-app/components/ui/Icon';
import Button from '@/react-app/components/Button';

interface ActivityItem {
  id: string;
  action: string;
  entityType?: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface ActivityResponse {
  activities: ActivityItem[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const translateAction = (action: string): string => {
  const translations: Record<string, string> = {
    login: 'تسجيل دخول',
    logout: 'تسجيل خروج',
    transfer_created: 'إنشاء تحويل',
    transfer_completed: 'تحويل مكتمل',
    invoice_created: 'إنشاء فاتورة',
    invoice_paid: 'فاتورة مدفوعة',
    password_changed: 'تغيير كلمة المرور',
    pin_changed: 'تغيير رمز PIN',
    profile_updated: 'تحديث الملف الشخصي',
    device_added: 'إضافة جهاز جديد',
    bank_account_added: 'إضافة حساب بنكي',
    kyc_submitted: 'تقديم طلب KYC',
    card_created: 'إنشاء بطاقة',
    card_frozen: 'تجميد بطاقة',
    pos_payment: 'دفعة نقطة بيع',
    // Backend AuditAction values (uppercase)
    LOGIN_SUCCESS: 'تسجيل دخول',
    LOGIN_FAILED: 'محاولة دخول فاشلة',
    LOGOUT: 'تسجيل خروج',
    OTP_REQUESTED: 'طلب رمز تحقق',
    OTP_VERIFIED: 'تأكيد رمز التحقق',
    OTP_FAILED: 'فشل رمز التحقق',
    PIN_VERIFIED: 'تأكيد رمز PIN',
    PIN_FAILED: 'رمز PIN خاطئ',
    PIN_LOCKED: 'قفل رمز PIN',
    DEVICE_REGISTERED: 'إضافة جهاز جديد',
    DEVICE_REMOVED: 'إزالة جهاز',
    TRANSFER_INITIATED: 'بدء تحويل',
    TRANSFER_COMPLETED: 'تحويل مكتمل',
    TRANSFER_FAILED: 'تحويل فاشل',
    PAYMENT_INITIATED: 'بدء دفعة',
    PAYMENT_COMPLETED: 'دفعة مكتملة',
    PAYMENT_FAILED: 'دفعة فاشلة',
    REFUND_INITIATED: 'بدء استرداد',
    REFUND_COMPLETED: 'استرداد مكتمل',
    TOPUP_COMPLETED: 'شحن رصيد مكتمل',
    WITHDRAWAL_COMPLETED: 'سحب مكتمل',
    WALLET_CREATED: 'إنشاء محفظة',
    WALLET_FROZEN: 'تجميد المحفظة',
    WALLET_CLOSED: 'إغلاق المحفظة',
    KYC_SUBMITTED: 'تقديم طلب KYC',
    KYC_APPROVED: 'قبول طلب KYC',
    KYC_REJECTED: 'رفض طلب KYC',
    LIMIT_CHANGED: 'تغيير الحدود',
    SETTINGS_UPDATED: 'تحديث الإعدادات',
    PASSWORD_CHANGED: 'تغيير كلمة المرور',
    TOTP_ENABLED: 'تفعيل المصادقة الثنائية',
    TOTP_DISABLED: 'تعطيل المصادقة الثنائية',
    API_KEY_CREATED: 'إنشاء مفتاح API',
    API_KEY_REVOKED: 'إلغاء مفتاح API',
    SESSION_TERMINATED: 'إنهاء جلسة',
    FRAUD_ALERT: 'تنبيه احتيال',
    FRAUD_BLOCKED: 'حظر عملية مشبوهة',
  };
  return translations[action] || action;
};

const getDeviceIcon = (userAgent?: string) => {
  if (!userAgent) return <Icon name="language" className="w-4 h-4" />;
  const lower = userAgent.toLowerCase();
  if (lower.includes('android') || lower.includes('iphone') || lower.includes('mobile')) {
    return <Icon name="mobile" className="w-4 h-4" />;
  }
  return <Icon name="desktop_windows" className="w-4 h-4" />;
};

export default function ActivityLog() {
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loadError, setLoadError] = useState(false);

  const fetchActivity = async (p: number) => {
    setLoading(true);
    setLoadError(false);
    try {
      // Backend responses are wrapped { success, data }; keep the unwrapped shape as a fallback
      const raw = await api.get<ActivityResponse | ActivityItem[] | { success?: boolean; data?: ActivityResponse | ActivityItem[] }>('/users/activity', { page: p, limit: 30 });
      const res = raw && !Array.isArray(raw) && 'data' in raw && raw.data ? raw.data : raw;
      if (res && !Array.isArray(res) && 'activities' in res && res.activities) {
        setActivities(res.activities);
        setTotalPages(res.pagination?.totalPages || 1);
      } else if (Array.isArray(res)) {
        setActivities(res);
      }
    } catch {
      // Endpoint unavailable: show an error state instead of an empty log
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchActivity(page); }, [page]);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return {
      date: d.toLocaleDateString('ar-SY-u-nu-latn', { year: 'numeric', month: 'short', day: 'numeric' }),
      time: d.toLocaleTimeString('ar-SY-u-nu-latn', { hour: '2-digit', minute: '2-digit' }),
    };
  };

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-on-surface flex items-center gap-3">
              <Icon name="show_chart" className="w-7 h-7 text-primary" />
              سجل النشاط
            </h1>
            <p className="text-on-surface-variant mt-1">تتبع جميع الأنشطة على حسابك</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => fetchActivity(page)}
            disabled={loading}
            leftIcon={<Icon name="refresh" size={20} className={loading ? 'animate-spin' : undefined} />}
          >
            تحديث
          </Button>
        </div>

        {/* Activity List */}
        {loading ? (
          <div className="flex items-center justify-center p-12">
            <Icon name="progress_activity" className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : activities.length === 0 ? (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-12 text-center">
            <Icon name="show_chart" className="w-12 h-12 text-outline mx-auto mb-4" />
            <p className="text-on-surface-variant">{loadError ? 'تعذر تحميل سجل النشاط، حاول مرة أخرى لاحقاً' : 'لا توجد أنشطة مسجلة'}</p>
          </div>
        ) : (
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
            <div className="divide-y divide-outline-variant">
              {activities.map(item => {
                const { date, time } = formatDate(item.createdAt);
                return (
                  <div key={item.id} className="flex items-center gap-4 p-4 hover:bg-surface-container-low transition">
                    <div className="w-10 h-10 bg-surface-container rounded-full flex items-center justify-center text-primary">
                      {getDeviceIcon(item.userAgent)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-on-surface">{translateAction(item.action)}</p>
                      <div className="flex items-center gap-3 text-xs text-on-surface-variant mt-1">
                        {item.ipAddress && <span className="font-mono">{item.ipAddress}</span>}
                        {item.entityType && <span>{item.entityType}</span>}
                      </div>
                    </div>
                    <div className="text-end">
                      <p className="text-sm text-on-surface-variant">{time}</p>
                      <p className="text-xs text-on-surface-variant">{date}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3">
            <Button variant="secondary" size="sm" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1}>
              السابق
            </Button>
            <span className="type-body-medium text-on-surface-variant font-numbers">{page} / {totalPages}</span>
            <Button variant="secondary" size="sm" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
              التالي
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
