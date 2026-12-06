import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Plus, Trash2, Send, Loader2 } from 'lucide-react';
import Button from '@/react-app/components/Button';
import BackButton from '@/react-app/components/BackButton';
import { invoicesService, getErrorMessage } from '../services';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '@/react-app/contexts/ToastContext';

interface InvoiceItem {
  description: string;
  quantity: number;
  price: number;
}

export default function CreateInvoice() {
  const navigate = useNavigate();
  const { merchant } = useAuth();
  const { showToast } = useToast();
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail] = useState('');
  const [items, setItems] = useState<InvoiceItem[]>([
    { description: '', quantity: 1, price: 0 }
  ]);
  const [dueDate, setDueDate] = useState('');
  const [taxRate, setTaxRate] = useState(10);
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState('');
  // Automatic due-date reminders are not supported by the backend yet: the option is shown disabled
  const [sendReminder, setSendReminder] = useState(false);
  const [sendNow, setSendNow] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Edit mode (/invoices/:id/edit): load the draft and save it with PUT /merchant/invoices/:id
  const { id: editId } = useParams<{ id: string }>();
  const isEditMode = !!editId;
  const [isLoadingInvoice, setIsLoadingInvoice] = useState(isEditMode);

  useEffect(() => {
    if (!editId) return;
    let cancelled = false;
    (async () => {
      try {
        const invoice = await invoicesService.getById(editId);
        if (cancelled) return;
        setCustomerPhone(invoice.customerPhone || '');
        setCustomerName(invoice.customerName || '');
        if (invoice.items.length > 0) {
          setItems(invoice.items.map(item => ({
            description: item.description,
            quantity: item.quantity,
            price: item.unitPrice,
          })));
        }
        // The form works with a tax rate; derive it from the stored tax amount
        const invoiceSubtotal = invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
        setTaxRate(invoiceSubtotal > 0 ? Math.round((invoice.tax / invoiceSubtotal) * 10000) / 100 : 0);
        setDiscount(invoice.discount || 0);
        setDueDate(invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString('en-CA') : '');
        setNotes(invoice.notes || '');
        setSendNow(false);
      } catch (error) {
        if (cancelled) return;
        showToast('error', getErrorMessage(error, 'فشل في تحميل الفاتورة'), 6000);
        navigate('/invoices');
      } finally {
        if (!cancelled) setIsLoadingInvoice(false);
      }
    })();
    return () => { cancelled = true; };
  }, [editId, navigate, showToast]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('ar-SY-u-nu-latn').format(amount) + ' ل.س';
  };

  const calculateTotal = () => {
    const subtotal = items.reduce((sum, item) => sum + (item.quantity * item.price), 0);
    const tax = subtotal * (taxRate / 100);
    const total = subtotal + tax - discount;
    return { subtotal, tax, total };
  };

  const addItem = () => {
    if (items.length < 20) {
      setItems([...items, { description: '', quantity: 1, price: 0 }]);
    }
  };

  const removeItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const updateItem = (index: number, field: keyof InvoiceItem, value: string | number) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    setItems(newItems);
  };

  // Today's local date as YYYY-MM-DD (same format as the date input)
  const todayDate = new Date().toLocaleDateString('en-CA');

  const handleSubmit = async (asDraft: boolean = false) => {
    if (isSubmitting || isLoadingInvoice) return;

    // Match backend validation before submitting
    if (!/^[0-9+]+$/.test(customerPhone) || customerPhone.length > 20) {
      showToast('error', 'رقم الهاتف يجب أن يحتوي أرقاماً و + فقط');
      return;
    }
    if (items.some(item => !item.description.trim() || item.quantity < 0.01 || item.price < 0)) {
      showToast('error', 'كل عنصر يحتاج وصفاً وكمية لا تقل عن 0.01 وسعراً غير سالب');
      return;
    }
    // Due date cannot be in the past (the backend does not check this)
    if (dueDate && dueDate < todayDate) {
      showToast('error', 'تاريخ الاستحقاق لا يمكن أن يكون في الماضي');
      return;
    }

    setIsSubmitting(true);
    if (editId) {
      try {
        // Backend accepts updates for drafts only; any other status returns its error message
        await invoicesService.update(editId, {
          customerName,
          customerPhone,
          items: items.map(item => ({
            description: item.description,
            quantity: item.quantity,
            unitPrice: item.price,
          })),
          tax: Math.round(calculateTotal().tax * 100) / 100,
          discount: discount || 0,
          dueDate,
          notes,
        });
        if (!asDraft && sendNow) {
          await invoicesService.sendInvoice(editId);
        }
        showToast('success', !asDraft && sendNow ? 'تم حفظ الفاتورة وإرسالها للعميل' : 'تم حفظ التعديلات');
        navigate(`/invoices/${editId}`);
      } catch (error) {
        showToast('error', getErrorMessage(error, 'فشل في تعديل الفاتورة'), 6000);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }
    try {
      const invoiceData = {
        customerName,
        customerPhone,
        customerEmail: customerEmail || undefined,
        items: items.map(item => ({
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.price,
        })),
        tax: Math.round(calculateTotal().tax * 100) / 100,
        discount: discount || undefined,
        dueDate,
        notes: notes || undefined,
        status: asDraft ? 'draft' as const : undefined,
        sendNow: !asDraft && sendNow,
      };

      await invoicesService.create(invoiceData);
      // Without "send now" the backend keeps the invoice as a draft
      showToast('success', asDraft
        ? 'تم حفظ الفاتورة كمسودة'
        : sendNow
          ? 'تم إنشاء الفاتورة وإرسالها للعميل'
          : 'تم إنشاء الفاتورة كمسودة ولم تُرسل للعميل بعد');
      navigate('/invoices');
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في إنشاء الفاتورة'), 6000);
    } finally {
      setIsSubmitting(false);
    }
  };

  const { subtotal, tax, total } = calculateTotal();

  return (
    <div className="bg-surface">
      <BackButton to="/invoices" label="الفواتير" />
      {/* Header */}
      <div className="glass-card mx-4 md:mx-6 mt-4 md:mt-6 p-4 md:p-6">
        <div className="flex items-center gap-4">
          <h1 className="text-3xl font-bold text-gray-900">{isEditMode ? 'تعديل الفاتورة' : 'إنشاء فاتورة جديدة'}</h1>
          {isLoadingInvoice && <Loader2 className="animate-spin text-primary" size={24} />}
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Form */}
          <div className="glass-card p-6">
            <h2 className="text-xl font-bold text-gray-900 mb-6">تفاصيل الفاتورة</h2>

            {/* Customer Info */}
            <div className="mb-6">
              <h3 className="text-sm font-medium text-gray-700 mb-3">معلومات العميل</h3>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    رقم الجوال <span className="text-error">*</span>
                  </label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0912345678"
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10 font-numbers"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    اسم العميل <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="أحمد محمد"
                    className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10"
                  />
                </div>
              </div>
            </div>

            {/* Items */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-medium text-gray-700">بنود الفاتورة</h3>
                <button
                  onClick={addItem}
                  disabled={items.length >= 20}
                  className="flex items-center gap-1 text-sm text-primary hover:text-primary-600 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Plus size={16} />
                  إضافة بند
                </button>
              </div>

              <div className="space-y-3">
                {items.map((item, index) => (
                  <div key={index} className="flex gap-2">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateItem(index, 'description', e.target.value)}
                      placeholder="الوصف"
                      className="flex-1 px-3 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10 text-sm"
                    />
                    <input
                      type="number"
                      value={item.quantity || ''}
                      onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                      placeholder="الكمية"
                      className="w-20 px-3 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10 text-sm font-numbers"
                      min="0.01"
                      step="0.01"
                    />
                    <input
                      type="number"
                      value={item.price || ''}
                      onChange={(e) => updateItem(index, 'price', parseFloat(e.target.value) || 0)}
                      placeholder="السعر"
                      className="w-28 px-3 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10 text-sm font-numbers"
                      min="0"
                      step="0.01"
                    />
                    <div className="w-28 px-3 py-2 bg-surface border border-gray-100 rounded-xl text-sm font-numbers text-gray-700 flex items-center">
                      {formatCurrency(item.quantity * item.price)}
                    </div>
                    <button
                      onClick={() => removeItem(index)}
                      disabled={items.length === 1}
                      className="p-2 text-error hover:bg-error/10 rounded-xl transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Additional Details */}
            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  تاريخ الاستحقاق <span className="text-error">*</span>
                </label>
                <input
                  type="date"
                  value={dueDate}
                  min={todayDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  نسبة الضريبة (%)
                </label>
                <input
                  type="number"
                  value={taxRate}
                  onChange={(e) => setTaxRate(Math.max(0, Math.min(100, parseInt(e.target.value) || 0)))}
                  placeholder="10"
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10 font-numbers"
                  min="0"
                  max="100"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  الخصم (اختياري)
                </label>
                <input
                  type="number"
                  value={discount || ''}
                  onChange={(e) => setDiscount(parseInt(e.target.value) || 0)}
                  placeholder="0"
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10 font-numbers"
                  min="0"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  ملاحظات (اختياري)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  placeholder="أضف ملاحظات للفاتورة..."
                  className="w-full px-4 py-2 border border-gray-200 rounded-xl bg-gray-50/50 focus:border-primary focus:ring-2 focus:ring-primary/10"
                />
              </div>
            </div>

            {/* Options */}
            <div className="space-y-3 mb-6 p-4 bg-surface rounded-xl">
              <label className="flex items-center gap-3 cursor-not-allowed opacity-60">
                <input
                  type="checkbox"
                  checked={sendReminder}
                  onChange={(e) => setSendReminder(e.target.checked)}
                  disabled
                  className="w-4 h-4 text-primary border-gray-300 rounded focus:ring-primary"
                />
                <span className="text-sm text-gray-700">
                  إرسال تذكير تلقائي قبل الاستحقاق بيوم
                  <span className="block text-xs text-gray-400">غير متاح حالياً — يمكنك إرسال تذكير يدوي من صفحة الفاتورة</span>
                </span>
              </label>
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sendNow}
                  onChange={(e) => setSendNow(e.target.checked)}
                  className="w-4 h-4 text-primary border-gray-300 rounded focus:ring-primary"
                />
                <span className="text-sm text-gray-700">إرسال الفاتورة فوراً للعميل عند الإنشاء</span>
              </label>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <Button
                variant="outline"
                fullWidth
                onClick={() => handleSubmit(true)}
                disabled={isSubmitting || !customerPhone || !customerName || !dueDate || items.some(i => !i.description || i.price === 0)}
              >
                {isSubmitting ? <Loader2 className="animate-spin" size={20} /> : 'حفظ كمسودة'}
              </Button>
              <Button
                fullWidth
                onClick={() => handleSubmit(false)}
                leftIcon={isSubmitting ? <Loader2 className="animate-spin" size={20} /> : <Send size={20} />}
                disabled={isSubmitting || !customerPhone || !customerName || !dueDate || items.some(i => !i.description || i.price === 0)}
              >
                إنشاء وإرسال
              </Button>
            </div>
          </div>

          {/* Right: Preview */}
          <div className="glass-card p-8 sticky top-6 h-fit">
            <h2 className="text-xl font-bold text-gray-900 mb-6 text-center">معاينة الفاتورة</h2>

            {/* Invoice Preview */}
            <div className="border-2 border-gray-100 rounded-xl p-6">
              {/* Header */}
              <div className="flex items-start justify-between mb-6 pb-6 border-b border-gray-100">
                <div>
                  {merchant?.logo ? (
                    <div className="w-16 h-16 rounded-xl overflow-hidden mb-2">
                      <img src={merchant.logo} alt="شعار المتجر" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mb-2">
                      <span className="text-2xl font-bold text-white">NP</span>
                    </div>
                  )}
                  <h3 className="font-bold text-gray-900">{merchant?.name || 'اسم المتجر'}</h3>
                  <p className="text-sm text-gray-500">{merchant?.address || 'العنوان'}</p>
                  <p className="text-sm text-gray-500 font-numbers">{merchant?.phone || 'رقم الهاتف'}</p>
                </div>
                <div className="text-left">
                  <h2 className="text-2xl font-bold text-gray-900 mb-2">فاتورة</h2>
                  <p className="text-sm text-gray-400 italic">سيتم التعيين تلقائياً</p>
                  <p className="text-sm text-gray-500">
                    {new Date().toLocaleDateString('ar-SY-u-nu-latn')}
                  </p>
                </div>
              </div>

              {/* Customer */}
              <div className="mb-6">
                <h4 className="text-sm font-medium text-gray-500 mb-2">إلى:</h4>
                <p className="font-medium text-gray-900">{customerName || 'اسم العميل'}</p>
                <p className="text-sm text-gray-500 font-numbers">{customerPhone || 'رقم الجوال'}</p>
              </div>

              {/* Items Table */}
              <table className="w-full mb-6">
                <thead>
                  <tr className="border-b border-gray-100">
                    <th className="text-right py-2 text-sm font-medium text-gray-700">الوصف</th>
                    <th className="text-center py-2 text-sm font-medium text-gray-700">الكمية</th>
                    <th className="text-left py-2 text-sm font-medium text-gray-700">السعر</th>
                    <th className="text-left py-2 text-sm font-medium text-gray-700">الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, index) => (
                    <tr key={index} className="border-b border-gray-100">
                      <td className="py-3 text-sm text-gray-900">
                        {item.description || `بند ${index + 1}`}
                      </td>
                      <td className="py-3 text-sm text-gray-900 text-center font-numbers">
                        {item.quantity}
                      </td>
                      <td className="py-3 text-sm text-gray-900 text-left font-numbers">
                        {formatCurrency(item.price)}
                      </td>
                      <td className="py-3 text-sm text-gray-900 text-left font-numbers">
                        {formatCurrency(item.quantity * item.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {/* Totals */}
              <div className="space-y-2 mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">المجموع:</span>
                  <span className="font-numbers text-gray-900">{formatCurrency(subtotal)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">الضريبة ({taxRate}%):</span>
                  <span className="font-numbers text-gray-900">{formatCurrency(tax)}</span>
                </div>
                {discount > 0 && (
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500">الخصم:</span>
                    <span className="font-numbers text-error">-{formatCurrency(discount)}</span>
                  </div>
                )}
                <div className="flex justify-between pt-3 border-t-2 border-gray-300">
                  <span className="font-bold text-gray-900">الإجمالي:</span>
                  <span className="text-xl font-bold text-primary font-numbers">
                    {formatCurrency(total)}
                  </span>
                </div>
              </div>

              {/* Due Date */}
              <div className="p-4 bg-warning/10 rounded-xl mb-4">
                <p className="text-sm">
                  <span className="font-medium">تاريخ الاستحقاق: </span>
                  <span className="font-numbers">{dueDate || 'لم يُحدد بعد'}</span>
                </p>
              </div>

              {/* Notes */}
              {notes && (
                <div className="p-4 bg-surface rounded-xl">
                  <p className="text-sm text-gray-500">{notes}</p>
                </div>
              )}

              {/* Payment Button Preview */}
              <button className="w-full mt-6 bg-primary text-white py-3 rounded-xl font-bold hover:bg-primary-600 transition-colors">
                ادفع الآن
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
