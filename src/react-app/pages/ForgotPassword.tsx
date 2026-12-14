import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useForm } from 'react-hook-form';
import Input from '@/react-app/components/Input';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { authService } from '../services';
import { Icon } from '@/react-app/components/ui/Icon';
import { isolate } from '@/react-app/components/ui/bidi';

interface ForgotPasswordForm {
  phone: string;
}

interface ResetPinForm {
  newPin: string;
  confirmNewPin: string;
}

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'phone' | 'otp' | 'reset'>('phone');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [timer, setTimer] = useState(45);
  const [canResend, setCanResend] = useState(false);
  const [otpToken, setOtpToken] = useState('');

  const { register: registerPhone, handleSubmit: handleSubmitPhone, formState: { errors: errorsPhone } } = useForm<ForgotPasswordForm>();
  const { register: registerReset, handleSubmit: handleSubmitReset, watch, formState: { errors: errorsReset } } = useForm<ResetPinForm>();

  const onSubmitPhone = async (data: ForgotPasswordForm) => {
    setIsLoading(true);
    setError('');

    try {
      await authService.requestOtp(data.phone, 'reset_pin');
      setPhone(data.phone);
      setStep('otp');
      startTimer();
    } catch (error) {
      setError(error instanceof Error ? error.message : 'فشل في إرسال رمز التحقق');
    } finally {
      setIsLoading(false);
    }
  };

  const startTimer = () => {
    setTimer(45);
    setCanResend(false);
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          setCanResend(true);
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleOtpChange = (index: number, value: string) => {
    if (value && !/^\d$/.test(value)) return;

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index === 5 && newOtp.every(digit => digit)) {
      verifyOtpCode(newOtp.join(''));
    }

    if (value && index < 5) {
      document.getElementById(`otp-${index + 1}`)?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      document.getElementById(`otp-${index - 1}`)?.focus();
    }
  };

  const verifyOtpCode = async (code: string) => {
    setIsLoading(true);
    setError('');

    try {
      const result = await authService.verifyOtp(phone, code, 'reset_pin');
      if (result.otpToken) {
        setOtpToken(result.otpToken);
      }
      setStep('reset');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'الرمز غير صحيح');
      setOtp(['', '', '', '', '', '']);
      document.getElementById('otp-0')?.focus();
    } finally {
      setIsLoading(false);
    }
  };

  const onSubmitReset = async (data: ResetPinForm) => {
    if (data.newPin !== data.confirmNewPin) {
      setError('رموز PIN غير متطابقة');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      await authService.confirmPinReset(otpToken, data.newPin, data.confirmNewPin);
      navigate('/login');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'فشل في إعادة تعيين PIN');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    try {
      await authService.requestOtp(phone, 'reset_pin');
      startTimer();
      setError('');
    } catch (error) {
      setError(error instanceof Error ? error.message : 'فشل في إعادة إرسال الرمز');
    }
  };

  const maskedPhone = phone ? phone.replace(/(\d{2})(\d{4})(\d{4})/, '$1****$3') : '';

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4 py-8 relative overflow-hidden">

      <div className="w-full max-w-md relative z-10">
        {/* Inline at the top of the card column so it never overlaps content */}
        <div className="mb-6">
          <BackButton to="/login" label="تسجيل الدخول" />
        </div>
        {/* Logo and Header */}
        <div className="text-center mb-8 animate-fadeIn">
          <div className="inline-flex items-center justify-center w-20 h-20 bg-brand rounded-full mb-4">
            <span className="text-3xl font-bold text-on-brand-accent">NP</span>
          </div>
          <h1 className="text-3xl font-bold text-on-surface mb-2">
            {step === 'phone' && 'استعادة رمز PIN'}
            {step === 'otp' && 'التحقق من رقم الجوال'}
            {step === 'reset' && 'إعادة تعيين رمز PIN'}
          </h1>
          <p className="text-on-surface-variant">
            {step === 'phone' && 'أدخل رقم جوالك لاستلام رمز التحقق'}
            {step === 'otp' && `أدخل الرمز المرسل إلى ${isolate(maskedPhone)}`}
            {step === 'reset' && 'أدخل رمز PIN الجديد'}
          </p>
        </div>

        {/* Form Container */}
        <div className="bg-surface-container-lowest rounded-np-md p-8 animate-slideUp border border-outline-variant">
          {/* Phone Step */}
          {step === 'phone' && (
            <form onSubmit={handleSubmitPhone(onSubmitPhone)} className="space-y-5">
              <Input
                label="رقم الجوال"
                type="tel"
                placeholder="0912345678"
                leftIcon={<Icon name="mobile" size={20} />}
                error={errorsPhone.phone?.message}
                {...registerPhone('phone', {
                  required: 'رقم الجوال مطلوب',
                  pattern: {
                    value: /^09\d{8}$/,
                    message: 'رقم الجوال يجب أن يبدأ بـ 09 ويكون 10 أرقام'
                  }
                })}
              />

              {error && (
                <div className="bg-error-container border border-error/20 rounded-np-md p-3 text-error text-sm">
                  {error}
                </div>
              )}

              <Button type="submit" fullWidth size="lg" isLoading={isLoading}>
                إرسال رمز التحقق
              </Button>

              <Link to="/login">
                <Button
                  type="button"
                  variant="ghost"
                  fullWidth
                  leftIcon={<Icon name="arrow_back" size={18} />}
                >
                  العودة لتسجيل الدخول
                </Button>
              </Link>
            </form>
          )}

          {/* OTP Step */}
          {step === 'otp' && (
            <div className="space-y-5">
              <div className="flex gap-2 justify-center mb-4" dir="ltr">
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    id={`otp-${index}`}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    className="min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 w-12 h-14 text-center text-2xl font-bold"
                    disabled={isLoading}
                  />
                ))}
              </div>

              <div className="text-center mb-4">
                {!canResend ? (
                  <p className="text-sm text-on-surface-variant">
                    ينتهي خلال <span className="font-mono font-bold text-primary">{String(timer).padStart(2, '0')}</span> ثانية
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={handleResend}
                    className="text-sm text-primary hover:text-primary font-medium"
                  >
                    إعادة الإرسال
                  </button>
                )}
              </div>

              {error && (
                <div className="bg-error-container border border-error/20 rounded-np-md p-3 text-error text-sm text-center">
                  {error}
                </div>
              )}

              <Button
                onClick={() => setStep('phone')}
                variant="outline"
                fullWidth
                size="lg"
                leftIcon={<Icon name="arrow_back" size={18} />}
              >
                تغيير رقم الجوال
              </Button>

              {/* Test OTP hint, development builds only */}
              {import.meta.env.DEV && (
                <div className="mt-4 text-center text-sm text-on-surface-variant bg-surface-container-low rounded-np-md p-3">
                  <p>للاختبار، استخدم الرمز: <span className="font-mono font-bold">123456</span></p>
                </div>
              )}
            </div>
          )}

          {/* Reset PIN Step */}
          {step === 'reset' && (
            <form onSubmit={handleSubmitReset(onSubmitReset)} className="space-y-5">
              <Input
                label="رمز PIN الجديد"
                type="password"
                placeholder="••••••"
                leftIcon={<Icon name="lock" size={20} />}
                error={errorsReset.newPin?.message}
                maxLength={6}
                inputMode="numeric"
                {...registerReset('newPin', {
                  required: 'رمز PIN مطلوب',
                  minLength: { value: 4, message: 'رمز PIN يجب أن يكون 4 أرقام على الأقل' },
                  // Backend rule: 4-6 digits
                  maxLength: { value: 6, message: 'رمز PIN يجب ألا يتجاوز 6 أرقام' },
                  pattern: { value: /^\d+$/, message: 'رمز PIN يجب أن يحتوي على أرقام فقط' }
                })}
              />

              <Input
                label="تأكيد رمز PIN"
                type="password"
                placeholder="••••••"
                leftIcon={<Icon name="lock" size={20} />}
                error={errorsReset.confirmNewPin?.message}
                {...registerReset('confirmNewPin', {
                  required: 'تأكيد رمز PIN مطلوب',
                  validate: (value) => value === watch('newPin') || 'رموز PIN غير متطابقة'
                })}
              />

              {error && (
                <div className="bg-error-container border border-error/20 rounded-np-md p-3 text-error text-sm">
                  {error}
                </div>
              )}

              <Button type="submit" fullWidth size="lg" isLoading={isLoading}>
                إعادة تعيين رمز PIN
              </Button>
            </form>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-sm text-on-surface-variant mt-6">
          مدعوم بتقنية NavaPay &copy; 2026
        </p>
      </div>
    </div>
  );
}
