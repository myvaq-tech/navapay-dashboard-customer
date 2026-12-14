import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { useAuth } from '@/react-app/contexts/AuthContext';
import { ApiError } from '@/react-app/services/api';
import { Icon } from '@/react-app/components/ui/Icon';

type LoginMethod = 'password' | 'otp';
type OtpStep = 'phone' | 'code';

export default function Login() {
  const navigate = useNavigate();
  const { requestOtp, verifyOtp, loginWithOtp, loginWithPassword, isAuthenticated } = useAuth();

  const [loginMethod, setLoginMethod] = useState<LoginMethod>('password');
  const [otpStep, setOtpStep] = useState<OtpStep>('phone');
  // Password login fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // OTP login fields
  const [phone, setPhone] = useState('');
  const [otpCode, setOtpCode] = useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [countdown, setCountdown] = useState(0);
  const [expiresIn, setExpiresIn] = useState(0);

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [countdown]);

  useEffect(() => {
    if (expiresIn > 0) {
      const timer = setTimeout(() => setExpiresIn(expiresIn - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [expiresIn]);

  const handlePasswordLogin = async () => {
    if (!email.trim()) {
      setError('البريد الإلكتروني مطلوب');
      return;
    }
    if (!password) {
      setError('كلمة المرور مطلوبة');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      await loginWithPassword(email, password);
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'فشل في تسجيل الدخول');
      } else if (err instanceof Error) {
        setError(err.message || 'حدث خطأ في الاتصال بالخادم');
      } else {
        setError('حدث خطأ في الاتصال بالخادم');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const validatePhone = (value: string) => {
    return /^09\d{8}$/.test(value);
  };

  const handleRequestOtp = async () => {
    if (!validatePhone(phone)) {
      setError('رقم الجوال يجب أن يبدأ بـ 09 ويكون 10 أرقام');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const response = await requestOtp(phone, 'login');
      setOtpStep('code');
      setExpiresIn(response.expiresIn || 300);
      setCountdown(60);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'فشل في إرسال رمز التحقق');
      } else if (err instanceof Error) {
        setError(err.message || 'حدث خطأ في الاتصال بالخادم');
      } else {
        setError('حدث خطأ في الاتصال بالخادم');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpChange = (index: number, value: string) => {
    if (!/^\d*$/.test(value)) return;

    const newOtp = [...otpCode];
    newOtp[index] = value.slice(-1);
    setOtpCode(newOtp);

    if (value && index < 5) {
      const nextInput = document.getElementById(`otp-${index + 1}`);
      nextInput?.focus();
    }

    if (newOtp.every(d => d) && newOtp.join('').length === 6) {
      handleVerifyOtp(newOtp.join(''));
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpCode[index] && index > 0) {
      const prevInput = document.getElementById(`otp-${index - 1}`);
      prevInput?.focus();
    }
  };

  const handleVerifyOtp = async (code?: string) => {
    const otpValue = code || otpCode.join('');
    if (otpValue.length !== 6) {
      setError('الرجاء إدخال رمز التحقق المكون من 6 أرقام');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const verifyResponse = await verifyOtp(phone, otpValue, 'login');

      if (verifyResponse.verified && verifyResponse.otpToken) {
        await loginWithOtp(verifyResponse.otpToken);
        navigate('/');
      } else {
        setError('رمز التحقق غير صحيح');
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'رمز التحقق غير صحيح');
      } else if (err instanceof Error) {
        setError(err.message || 'حدث خطأ في التحقق');
      } else {
        setError('حدث خطأ في الاتصال بالخادم');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;

    setIsLoading(true);
    setError('');
    setOtpCode(['', '', '', '', '', '']);

    try {
      const response = await requestOtp(phone, 'login');
      setExpiresIn(response.expiresIn || 300);
      setCountdown(60);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message || 'فشل في إعادة إرسال الرمز');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-8 relative overflow-hidden">

      <div className="w-full max-w-md relative z-10">
        {/* Inline at the top of the card column so it never overlaps content */}
        <div className="mb-6">
          <BackButton />
        </div>
        {/* Logo and Header */}
        <div className="text-center mb-8 animate-fadeIn">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-brand rounded-full mb-4">
            <span className="text-3xl font-bold text-on-brand-accent">NP</span>
          </div>
          <h1 className="text-3xl font-bold text-on-surface mb-2">NavaPay</h1>
          <p className="text-on-surface-variant">لوحة تحكم التاجر</p>
        </div>

        {/* Login Form */}
        <div className="bg-surface-container-lowest rounded-np-md p-8 animate-slideUp border border-outline-variant">
          {/* Method Tabs */}
          {otpStep === 'phone' && (
            <div className="flex mb-6 bg-surface-container rounded-np-md p-1">
              <button
                onClick={() => { setLoginMethod('password'); setError(''); }}
                className={`flex-1 py-2.5 text-sm font-medium rounded-full transition-all ${
                  loginMethod === 'password' ? 'bg-surface-container-lowest text-primary ' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                البريد وكلمة المرور
              </button>
              <button
                onClick={() => { setLoginMethod('otp'); setError(''); }}
                className={`flex-1 py-2.5 text-sm font-medium rounded-full transition-all ${
                  loginMethod === 'otp' ? 'bg-surface-container-lowest text-primary ' : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                رمز التحقق (OTP)
              </button>
            </div>
          )}

          {/* Password Login */}
          {loginMethod === 'password' && otpStep === 'phone' && (
            <div className="space-y-5">
              <div className="text-center mb-6">
                <h2 className="text-xl font-bold text-on-surface">تسجيل الدخول</h2>
                <p className="text-sm text-on-surface-variant mt-1">أدخل بريدك الإلكتروني وكلمة المرور</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface-variant mb-2">البريد الإلكتروني</label>
                <div className="relative">
                  <Icon name="mail" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setError(''); }}
                    placeholder="merchant@example.com"
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4 text-lg"
                    dir="ltr"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface-variant mb-2">كلمة المرور</label>
                <div className="relative">
                  <Icon name="lock" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(''); }}
                    placeholder="••••••••"
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4 text-lg"
                    dir="ltr"
                    onKeyDown={(e) => { if (e.key === 'Enter') handlePasswordLogin(); }}
                  />
                </div>
              </div>

              {error && (
                <div className="bg-error-container border border-error/20 rounded-np-md p-3 text-error text-sm">
                  {error}
                </div>
              )}

              <Button
                type="button"
                fullWidth
                size="lg"
                onClick={handlePasswordLogin}
                disabled={isLoading || !email || !password}
                leftIcon={isLoading ? <Icon name="progress_activity" className="animate-spin" size={20} /> : undefined}
              >
                {isLoading ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}
              </Button>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-outline-variant"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-4 bg-surface-container-lowest text-on-surface-variant">أو</span>
                </div>
              </div>

              <Link to="/login/pin">
                <Button type="button" variant="outline" fullWidth size="lg">
                  الدخول برمز PIN (للموظفين)
                </Button>
              </Link>

              <p className="text-center text-sm text-on-surface-variant mt-6">
                ليس لديك حساب؟{' '}
                <Link to="/register" className="text-primary font-semibold hover:text-primary transition-colors">
                  سجل الآن
                </Link>
              </p>
            </div>
          )}

          {/* OTP Login - Phone Step */}
          {loginMethod === 'otp' && otpStep === 'phone' && (
            <div className="space-y-5">
              <div className="text-center mb-6">
                <h2 className="text-xl font-bold text-on-surface">تسجيل الدخول</h2>
                <p className="text-sm text-on-surface-variant mt-1">أدخل رقم جوالك لإرسال رمز التحقق</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-on-surface-variant mb-2">رقم الجوال</label>
                <div className="relative">
                  <Icon name="mobile" className="absolute start-3 top-1/2 -translate-y-1/2 text-on-surface-variant" size={20} />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => { setPhone(e.target.value); setError(''); }}
                    placeholder="0912345678"
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 ps-10 pe-4 font-numbers text-lg"
                    dir="ltr"
                    maxLength={10}
                  />
                </div>
              </div>

              {error && (
                <div className="bg-error-container border border-error/20 rounded-np-md p-3 text-error text-sm">
                  {error}
                </div>
              )}

              <Button
                type="button"
                fullWidth
                size="lg"
                onClick={handleRequestOtp}
                disabled={isLoading || !phone}
                leftIcon={isLoading ? <Icon name="progress_activity" className="animate-spin" size={20} /> : undefined}
              >
                {isLoading ? 'جاري الإرسال...' : 'إرسال رمز التحقق'}
              </Button>

              <div className="relative my-6">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-outline-variant"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-4 bg-surface-container-lowest text-on-surface-variant">أو</span>
                </div>
              </div>

              <Link to="/login/pin">
                <Button type="button" variant="outline" fullWidth size="lg">
                  الدخول برمز PIN (للموظفين)
                </Button>
              </Link>

              <p className="text-center text-sm text-on-surface-variant mt-6">
                ليس لديك حساب؟{' '}
                <Link to="/register" className="text-primary font-semibold hover:text-primary transition-colors">
                  سجل الآن
                </Link>
              </p>
            </div>
          )}

          {/* OTP Login - Code Step */}
          {loginMethod === 'otp' && otpStep === 'code' && (
            <div className="space-y-5">
              <button
                onClick={() => {
                  setOtpStep('phone');
                  setOtpCode(['', '', '', '', '', '']);
                  setError('');
                }}
                className="flex items-center gap-2 text-on-surface-variant hover:text-primary transition-colors"
              >
                <Icon name="arrow_back" size={20} />
                <span>تغيير الرقم</span>
              </button>

              <div className="text-center mb-6">
                <h2 className="text-xl font-bold text-on-surface">رمز التحقق</h2>
                <p className="text-sm text-on-surface-variant mt-1">أدخل الرمز المرسل إلى</p>
                <p className="font-numbers font-bold text-primary mt-1"><bdi>{phone}</bdi></p>
              </div>

              <div className="flex justify-center gap-2.5 dir-ltr">
                {otpCode.map((digit, index) => (
                  <input
                    key={index}
                    id={`otp-${index}`}
                    type="text"
                    inputMode="numeric"
                    value={digit}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(index, e)}
                    className="min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 w-12 h-14 text-center text-2xl font-bold"
                    maxLength={1}
                    autoFocus={index === 0}
                  />
                ))}
              </div>

              {expiresIn > 0 && (
                <p className="text-center text-sm text-on-surface-variant">
                  ينتهي الرمز خلال <span className="font-bold text-primary font-numbers">{formatTime(expiresIn)}</span>
                </p>
              )}

              {error && (
                <div className="bg-error-container border border-error/20 rounded-np-md p-3 text-error text-sm">
                  {error}
                </div>
              )}

              <Button
                type="button"
                fullWidth
                size="lg"
                onClick={() => handleVerifyOtp()}
                disabled={isLoading || otpCode.some(d => !d)}
                leftIcon={isLoading ? <Icon name="progress_activity" className="animate-spin" size={20} /> : undefined}
              >
                {isLoading ? 'جاري التحقق...' : 'تسجيل الدخول'}
              </Button>

              <div className="text-center">
                <button
                  onClick={handleResendOtp}
                  disabled={countdown > 0 || isLoading}
                  className={`inline-flex items-center gap-2 text-sm ${
                    countdown > 0 ? 'text-on-surface-variant' : 'text-primary hover:text-primary'
                  } transition-colors`}
                >
                  <Icon name="refresh" size={16} />
                  {countdown > 0 ? (
                    <span>إعادة الإرسال بعد <span className="font-numbers">{countdown}</span> ثانية</span>
                  ) : (
                    <span>إعادة إرسال الرمز</span>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        <p className="text-center text-sm text-on-surface-variant mt-6">
          مدعوم بتقنية NavaPay &copy; 2026
        </p>
      </div>
    </div>
  );
}
