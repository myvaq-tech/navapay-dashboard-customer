import { useState, useEffect } from 'react';
import Button from './Button';
import Input from './Input';
import Dialog from './ui/Dialog';
import Select from './ui/Select';
import { employeesService, Employee } from '../services';

interface AddBranchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (branch: {
    name: string;
    address: string;
    phone: string;
    manager: string;
  }) => void | Promise<void>;
}

export default function AddBranchModal({ isOpen, onClose, onSubmit }: AddBranchModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    phone: '',
    manager: ''
  });

  const [errors, setErrors] = useState({
    name: '',
    address: '',
    phone: ''
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const [employees, setEmployees] = useState<Employee[]>([]);

  useEffect(() => {
    const fetchEmployees = async () => {
      try {
        const response = await employeesService.list({ limit: 100 });
        setEmployees(response.data || []);
      } catch (error) {
        console.error('Failed to fetch employees:', error);
      }
    };

    if (isOpen) {
      fetchEmployees();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const validateForm = () => {
    const newErrors = {
      name: '',
      address: '',
      phone: ''
    };

    if (!formData.name.trim()) {
      newErrors.name = 'اسم الفرع مطلوب';
    }

    if (!formData.address.trim()) {
      newErrors.address = 'العنوان مطلوب';
    }

    if (!formData.phone.trim()) {
      newErrors.phone = 'رقم الهاتف مطلوب';
    } else if (!/^\+?[0-9]{10,15}$/.test(formData.phone.trim())) {
      // Matches backend CreateBranchDto: ^\+?[0-9]{10,15}$
      newErrors.phone = 'رقم الهاتف يجب أن يتكون من 10 إلى 15 رقماً، ويمكن أن يبدأ بـ +';
    }

    setErrors(newErrors);
    return !newErrors.name && !newErrors.address && !newErrors.phone;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !validateForm()) return;

    setIsSubmitting(true);
    try {
      await onSubmit({ ...formData, phone: formData.phone.trim() });
      setFormData({ name: '', address: '', phone: '', manager: '' });
      setErrors({ name: '', address: '', phone: '' });
      onClose();
    } catch {
      // The parent already surfaced the backend error; keep the modal open with the input intact.
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setFormData({ name: '', address: '', phone: '', manager: '' });
    setErrors({ name: '', address: '', phone: '' });
    onClose();
  };

  // Get available managers (admin or manager role employees)
  const availableManagers = employees.filter(e =>
    ['admin', 'manager'].includes(e.role) && e.isActive
  );

  return (
    <Dialog
      open={isOpen}
      onClose={handleClose}
      title="إضافة فرع جديد"
      description="أضف معلومات الفرع الجديد"
      size="lg"
      dismissible={!isSubmitting}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Name */}
          <Input
            label={<>اسم الفرع <span className="text-error">*</span></>}
            type="text"
            value={formData.name}
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
            error={errors.name}
            placeholder="مثال: فرع دمشق"
          />

          {/* Phone */}
          <Input
            label={<>رقم الهاتف <span className="text-error">*</span></>}
            type="tel"
            dir="ltr"
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            error={errors.phone}
            className="font-numbers"
            placeholder="09xxxxxxxx أو +963xxxxxxxxx"
            maxLength={16}
          />
        </div>

        {/* Address */}
        <Input
          label={<>العنوان <span className="text-error">*</span></>}
          type="text"
          value={formData.address}
          onChange={(e) => setFormData({ ...formData, address: e.target.value })}
          error={errors.address}
          placeholder="مثال: دمشق - المزة - شارع الجلاء"
        />

        {/* Manager */}
        <Select
          label="المدير المسؤول (اختياري)"
          value={formData.manager}
          onChange={(e) => setFormData({ ...formData, manager: e.target.value })}
          hint="يمكنك تعيين مدير أو مشرف لإدارة هذا الفرع"
        >
          <option value="">بدون مدير</option>
          {availableManagers.map((emp) => (
            <option key={emp.id} value={emp.id}>
              {emp.name} - {emp.role === 'admin' ? 'مدير' : 'مشرف'}
            </option>
          ))}
        </Select>

        {/* Info Box */}
        <div className="bg-surface-container-low rounded-np-md p-4">
          <p className="type-body-medium text-on-surface">
            <strong>ملاحظة:</strong> سيتم إنشاء الفرع بحالة نشطة. يمكنك إضافة موظفين للفرع بعد الإنشاء من صفحة الموظفين.
          </p>
        </div>

        {/* Buttons */}
        <div className="flex gap-2 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting} fullWidth>
            إلغاء
          </Button>
          <Button type="submit" isLoading={isSubmitting} fullWidth>
            إضافة الفرع
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
