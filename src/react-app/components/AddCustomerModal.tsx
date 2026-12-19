import { useState } from 'react';
import Button from './Button';
import Input from './Input';
import LoadingSpinner from './LoadingSpinner';
import Dialog from './ui/Dialog';
import { useLoading } from '@/react-app/hooks/useLoading';

interface AddCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (customer: { name: string; phone: string; email: string }) => void | Promise<void>;
}

export default function AddCustomerModal({ isOpen, onClose, onSubmit }: AddCustomerModalProps) {
  const { isLoading, withLoading } = useLoading();
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: ''
  });

  const [errors, setErrors] = useState({
    name: '',
    phone: ''
  });

  if (!isOpen) return null;

  const validateForm = () => {
    const newErrors = {
      name: '',
      phone: ''
    };

    if (!formData.name.trim()) {
      newErrors.name = 'الاسم مطلوب';
    }

    if (!formData.phone.trim()) {
      newErrors.phone = 'رقم الجوال مطلوب';
    } else if (!/^\+?[0-9]{10,15}$/.test(formData.phone.trim())) {
      // Matches backend CreateCustomerDto: ^\+?[0-9]{10,15}$
      newErrors.phone = 'رقم الجوال يجب أن يتكون من 10 إلى 15 رقماً، ويمكن أن يبدأ بـ +';
    }

    setErrors(newErrors);
    return !newErrors.name && !newErrors.phone;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isLoading || !validateForm()) return;

    try {
      await withLoading(
        (async () => {
          await onSubmit({ ...formData, phone: formData.phone.trim() });
          setFormData({ name: '', phone: '', email: '' });
          setErrors({ name: '', phone: '' });
          onClose();
        })()
      );
    } catch {
      // The parent already surfaced the backend error; keep the modal open with the input intact.
    }
  };

  const handleClose = () => {
    if (isLoading) return;
    setFormData({ name: '', phone: '', email: '' });
    setErrors({ name: '', phone: '' });
    onClose();
  };

  return (
    <Dialog open={isOpen} onClose={handleClose} title="إضافة عميل جديد" size="md" dismissible={!isLoading}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Name */}
        <Input
          label={<>الاسم الكامل <span className="text-error">*</span></>}
          type="text"
          value={formData.name}
          onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          error={errors.name}
          placeholder="أدخل الاسم الكامل"
        />

        {/* Phone */}
        <Input
          label={<>رقم الجوال <span className="text-error">*</span></>}
          type="tel"
          dir="ltr"
          value={formData.phone}
          onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
          error={errors.phone}
          className="font-numbers"
          placeholder="09xxxxxxxx أو +963xxxxxxxxx"
          maxLength={16}
        />

        {/* Email */}
        <Input
          label={<>البريد الإلكتروني <span className="text-on-surface-variant type-body-small">(اختياري)</span></>}
          type="email"
          dir="ltr"
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          placeholder="example@email.com"
        />

        {/* Buttons */}
        <div className="flex gap-2 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} fullWidth disabled={isLoading}>
            إلغاء
          </Button>
          <Button type="submit" fullWidth disabled={isLoading}>
            {isLoading ? (
              <div className="flex items-center justify-center gap-2">
                <LoadingSpinner size="sm" color="text-on-primary" />
                <span>جاري الحفظ...</span>
              </div>
            ) : (
              'إضافة العميل'
            )}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
