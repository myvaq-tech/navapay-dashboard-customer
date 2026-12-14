import { useState, useEffect, useRef, useCallback } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { QRCodeSVG } from 'qrcode.react';
import Button from '@/react-app/components/Button';
import { posService, POSPaymentSession, RecentCustomer, getErrorMessage } from '../services';
import { useToast } from '../contexts/ToastContext';
import { Icon } from '@/react-app/components/ui/Icon';

type PaymentMethod = 'unified' | 'qr-scan' | 'phone' | null;

// History guard (B07): each payment step owns one history entry (/pos?step=...), so the browser back button
// runs the same action as that screen's own back / cancel button instead of leaving POS mid-payment.
const stepDepth = (method: PaymentMethod) => (method === null ? 0 : method === 'unified' ? 1 : 2);
const readStep = (search: string): PaymentMethod => {
  const step = new URLSearchParams(search).get('step');
  return step === 'unified' || step === 'qr-scan' || step === 'phone' ? step : null;
};

// النواة تقبل مبلغاً يرسله الدافع بدل مبلغ رمز QR، لذلك لا نعتبر الدفعة ناجحة إلا إذا طابق المبلغ المطلوب
const isPaidAmountMatching = (paidAmount: number, requestedAmount: string) =>
  Math.abs(paidAmount - (parseInt(requestedAmount) || 0)) < 0.01;

// بيانات العملية المكتملة التي تُمرَّر لصفحة النجاح (/pos/success)
interface POSSuccessData {
  transactionId?: string;
  amount: number;
  customerName?: string;
}

// الثواني المتبقية حتى expiresAt الذي يُرجعه الخادم عند إنشاء الجلسة
const getSecondsLeft = (expiresAt?: string) => {
  const expiresAtMs = expiresAt ? new Date(expiresAt).getTime() : NaN;
  if (Number.isNaN(expiresAtMs)) return null;
  return Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
};

// فحص حالة الدفع كل ثانيتين: لا toast لكل خطأ عابر، بل تحذير واحد بعد 3 إخفاقات متتالية (ويستمر الفحص)، ونجاح واحد يصفّر العدّاد
const POLL_FAILURES_BEFORE_WARNING = 3;

// المعالجان ثابتا الهوية كي لا يُعاد إنشاء مؤقّت الفحص عند كل إعادة رسم
function usePollFailureWarning(showToast: (type: 'warning', message: string, duration?: number) => void) {
  const failures = useRef(0);
  const warned = useRef(false);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;
  const onPollSuccess = useCallback(() => {
    failures.current = 0;
    warned.current = false;
  }, []);
  const onPollFailure = useCallback((error: unknown) => {
    failures.current += 1;
    if (failures.current >= POLL_FAILURES_BEFORE_WARNING && !warned.current) {
      warned.current = true;
      showToastRef.current('warning', getErrorMessage(error, 'تعذّر التحقق من حالة الدفع، سيُعاد المحاولة تلقائياً'), 6000);
    }
  }, []);
  return { onPollSuccess, onPollFailure };
}

