import { useState, useEffect } from 'react';
import CircleIconButton from '@/react-app/components/ui/CircleIconButton';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../contexts/AuthContext';
import { posService, POSPaymentSession } from '../services';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { Icon } from '@/react-app/components/ui/Icon';

type DisplayState = 'idle' | 'amount' | 'waiting' | 'success' | 'failed';

interface DisplayLocationState {
  sessionId?: string;
  amount?: number;
}

export default function CustomerDisplay() {
  const { user } = useAuth();
  const location = useLocation();
  const locationState = location.state as DisplayLocationState | undefined;
  // النافذة تُفتح من نقطة البيع عبر window.open مع ?session=<requestId>&amount=<amount> (لا يوجد location.state في نافذة جديدة)
  const [searchParams] = useSearchParams();
  const sessionId = locationState?.sessionId || searchParams.get('session') || undefined;
  const passedAmount = locationState?.amount || Number(searchParams.get('amount')) || 0;

  const [state, setState] = useState<DisplayState>('idle');
  const [amount, setAmount] = useState(passedAmount);
  const [session, setSession] = useState<POSPaymentSession | null>(null);
  const navigate = useNavigate();

  // This screen faces the customer: a small close control instead of a labelled back button into the dashboard.
  // It closes the window POS opened; if the browser refuses (screen opened directly), it returns to POS.
  const handleClose = () => {
    window.close();
    setTimeout(() => {
      if (!window.closed) navigate('/pos');
    }, 100);
  };

  const storeName = user?.merchantName || 'NavaPay';

  // Poll for session status if we have a session ID
  useEffect(() => {
    if (!sessionId) return;

    const checkStatus = async () => {
      try {
        const sessionData = await posService.checkSessionStatus(sessionId);
        setSession(sessionData);
        // الخادم يُرجع amount = null أثناء انتظار الدفع → نُبقي المبلغ المُمرَّر
        setAmount(sessionData.amount || passedAmount);

        if (sessionData.status === 'pending') {
          setState('amount');
        } else if (sessionData.status === 'completed') {
          setState('success');
        } else if (sessionData.status === 'failed' || sessionData.status === 'expired') {
          setState('failed');
        }
      } catch {
        setState('failed');
      }
    };

    checkStatus();
    const interval = setInterval(checkStatus, 2000);

    return () => clearInterval(interval);
  }, [sessionId, passedAmount]);

  // مبلغ بدون جلسة (فُتحت الشاشة من نقطة البيع بعد إدخال المبلغ) → نعرض المبلغ بدل العرض التجريبي
  useEffect(() => {
    if (sessionId || !passedAmount) return;
    setAmount(passedAmount);
    setState('amount');
  }, [sessionId, passedAmount]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  return (
    <div className="min-h-screen bg-ink-surface flex items-center justify-center p-8">
      <CircleIconButton icon="close" label="إغلاق شاشة العميل" onClick={handleClose} className="fixed top-4 end-4 z-50" />
      <div className="w-full max-w-2xl">
        {/* Idle State */}
        {state === 'idle' && (
          <div className="text-center animate-fadeIn">
            <div className="w-32 h-32 mx-auto mb-8 bg-surface-container-lowest rounded-np-lg flex items-center justify-center">
              <span className="text-6xl font-bold text-primary">NP</span>
            </div>
            <h1 className="text-6xl font-bold text-on-ink-surface mb-4">مرحباً بك</h1>
            <p className="text-3xl text-on-ink-surface/80">{storeName}</p>
          </div>
        )}

        {/* Amount Entered State */}
        {state === 'amount' && (
          <div className="text-center animate-scaleIn">
            <div className="w-32 h-32 mx-auto mb-6 bg-surface-container-lowest rounded-np-lg flex items-center justify-center">
              <span className="text-6xl font-bold text-primary">NP</span>
            </div>
            <div className="bg-on-ink-surface/10 rounded-np-lg p-12 mb-8">
              <p className="text-on-ink-surface/80 text-2xl mb-4">المبلغ المطلوب</p>
              <p className="text-on-ink-surface text-7xl font-bold font-numbers mb-8">
                {formatCurrency(amount)}
              </p>

              {/* QR Code */}
              <div className="inline-block bg-surface-container-lowest p-8 rounded-np-md">
                {/* Real QR only when the session already polled by this page carries one; otherwise the placeholder */}
                {session?.qrCode ? (
                  <QRCodeSVG
                    value={session.qrCode}
                    size={256}
                    bgColor="#ffffff" // ds-allow: QR يحتاج تبايناً ثابتاً (أبيض/أسود) ليبقى قابلاً للمسح في أي ثيم
                    fgColor="#000000" // ds-allow: QR يحتاج تبايناً ثابتاً (أبيض/أسود) ليبقى قابلاً للمسح في أي ثيم
                  />
                ) : (
                  <div className="w-64 h-64 bg-ink-surface rounded-np-md flex items-center justify-center">
                    <Icon name="qr_code" size={200} className="text-on-ink-surface" />
                  </div>
                )}
              </div>

              <p className="text-on-ink-surface text-2xl mt-8">امسح للدفع بتطبيق NavaPay</p>
            </div>
            <p className="text-on-ink-surface/60 text-xl">{storeName}</p>
          </div>
        )}

        {/* Waiting State */}
        {state === 'waiting' && (
          <div className="text-center animate-scaleIn">
            <div className="w-32 h-32 mx-auto mb-6 bg-surface-container-lowest rounded-np-lg flex items-center justify-center animate-pulse">
              <span className="text-6xl font-bold text-primary">NP</span>
            </div>
            <div className="bg-on-ink-surface/10 rounded-np-lg p-12 mb-8">
              <p className="text-on-ink-surface text-7xl font-bold font-numbers mb-4">
                {formatCurrency(amount)}
              </p>
              <div className="flex items-center justify-center gap-4 text-on-ink-surface text-2xl">
                <div className="w-3 h-3 bg-on-ink-surface rounded-full animate-bounce" style={{ animationDelay: '0s' }}></div>
                <div className="w-3 h-3 bg-on-ink-surface rounded-full animate-bounce" style={{ animationDelay: '0.2s' }}></div>
                <div className="w-3 h-3 bg-on-ink-surface rounded-full animate-bounce" style={{ animationDelay: '0.4s' }}></div>
              </div>
              <p className="text-on-ink-surface text-2xl mt-4">جاري المعالجة...</p>
            </div>
          </div>
        )}

        {/* Success State */}
        {state === 'success' && (
          <div className="text-center animate-scaleIn">
            <div className="w-48 h-48 mx-auto mb-8 bg-success rounded-full flex items-center justify-center animate-scaleIn">
              <Icon name="check" size={120} className="text-on-success" />
            </div>
            <h1 className="text-7xl font-bold text-on-ink-surface mb-4">شكراً لك!</h1>
            <p className="text-4xl text-on-ink-surface/90 font-bold font-numbers mb-8">
              {formatCurrency(amount)}
            </p>
            <p className="text-on-ink-surface/60 text-2xl">{storeName}</p>
          </div>
        )}

        {/* Failed State */}
        {state === 'failed' && (
          <div className="text-center animate-scaleIn">
            <div className="w-48 h-48 mx-auto mb-8 bg-error rounded-full flex items-center justify-center">
              <Icon name="close" size={120} className="text-on-error" />
            </div>
            <h1 className="text-6xl font-bold text-on-ink-surface mb-4">فشل الدفع</h1>
            <p className="text-2xl text-on-ink-surface/80 mb-8">يرجى المحاولة مرة أخرى</p>
            <p className="text-on-ink-surface/60 text-xl">{storeName}</p>
          </div>
        )}
      </div>
    </div>
  );
}
