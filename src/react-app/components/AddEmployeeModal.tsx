import { useState, useEffect } from 'react';
import Button from './Button';
import Input from './Input';
import Dialog from './ui/Dialog';
import Select from './ui/Select';
import { branchesService, Branch } from '../services';

interface AddEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (employee: {
    name: string;
    phone: string;
    email: string;
    role: 'admin' | 'manager' | 'cashier' | 'accountant';
    branch: string;
    pin: string;
  }) => void | boolean | Promise<void | boolean>;
}

export default function AddEmployeeModal({ isOpen, onClose, onSubmit }: AddEmployeeModalProps) {
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    role: 'cashier' as 'admin' | 'manager' | 'cashier' | 'accountant',
    branch: '',
    pin: ''
  });

  const [errors, setErrors] = useState({
    name: '',
    phone: '',
    pin: ''
  });

  const [branches, setBranches] = useState<Branch[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const fetchBranches = async () => {
      try {
        const branchList = await branchesService.list();
        setBranches(branchList);
      } catch (error) {
        console.error('Failed to fetch branches:', error);
      }
    };

    if (isOpen) {
      fetchBranches();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const validateForm = () => {
    const newErrors = {
      name: '',
      phone: '',
      pin: ''
    };

    if (!formData.name.trim()) {
      newErrors.name = 'الاسم مطلوب';
    }

    if (!formData.phone.trim()) {
      newErrors.phone = 'رقم الجوال مطلوب';
    } else if (!/^09\d{8}$/.test(formData.phone)) {
      newErrors.phone = 'رقم الجوال يجب أن يبدأ بـ 09 ويتكون من 10 أرقام';
    }

    if (!formData.pin.trim()) {
      newErrors.pin = 'رمز PIN مطلوب';
    } else if (!/^\d{4,6}$/.test(formData.pin)) {
      newErrors.pin = 'رمز PIN يجب أن يتكون من 4-6 أرقام';
    }

    setErrors(newErrors);
    return !newErrors.name && !newErrors.phone && !newErrors.pin;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (validateForm()) {
      setIsSubmitting(true);
      try {
        // Keep the entered data when creation fails (onSubmit returns false) so the user can fix and retry
        const result = await onSubmit(formData);
        if (result === false) return;
        setFormData({ name: '', phone: '', email: '', role: 'cashier', branch: '', pin: '' });
        setErrors({ name: '', phone: '', pin: '' });
        onClose();
      } finally {
        setIsSubmitting(false);
      }
    }
  };

  const handleClose = () => {
    setFormData({ name: '', phone: '', email: '', role: 'cashier', branch: '', pin: '' });
    setErrors({ name: '', phone: '', pin: '' });
    onClose();
  };

  const roleLabels = {
    admin: 'مدير',
    manager: 'مشرف',
    cashier: 'كاشير',
    accountant: 'محاسب'
  };

  return (
    <Dialog open={isOpen} onClose={handleClose} title="إضافة موظف جديد" size="lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Name */}
          <div className="md:col-span-2">
            <Input
              label={<>الاسم الكامل <span className="text-error">*</span></>}
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              error={errors.name}
              placeholder="أدخل الاسم الكامل"
            />
          </div>

          {/* Phone */}
          <Input
            label={<>رقم الجوال <span className="text-error">*</span></>}
            type="tel"
            dir="ltr"
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
            error={errors.phone}
            className="font-numbers"
            placeholder="09xxxxxxxx"
            maxLength={10}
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

          {/* Role */}
          <Select
            label={<>الصلاحية <span className="text-error">*</span></>}
            value={formData.role}
            onChange={(e) => setFormData({ ...formData, role: e.target.value as 'admin' | 'manager' | 'cashier' | 'accountant' })}
          >
            <option value="cashier">{roleLabels.cashier}</option>
            <option value="manager">{roleLabels.manager}</option>
            <option value="accountant">{roleLabels.accountant}</option>
            <option value="admin">{roleLabels.admin}</option>
          </Select>

          {/* Branch */}
          <Select
            label={<>الفرع <span className="text-on-surface-variant type-body-small">(اختياري)</span></>}
            value={formData.branch}
            onChange={(e) => setFormData({ ...formData, branch: e.target.value })}
            hint="يمكن للمحاسبين العمل بدون فرع محدد"
          >
            <option value="">بدون فرع محدد</option>
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </Select>

          {/* PIN */}
          <div className="md:col-span-2">
            <Input
              label={<>رمز PIN للدخول <span className="text-error">*</span></>}
              type="password"
              dir="ltr"
              value={formData.pin}
              onChange={(e) => setFormData({ ...formData, pin: e.target.value })}
              error={errors.pin}
              hint="سيستخدم الموظف هذا الرمز لتسجيل الدخول إلى نظام POS"
              className="font-numbers"
              placeholder="أدخل رمز مكون من 4-6 أرقام"
              maxLength={6}
            />
          </div>
        </div>

        {/* Info Box */}
        <div className="bg-surface-container-low rounded-np-md p-4">
          <h4 className="type-title-small text-on-surface mb-2">معلومات حول الصلاحيات:</h4>
          <ul className="type-body-medium text-on-surface space-y-1">
            <li>• <strong>كاشير:</strong> يمكنه إجراء العمليات ورؤية التقارير الأساسية</li>
            <li>• <strong>مشرف:</strong> يمكنه إدارة الموظفين والفروع بالإضافة لصلاحيات الكاشير</li>
            <li>• <strong>محاسب:</strong> يمكنه رؤية كافة التقارير المالية والإحصائيات</li>
            <li>• <strong>مدير:</strong> صلاحيات كاملة في النظام ماعدا حذف المتجر</li>
          </ul>
        </div>

        {/* Buttons */}
        <div className="flex gap-2 pt-4">
          <Button type="button" variant="outline" onClick={handleClose} fullWidth>
            إلغاء
          </Button>
          <Button type="submit" fullWidth disabled={isSubmitting}>
            إضافة الموظف
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