export default function POS() {
  const navigate = useNavigate();
  const [amount, setAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(null);
  const location = useLocation();
  const paymentMethodRef = useRef<PaymentMethod>(null);
  paymentMethodRef.current = paymentMethod;
  // Entries this page pushed (so a step-back never leaves the app), and a flag set while the browser already popped
  const pushedSteps = useRef(0);
  const poppedByBrowser = useRef(false);
  // The unified screen registers its existing cancel handler (cancels the session) here
  const unifiedBackRef = useRef<(() => void) | null>(null);

  const goToStep = (next: PaymentMethod) => {
    const from = paymentMethodRef.current;
    setPaymentMethod(next);
    if (stepDepth(next) > stepDepth(from)) {
      navigate(`/pos?step=${next}`);
      pushedSteps.current += 1;
    } else if (stepDepth(next) < stepDepth(from)) {
      if (poppedByBrowser.current) {
        poppedByBrowser.current = false;
      } else if (pushedSteps.current > 0) {
        pushedSteps.current -= 1;
        navigate(-1);
      } else {
        navigate(next ? `/pos?step=${next}` : '/pos', { replace: true });
      }
    }
  };

  // A step in the URL without its screen (reload, or back from /pos/success) → plain keypad
  useEffect(() => {
    if (readStep(location.search) !== null && paymentMethodRef.current === null) {
      navigate('/pos', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Browser back while on a payment step → run that screen's own back action
  useEffect(() => {
    const urlStep = readStep(location.search);
    const current = paymentMethodRef.current;
    if (stepDepth(urlStep) >= stepDepth(current)) return;
    poppedByBrowser.current = true;
    pushedSteps.current = Math.max(0, pushedSteps.current - 1);
    if (current === 'unified') {
      if (unifiedBackRef.current) unifiedBackRef.current();
      else goToStep(null);
    } else {
      goToStep('unified');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  const goToSuccess = (data: POSSuccessData) => {
    navigate('/pos/success', { state: { ...data, timestamp: new Date().toISOString() } });
  };

  // sessionId متاح فقط بعد إنشاء جلسة الدفع (شاشة UnifiedPayment) → يفعّل polling في CustomerDisplay
  const openCustomerDisplay = (sessionId?: string) => {
    const params = new URLSearchParams();
    if (sessionId) params.set('session', sessionId);
    if (amount !== '0') params.set('amount', String(parseInt(amount) || 0));
    const query = params.toString();
    window.open(`${import.meta.env.BASE_URL}pos/customer-display${query ? `?${query}` : ''}`, '_blank');
  };

  const formatAmount = (value: string) => {
    const num = parseInt(value) || 0;
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(num);
  };

  const handleNumberClick = (num: string) => {
    if (amount === '0') {
      setAmount(num);
    } else if (amount.length < 10) {
      setAmount(amount + num);
    }
  };

  const handleBackspace = () => {
    if (amount.length === 1) {
      setAmount('0');
    } else {
      setAmount(amount.slice(0, -1));
    }
  };

  const handleClear = () => {
    setAmount('0');
  };

  const handleCollect = () => {
    if (amount === '0') return;
    goToStep('unified');
  };

  // Unified payment → NFC + QR (default)
  if (paymentMethod === 'unified') {
    return (
      <UnifiedPayment
        amount={amount}
        onBack={() => goToStep(null)}
        onSuccess={goToSuccess}
        onSwitchMethod={(method: 'qr-scan' | 'phone') => goToStep(method)}
        onOpenCustomerDisplay={openCustomerDisplay}
        backRef={unifiedBackRef}
      />
    );
  }

  // QR Scan → camera to scan customer's QR
  if (paymentMethod === 'qr-scan') {
    return <QRScanPayment amount={amount} onBack={() => goToStep('unified')} onSuccess={goToSuccess} />;
  }

  // Phone → enter customer phone number
  if (paymentMethod === 'phone') {
    return <PhonePayment amount={amount} onBack={() => goToStep('unified')} onSuccess={goToSuccess} />;
  }

  return (
    <div className="bg-surface-container-low p-4">
      {/* Header */}
      <div className="max-w-2xl mx-auto mb-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold text-primary">نقطة البيع</h1>
          <div className="flex items-center gap-2">
            <button
              onClick={() => openCustomerDisplay()}
              className="p-2.5 text-primary hover:bg-surface-container-low rounded-full transition-colors"
              title="شاشة العميل"
            >
              <Icon name="desktop_windows" size={22} />
            </button>
            <button
              onClick={() => navigate('/pos/history')}
              className="p-2.5 text-primary hover:bg-surface-container-low rounded-full transition-colors"
              title="السجل"
            >
              <Icon name="history" size={22} />
            </button>
          </div>
        </div>
      </div>

      {/* Main POS Interface */}
      <div className="max-w-2xl mx-auto">
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          {/* Amount Display */}
          <div className="bg-ink-surface p-8 md:p-10 text-center relative overflow-hidden">
            <div className="absolute top-[-30%] start-[-15%] w-[200px] h-[200px] bg-on-ink-surface/5 rounded-full" />
            <div className="absolute bottom-[-20%] end-[-10%] w-[150px] h-[150px] bg-on-ink-surface/5 rounded-full" />

            <p className="text-on-ink-surface/60 text-sm font-medium mb-3 relative z-10">المبلغ المطلوب</p>
            <div className="relative z-10">
              <p className={`text-on-ink-surface font-bold font-numbers mb-2 transition-all duration-200 ${
                amount === '0' ? 'text-4xl md:text-5xl text-on-ink-surface/40' : 'text-5xl md:text-6xl'
              }`}>
                {formatAmount(amount)}
              </p>
            </div>
            <p className="text-on-ink-surface/50 text-base font-medium relative z-10">ليرة سورية</p>
          </div>

          {/* Numpad */}
          <div className="p-5 md:p-6 bg-surface-container-low">
            <div className="grid grid-cols-3 gap-2.5 mb-3">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
                <button
                  key={num}
                  onClick={() => handleNumberClick(num)}
                  className="h-14 md:h-16 bg-surface-container-lowest hover:bg-surface-container-low active:bg-surface-container active:scale-[0.97] rounded-full text-2xl font-bold text-on-surface transition-all duration-150 border border-outline-variant select-none"
                >
                  {num}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2.5 mb-5">
              <button
                onClick={handleClear}
                className="h-14 md:h-16 bg-error-container hover:bg-error-container active:bg-error-container active:scale-[0.97] rounded-full text-lg font-bold text-error transition-all duration-150 border border-error/30 select-none"
              >
                C
              </button>
              <button
                onClick={() => handleNumberClick('0')}
                className="h-14 md:h-16 bg-surface-container-lowest hover:bg-surface-container-low active:bg-surface-container active:scale-[0.97] rounded-full text-2xl font-bold text-on-surface transition-all duration-150 border border-outline-variant select-none"
              >
                0
              </button>
              <button
                aria-label="حذف آخر رقم"
                onClick={handleBackspace}
                className="h-14 md:h-16 bg-surface-container-lowest hover:bg-surface-container-low active:bg-surface-container active:scale-[0.97] rounded-full transition-all duration-150 border border-outline-variant flex items-center justify-center select-none"
              >
                <Icon name="backspace" size={22} className="text-on-surface-variant" />
              </button>
            </div>

            {/* Collect Button */}
            <Button
              fullWidth
              size="lg"
              onClick={handleCollect}
              disabled={amount === '0'}
            >
              تحصيل المبلغ
            </Button>

            {/* Quick Actions */}
            <div className="grid grid-cols-4 gap-2.5 mt-5">
              {[
                { icon: 'restart_alt' as const, label: 'استرجاع', color: 'bg-surface-container text-on-surface-variant', path: '/transactions' },
                { icon: 'description' as const, label: 'فاتورة', color: 'bg-success-container text-success', path: '/invoices/create' },
                // No /pos/qr route exists yet: shown as coming soon instead of opening a blank page (B08)
                { icon: 'qr_code' as const, label: 'QR ثابت', color: 'bg-surface-container text-on-surface-variant', path: '/pos/qr', comingSoon: true },
                { icon: 'history' as const, label: 'آخر عملية', color: 'bg-surface-container-low text-primary', path: '/transactions' },
              ].map((action) => (
                <button
                  key={action.label}
                  onClick={() => navigate(action.path)}
                  disabled={'comingSoon' in action}
                  title={'comingSoon' in action ? 'قريباً' : undefined}
                  className="flex flex-col items-center gap-2 p-3 rounded-np-md transition-all duration-200 hover:-translate-y-0.5 bg-surface-container-lowest/60 border border-outline-variant disabled:opacity-38 disabled:cursor-not-allowed disabled:hover:translate-y-0"
                >
                  <div className={`w-10 h-10 ${action.color} rounded-full flex items-center justify-center`}>
                    <Icon name={action.icon} size={18} />
                  </div>
                  <span className="text-xs font-medium text-on-surface-variant">{action.label}</span>
                  {'comingSoon' in action && (
                    <span className="type-label-small text-on-surface-variant">قريباً</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Unified Payment Screen (NFC always active + QR displayed)
// ============================================================
function UnifiedPayment({
  amount,
  onBack,
  onSuccess,
  onSwitchMethod,
  onOpenCustomerDisplay,
  backRef,
}: {
  amount: string;
  onBack: () => void;
  onSuccess: (data: POSSuccessData) => void;
  onSwitchMethod: (method: 'qr-scan' | 'phone') => void;
  onOpenCustomerDisplay: (sessionId?: string) => void;
  /** Receives this screen's cancel handler so the browser back button can run it. */
  backRef?: { current: (() => void) | null };
}) {
  const [session, setSession] = useState<POSPaymentSession | null>(null);
  // يُحسب من expiresAt الخاص بالجلسة؛ 300 قيمة مبدئية فقط حتى تُنشأ الجلسة
  const [timer, setTimer] = useState(300);
  const [isCancelling, setIsCancelling] = useState(false);
  // فشل إنشاء الجلسة: نعرض الخطأ مع إعادة المحاولة بدل QR placeholder وعدّاد وهمي إلى الأبد
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const { showToast } = useToast();
  const { onPollSuccess, onPollFailure } = usePollFailureWarning(showToast);

  const formatAmount = (value: string) => {
    const num = parseInt(value) || 0;
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(num);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Create NFC payment session on mount (and on retry)
  useEffect(() => {
    let cancelled = false;
    const createSession = async () => {
      setSessionError(null);
      try {
        const paymentSession = await posService.createPaymentSession({
          amount: parseInt(amount),
          method: 'nfc'
        });
        if (!cancelled) setSession(paymentSession);
      } catch (error) {
        console.error('Failed to create payment session:', error);
        if (!cancelled) setSessionError(getErrorMessage(error, 'تعذّر إنشاء طلب الدفع'));
      }
    };

    createSession();
    return () => { cancelled = true; };
  }, [amount, retryKey]);

  // Poll session status + countdown timer
  useEffect(() => {
    if (!session) return;

    const checkStatus = async () => {
      try {
        const updated = await posService.checkSessionStatus(session.id);
        onPollSuccess();
        if (updated.status === 'completed' && !isPaidAmountMatching(updated.amount, amount)) {
          showToast('error', `المبلغ المدفوع (${new Intl.NumberFormat('ar-SY-u-nu-latn').format(updated.amount)} ل.س) لا يطابق المبلغ المطلوب`, 8000);
          onBack();
        } else if (updated.status === 'completed') {
          onSuccess({ transactionId: updated.transactionId, amount: updated.amount });
        } else if (updated.status === 'failed' || updated.status === 'expired') {
          onBack();
        }
      } catch (error) {
        console.error('Failed to check session status:', error);
        onPollFailure(error);
      }
    };

    const updateTimer = () => {
      const secondsLeft = getSecondsLeft(session.expiresAt);
      if (secondsLeft === null) {
        setTimer(prev => prev > 0 ? prev - 1 : 0);
        return;
      }
      setTimer(secondsLeft);
      // انتهت صلاحية الجلسة → نعود كما في حالة failed/expired
      if (secondsLeft === 0) {
        showToast('error', 'انتهت صلاحية طلب الدفع');
        onBack();
      }
    };

    updateTimer();
    const statusInterval = setInterval(checkStatus, 2000);
    const countdownInterval = setInterval(updateTimer, 1000);

    return () => {
      clearInterval(statusInterval);
      clearInterval(countdownInterval);
    };
  }, [session, onSuccess, onBack, amount, showToast, onPollSuccess, onPollFailure]);

  // زر الإلغاء: يلغي الجلسة بالخادم (DELETE /merchant/payments/sessions/:id) ثم يعود
  const handleCancel = async () => {
    if (!session) {
      onBack();
      return;
    }
    setIsCancelling(true);
    try {
      await posService.cancelSession(session.id);
    } catch {
      // الخادم يرفض الإلغاء إذا لم تُنشأ دفعة بعد (لا شيء لإلغائه) أو إذا اكتملت الدفعة — نتحقق من الحالة قبل العودة
      try {
        const latest = await posService.checkSessionStatus(session.id);
        if (latest.status === 'completed' && isPaidAmountMatching(latest.amount, amount)) {
          showToast('info', 'تعذّر الإلغاء لأن الدفعة اكتملت بالفعل');
          onSuccess({ transactionId: latest.transactionId, amount: latest.amount });
          return;
        }
      } catch {
        // تجاهل — نعود للشاشة السابقة
      }
    } finally {
      setIsCancelling(false);
    }
    onBack();
  };
  if (backRef) backRef.current = handleCancel;

  return (
    <div className="bg-surface-container-low p-4 flex items-center justify-center">
      <div className="w-full max-w-lg animate-scaleIn">
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest overflow-hidden">
          {/* Amount Header */}
          <div className="bg-ink-surface p-6 text-center relative overflow-hidden">
            <div className="absolute top-[-30%] start-[-15%] w-[150px] h-[150px] bg-on-ink-surface/5 rounded-full" />
            <p className="text-on-ink-surface/60 text-sm mb-1 relative z-10">المبلغ المطلوب</p>
            <p className="text-on-ink-surface text-4xl font-bold font-numbers relative z-10">
              {formatAmount(amount)} ل.س
            </p>
          </div>

          <div className="p-6 md:p-8">
            {sessionError && !session ? (
              /* Session creation failed: real error + retry instead of a permanent QR placeholder and a fake countdown */
              <div role="alert" className="text-center mb-6">
                <div className="w-16 h-16 mx-auto mb-4 bg-error-container text-error rounded-full flex items-center justify-center">
                  <Icon name="error" size={32} />
                </div>
                <h2 className="text-lg font-bold text-on-surface mb-1">تعذّر إنشاء طلب الدفع</h2>
                <p className="text-on-surface-variant text-sm mb-4">{sessionError}</p>
                <Button fullWidth leftIcon={<Icon name="refresh" size={18} />} onClick={() => setRetryKey((k) => k + 1)}>
                  إعادة المحاولة
                </Button>
              </div>
            ) : (
            <>
            {/* NFC Section - Primary */}
            <div className="text-center mb-6">
              {/* NFC Animation - Concentric Rings */}
              <div className="relative flex items-center justify-center mb-4" style={{ height: '160px' }}>
                {/* Outer pulsing rings */}
                <div className="absolute w-40 h-40 border-2 border-outline-variant rounded-full animate-ping opacity-10" style={{ animationDuration: '2s' }} />
                <div className="absolute w-32 h-32 border-2 border-outline-variant rounded-full animate-ping opacity-15" style={{ animationDuration: '2s', animationDelay: '0.4s' }} />
                <div className="absolute w-24 h-24 border-2 border-outline-variant rounded-full animate-ping opacity-20" style={{ animationDuration: '2s', animationDelay: '0.8s' }} />

                {/* Static rings */}
                <div className="absolute w-32 h-32 border border-outline-variant rounded-full" />
                <div className="absolute w-24 h-24 border border-outline-variant rounded-full" />

                {/* Center icon */}
                <div className="relative w-16 h-16 bg-ink-surface rounded-full flex items-center justify-center z-10">
                  <Icon name="mobile" size={28} className="text-on-ink-surface" />
                </div>

                {/* NFC badge */}
                <div className="absolute top-[50%] start-[50%] translate-x-[42px] -translate-y-[42px] z-20">
                  <div className="w-7 h-7 bg-success rounded-full flex items-center justify-center">
                    <Icon name="wifi" size={12} className="text-on-success" />
                  </div>
                </div>
              </div>

              <h2 className="text-lg font-bold text-on-surface mb-1">قرّب جوال العميل</h2>
              <p className="text-on-surface-variant text-sm flex items-center justify-center gap-1.5">
                <Icon name="progress_activity" size={14} className="animate-spin text-primary" />
                <span>NFC بانتظار الاتصال...</span>
              </p>
            </div>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-6">
              <div className="flex-1 h-px bg-surface-container-high" />
              <span className="text-xs text-on-surface-variant font-medium">أو امسح الرمز</span>
              <div className="flex-1 h-px bg-surface-container-high" />
            </div>

            {/* QR Code Section - Secondary */}
            <div className="flex justify-center mb-6">
              <div className="relative">
                <div className="absolute inset-0 bg-surface-container rounded-np-md scale-110" />
                <div className="relative bg-surface-container-lowest p-4 rounded-np-md border border-outline-variant">
                  {/* ألوان صريحة (أبيض/أسود) + quiet zone حتى يبقى الرمز قابلاً للمسح بغض النظر عن الثيم */}
                  {session?.qrCode ? (
                    <div className="w-44 h-44 rounded-np-sm overflow-hidden">
                      <QRCodeSVG
                        value={session.qrCode}
                        size={176}
                        bgColor="#ffffff" // ds-allow: QR يحتاج تبايناً ثابتاً (أبيض/أسود) ليبقى قابلاً للمسح في أي ثيم
                        fgColor="#000000" // ds-allow: QR يحتاج تبايناً ثابتاً (أبيض/أسود) ليبقى قابلاً للمسح في أي ثيم
                        marginSize={4}
                        title="رمز QR للدفع"
                      />
                    </div>
                  ) : (
                    <div className="w-44 h-44 bg-ink-surface rounded-np-sm flex items-center justify-center overflow-hidden">
                      <Icon name="qr_code" size={80} className="text-on-ink-surface/60" />
                    </div>
                  )}
                  <p className="text-center text-[10px] text-on-surface-variant mt-2 font-medium">NavaPay</p>
                </div>
              </div>
            </div>

            {/* Timer */}
            <div className="flex items-center justify-center gap-1.5 mb-5">
              <Icon name="schedule" size={14} className={timer < 60 ? 'text-error' : 'text-on-surface-variant'} />
              <span className={`text-sm font-numbers font-medium ${timer < 60 ? 'text-error' : 'text-on-surface-variant'}`}>
                {formatTime(timer)}
              </span>
            </div>
            </>
            )}

            {/* Alternative Methods */}
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => onSwitchMethod('qr-scan')}
                className="flex-1 flex items-center justify-center gap-2 p-3 border border-outline-variant hover:border-outline-variant hover:bg-surface-container-low rounded-np-md transition-all duration-200 text-sm"
              >
                <Icon name="photo_camera" size={16} className="text-on-surface-variant" />
                <span className="font-medium text-on-surface">مسح QR العميل</span>
              </button>
              <button
                onClick={() => onSwitchMethod('phone')}
                className="flex-1 flex items-center justify-center gap-2 p-3 border border-outline-variant hover:border-outline-variant hover:bg-surface-container-low rounded-np-md transition-all duration-200 text-sm"
              >
                <Icon name="call" size={16} className="text-on-surface-variant" />
                <span className="font-medium text-on-surface">رقم الجوال</span>
              </button>
            </div>

            {/* Customer Display — يمرّر ?session= ليعمل polling؛ معطّل حتى تُنشأ الجلسة */}
            <Button
              variant="outline"
              fullWidth
              className="mb-4"
              onClick={() => session && onOpenCustomerDisplay(session.id)}
              disabled={!session}
            >
              فتح شاشة العميل
            </Button>

            {/* Cancel */}
            <Button variant="outline" fullWidth onClick={handleCancel} disabled={isCancelling}>
              إلغاء
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// QR Scan Payment Component (Camera to scan customer's QR)
// ============================================================
function QRScanPayment({ amount, onBack }: { amount: string; onBack: () => void; onSuccess: (data: POSSuccessData) => void }) {
  const formatAmount = (value: string) => {
    const num = parseInt(value) || 0;
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(num);
  };

  return (
    <div className="bg-surface-container-low p-4 flex items-center justify-center">
      <div className="w-full max-w-md animate-scaleIn">
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-8">
          <p className="text-xl font-bold text-on-surface mb-6 text-center font-numbers">{formatAmount(amount)} ل.س</p>

          {/* Camera Preview with scanning animation */}
          <div className="relative bg-ink-surface rounded-np-md overflow-hidden mb-6 aspect-square">
            {/* Corner brackets (scan frame) */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="relative w-56 h-56">
                <div className="absolute top-0 end-0 w-8 h-8 border-t-4 border-e-4 border-on-ink-surface rounded-se-np-sm" />
                <div className="absolute top-0 start-0 w-8 h-8 border-t-4 border-s-4 border-on-ink-surface rounded-ss-np-sm" />
                <div className="absolute bottom-0 end-0 w-8 h-8 border-b-4 border-e-4 border-on-ink-surface rounded-ee-np-sm" />
                <div className="absolute bottom-0 start-0 w-8 h-8 border-b-4 border-s-4 border-on-ink-surface rounded-es-np-sm" />

                {/* Scanning line animation */}
                <div className="absolute inset-x-2 h-0.5 bg-on-ink-surface animate-scan-line" />
              </div>
            </div>

            {/* Center QR icon hint */}
            <div className="absolute inset-0 flex items-center justify-center opacity-20">
              <Icon name="qr_code_scanner" size={64} className="text-on-ink-surface" />
            </div>

            {/* Bottom instruction */}
            <div className="absolute bottom-0 end-0 start-0 bg-scrim/50 p-4 pt-8 text-center">
              <p className="text-on-ink-surface text-sm font-medium">وجّه الكاميرا نحو QR العميل</p>
            </div>
          </div>

          <Button variant="outline" fullWidth onClick={onBack}>
            رجوع
          </Button>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Phone Payment Component
// ============================================================
function PhonePayment({ amount, onBack, onSuccess }: { amount: string; onBack: () => void; onSuccess: (data: POSSuccessData) => void }) {
  const [phone, setPhone] = useState('');
  const [isWaiting, setIsWaiting] = useState(false);
  const [recentCustomers, setRecentCustomers] = useState<RecentCustomer[]>([]);
  const [session, setSession] = useState<POSPaymentSession | null>(null);
  const [customerName, setCustomerName] = useState('');
  // قائمة العملاء الأخيرين اختيارية: عند فشلها نعرض سطراً صغيراً بدل إخفائها بصمت (لا toast)
  const [recentCustomersError, setRecentCustomersError] = useState(false);
  const { showToast } = useToast();
  const { onPollSuccess, onPollFailure } = usePollFailureWarning(showToast);

  const formatAmount = (value: string) => {
    const num = parseInt(value) || 0;
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(num);
  };

  useEffect(() => {
    const fetchRecentCustomers = async () => {
      try {
        const customers = await posService.getRecentCustomers(5);
        setRecentCustomers(customers);
        setRecentCustomersError(false);
      } catch (error) {
        console.error('Failed to fetch recent customers:', error);
        setRecentCustomersError(true);
      }
    };

    fetchRecentCustomers();
  }, []);

  useEffect(() => {
    if (!session) return;

    const checkStatus = async () => {
      try {
        const updated = await posService.checkSessionStatus(session.id);
        onPollSuccess();
        if (updated.status === 'completed' && !isPaidAmountMatching(updated.amount, amount)) {
          showToast('error', `المبلغ المدفوع (${new Intl.NumberFormat('ar-SY-u-nu-latn').format(updated.amount)} ل.س) لا يطابق المبلغ المطلوب`, 8000);
          setIsWaiting(false);
          setSession(null);
        } else if (updated.status === 'completed') {
          onSuccess({ transactionId: updated.transactionId, amount: updated.amount, customerName: customerName || undefined });
        } else if (updated.status === 'failed' || updated.status === 'expired') {
          setIsWaiting(false);
          setSession(null);
        }
      } catch (error) {
        console.error('Failed to check session status:', error);
        onPollFailure(error);
      }
    };

    const interval = setInterval(checkStatus, 2000);
    return () => clearInterval(interval);
  }, [session, onSuccess, amount, showToast, customerName, onPollSuccess, onPollFailure]);

  const handleSubmit = async () => {
    setIsWaiting(true);
    try {
      const paymentSession = await posService.createPaymentSession({
        amount: parseInt(amount),
        method: 'phone',
        customerPhone: phone
      });
      setSession(paymentSession);
    } catch (error) {
      console.error('Failed to create payment session:', error);
      setIsWaiting(false);
      showToast('error', getErrorMessage(error, 'تعذّر إنشاء طلب الدفع'), 6000);
    }
  };

  const handleSelectCustomer = (customer: RecentCustomer) => {
    setPhone(customer.phone);
    setCustomerName(customer.name);
  };

  if (isWaiting) {
    return (
      <div className="bg-surface-container-low p-4 flex items-center justify-center">
        <div className="w-full max-w-md animate-scaleIn">
          <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-8 text-center">
            <p className="text-2xl font-bold text-on-surface mb-6 font-numbers">{formatAmount(amount)} ل.س</p>

            {/* Waiting animation */}
            <div className="relative w-24 h-24 mx-auto mb-6">
              <div className="absolute inset-0 bg-surface-container rounded-full animate-ping opacity-30" style={{ animationDuration: '2s' }} />
              <div className="absolute inset-0 bg-surface-container rounded-full" />
              <div className="absolute inset-3 bg-ink-surface rounded-full flex items-center justify-center">
                <Icon name="mobile" size={28} className="text-on-ink-surface" />
              </div>
            </div>

            <h2 className="text-xl font-bold text-on-surface mb-2">بانتظار الدفع من</h2>
            <p className="text-lg text-on-surface mb-1"><bdi>{customerName || phone}</bdi></p>
            <p className="text-on-surface-variant font-numbers mb-4"><bdi>{phone}</bdi></p>

            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-success-container text-success rounded-full text-sm font-medium mb-6">
              <Icon name="send" size={14} />
              <span>تم إرسال إشعار للعميل</span>
            </div>

            <div className="flex gap-3">
              <Button variant="outline" fullWidth onClick={() => {
                // Re-trigger payment notification to customer
                handleSubmit();
              }}>إعادة إرسال</Button>
              <Button variant="outline" fullWidth onClick={onBack}>رجوع</Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-surface-container-low p-4 flex items-center justify-center">
      <div className="w-full max-w-md animate-slideUp">
        <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-8">
          <p className="text-2xl font-bold text-on-surface mb-6 text-center font-numbers">{formatAmount(amount)} ل.س</p>

          <div className="mb-6">
            <label className="block text-sm font-medium text-on-surface mb-2">رقم جوال العميل</label>
            <div className="relative">
              <div className="absolute start-3 top-1/2 transform -translate-y-1/2">
                <div className="w-8 h-8 bg-surface-container-low rounded-full flex items-center justify-center">
                  <Icon name="call" size={16} className="text-primary" />
                </div>
              </div>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0912345678"
                className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-14 pe-4 font-numbers text-lg"
                dir="ltr"
              />
            </div>
          </div>

          {recentCustomersError && (
            <p className="text-xs text-on-surface-variant mb-6">تعذّر تحميل العملاء السابقين، يمكنك إدخال رقم الجوال يدوياً</p>
          )}

          {recentCustomers.length > 0 && (
            <div className="mb-6">
              <p className="text-sm font-medium text-on-surface mb-3">أو اختر من العملاء السابقين</p>
              <div className="space-y-2">
                {recentCustomers.map((customer) => (
                  <button
                    key={customer.id}
                    onClick={() => handleSelectCustomer(customer)}
                    className="w-full flex items-center gap-3 p-3 border border-outline-variant hover:border-outline-variant hover:bg-surface-container-low rounded-np-md transition-all duration-200 text-start"
                  >
                    <div className="w-10 h-10 bg-surface-container-low rounded-full flex items-center justify-center flex-shrink-0">
                      <Icon name="person" size={18} className="text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-on-surface text-sm truncate">{customer.name}</p>
                      <p className="text-on-surface-variant font-numbers text-xs"><bdi>{customer.phone}</bdi></p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <Button variant="outline" fullWidth onClick={onBack}>رجوع</Button>
            <Button fullWidth onClick={handleSubmit} disabled={!phone}>طلب الدفع</Button>
          </div>
        </div>
      </div>
    </div>
  );
}
