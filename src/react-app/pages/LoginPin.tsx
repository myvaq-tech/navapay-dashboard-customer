import { useState, useRef } from 'react';
import { Link, useNavigate } from 'react-router';
import Input from '@/react-app/components/Input';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { useAuth } from '@/react-app/contexts/AuthContext';
import { ApiError } from '@/react-app/services/api';
import { Icon } from '@/react-app/components/ui/Icon';

export default function LoginPin() {
  const navigate = useNavigate();
  const { loginWithPin, isAuthenticated } = useAuth();
  const [storeCode, setStoreCode] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState(['', '', '', '']);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const inputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  // Redirect if already authenticated
  if (isAuthenticated) {
    navigate('/');
    return null;
  }

  const handlePinChange = (index: number, value: string) => {
    // Only allow numbers
    if (value && !/^\d$/.test(value)) return;

    const newPin = [...pin];
    newPin[index] = value;
    setPin(newPin);

    // Auto-focus next input
    if (value && index < 3) {
      inputRefs[index + 1].current?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent) => {
    if (e.key === 'Backspace' && !pin[index] && index > 0) {
      inputRefs[index - 1].current?.focus();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!storeCode || !phone || pin.some(digit => !digit)) {
      setError('يرجى إكمال جميع الحقول');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const pinCode = pin.join('');
      await loginWithPin({
        phone,
        pin: pinCode,
      });

      // Navigate based on user role (the backend response contains role info)
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message || 'رمز المتجر أو رمز PIN غير صحيح');
      } else {
        setError('حدث خطأ في الاتصال بالخادم');
      }
    } finally {
      setIsLoading(false);
    }
  };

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
          <h1 className="text-3xl font-bold text-on-surface mb-2">دخول الموظف</h1>
          <p className="text-on-surface-variant">أدخل رمز المتجر ورمز PIN الخاص بك</p>
        </div>

        {/* PIN Login Form */}
        <div className="bg-surface-container-lowest rounded-np-md p-8 animate-slideUp border border-outline-variant">
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Store Code */}
            <Input
              label="رمز المتجر"
              type="text"
              placeholder="STORE-ABC123"
              value={storeCode}
              onChange={(e) => setStoreCode(e.target.value.toUpperCase())}
              leftIcon={<Icon name="store" size={20} />}
              required
            />

            {/* Phone Number */}
            <Input
              label="رقم الجوال"
              type="tel"
              placeholder="0912345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />

            {/* PIN Input */}
            <div>
              <label className="block text-sm font-medium text-on-surface mb-2">
                رمز PIN
                <span className="text-error ms-1">*</span>
              </label>
              <div className="flex gap-3 justify-center" dir="ltr">
                {pin.map((digit, index) => (
                  <input
                    key={index}
                    ref={inputRefs[index]}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handlePinChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    className="min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38 w-14 h-14 text-center text-2xl font-bold"
                  />
                ))}
              </div>
            </div>

            {/* Error Message */}
            {error && (
              <div className="bg-error-container border border-error/20 rounded-np-md p-3 text-error text-sm">
                {error}
              </div>
            )}

            {/* Submit Button */}
            <Button
              type="submit"
              fullWidth
              size="lg"
              isLoading={isLoading}
            >
              دخول
            </Button>

            {/* Back Link */}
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
        </div>

        {/* Footer */}
        <p className="text-center text-sm text-on-surface-variant mt-6">
          مدعوم بتقنية NavaPay &copy; 2026
        </p>
      </div>
    </div>
  );
}
