import { useState, useEffect, useCallback } from 'react';
import ConfirmDialog from '@/react-app/components/ui/ConfirmDialog';

import { useToast } from '@/react-app/contexts/ToastContext';
import { categoriesService } from '@/react-app/services/categories.service';
import { getErrorMessage } from '@/react-app/services';
import type { Category, CreateCategoryDto } from '@/react-app/services/categories.service';
import { Icon } from '@/react-app/components/ui/Icon';
import Button from '@/react-app/components/Button';
import Dialog from '@/react-app/components/ui/Dialog';

const FALLBACK_CATEGORY_COLOR = '#64748b'; // ds-allow: default for stored, user-chosen category colors (data, not theme)
const PRESET_COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#64748b'];

// Check mark colour per swatch: dark on light swatches, light on dark ones (relative luminance of the user-chosen colour)
const isLightSwatch = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.2;
};

export default function TransactionCategories() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [systemCategories, setSystemCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<CreateCategoryDto>({ name: '', nameAr: '', color: PRESET_COLORS[0] });
  // Confirmed in a dialog (was window.confirm)
  const [categoryToDelete, setCategoryToDelete] = useState<string | null>(null);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      // Load both lists independently so one failure does not hide the other
      const [merchantRes, systemRes] = await Promise.allSettled([
        categoriesService.list(),
        categoriesService.getSystem(),
      ]);
      // Backend also returns system categories in the merchant list: show them only once, in the system section
      // (so edit/delete are offered only on the merchant's own categories)
      if (merchantRes.status === 'fulfilled') {
        if (Array.isArray(merchantRes.value)) setCategories(merchantRes.value.filter((cat) => !cat.isSystem));
      } else {
        showToast('error', getErrorMessage(merchantRes.reason, 'فشل في تحميل تصنيفاتك'));
      }
      if (systemRes.status === 'fulfilled') {
        if (Array.isArray(systemRes.value)) setSystemCategories(systemRes.value);
      } else {
        showToast('error', getErrorMessage(systemRes.reason, 'فشل في تحميل تصنيفات النظام'));
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => { fetchCategories(); }, [fetchCategories]);

  const handleSave = async () => {
    if (!form.name) return;
    setSaving(true);
    try {
      if (editId) {
        await categoriesService.update(editId, form);
      } else {
        await categoriesService.create(form);
      }
      setShowCreate(false);
      setEditId(null);
      setForm({ name: '', nameAr: '', color: PRESET_COLORS[0] });
      fetchCategories();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في حفظ التصنيف'), 6000);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id: string) => setCategoryToDelete(id);

  const deleteConfirmed = async (id: string) => {
    try {
      await categoriesService.delete(id);
      setCategories(prev => prev.filter(c => c.id !== id));
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل في حذف التصنيف'), 6000);
    }
  };

  const startEdit = (cat: Category) => {
    setForm({ name: cat.name, nameAr: cat.nameAr, color: cat.color || PRESET_COLORS[0] });
    setEditId(cat.id);
    setShowCreate(true);
  };

  return (
    <>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-on-surface flex items-center gap-3">
              <Icon name="sell" className="w-7 h-7 text-primary" />
              تصنيفات المعاملات
            </h1>
            <p className="text-on-surface-variant mt-1">تنظيم المعاملات حسب تصنيفات مخصصة</p>
          </div>
          <Button
            onClick={() => { setEditId(null); setForm({ name: '', nameAr: '', color: PRESET_COLORS[0] }); setShowCreate(true); }}
            leftIcon={<Icon name="add" size={20} />}
          >
            تصنيف جديد
          </Button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-12">
            <Icon name="progress_activity" className="w-8 h-8 text-primary animate-spin" />
          </div>
        ) : (
          <>
            {/* System Categories */}
            {systemCategories.length > 0 && (
              <div>
                <h2 className="text-sm font-bold text-on-surface-variant mb-3">تصنيفات النظام</h2>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {systemCategories.map(cat => (
                    <div key={cat.id} className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center" style={{ backgroundColor: (cat.color || FALLBACK_CATEGORY_COLOR) + '20' }}>
                        <Icon name="sell" className="w-4 h-4" style={{ color: cat.color || FALLBACK_CATEGORY_COLOR }} />
                      </div>
                      <div>
                        <p className="font-medium text-on-surface text-sm">{cat.nameAr || cat.name}</p>
                        <p className="text-xs text-on-surface-variant">نظام</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Custom Categories */}
            <div>
              <h2 className="text-sm font-bold text-on-surface-variant mb-3">تصنيفاتك ({categories.length})</h2>
              {categories.length === 0 ? (
                <div className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-12 text-center">
                  <Icon name="sell" className="w-12 h-12 text-outline mx-auto mb-4" />
                  <p className="text-on-surface-variant">لم تقم بإضافة تصنيفات بعد</p>
                  <p className="text-sm text-on-surface-variant mt-1">أضف تصنيفات لتنظيم معاملاتك</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {categories.map(cat => (
                    <div key={cat.id} className="rounded-np-md border border-outline-variant bg-surface-container-lowest p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full flex items-center justify-center" style={{ backgroundColor: (cat.color || FALLBACK_CATEGORY_COLOR) + '20' }}>
                          <Icon name="sell" className="w-5 h-5" style={{ color: cat.color || FALLBACK_CATEGORY_COLOR }} />
                        </div>
                        <div>
                          <p className="font-bold text-on-surface">{cat.nameAr || cat.name}</p>
                          {cat.nameAr && cat.name !== cat.nameAr && <p className="text-xs text-on-surface-variant">{cat.name}</p>}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => startEdit(cat)} className="p-2 hover:bg-surface-container rounded-full transition">
                          <Icon name="edit" className="w-4 h-4 text-on-surface-variant" />
                        </button>
                        <button onClick={() => handleDelete(cat.id)} className="p-2 hover:bg-error-container rounded-full transition">
                          <Icon name="delete" className="w-4 h-4 text-error" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* Create/Edit Modal */}
        {showCreate && (
          <Dialog open onClose={() => { setShowCreate(false); setEditId(null); }} title={<>{editId ? 'تعديل التصنيف' : 'تصنيف جديد'}</>} size="md" dismissible={false} footer={<>                <Button
                  onClick={handleSave}
                  disabled={!form.name || saving}
                  className="flex-1"
                  leftIcon={saving ? <Icon name="progress_activity" size={20} className="animate-spin" /> : undefined}
                >
                  {editId ? 'حفظ التعديلات' : 'إنشاء'}
                </Button>
                <Button variant="secondary" onClick={() => { setShowCreate(false); setEditId(null); }}>
                  إلغاء
                </Button>
        </>}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">الاسم (إنجليزي)</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    placeholder="Food & Drinks"
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-1">الاسم (عربي)</label>
                  <input
                    type="text"
                    value={form.nameAr || ''}
                    onChange={e => setForm({ ...form, nameAr: e.target.value })}
                    placeholder="طعام ومشروبات"
                    className="w-full min-h-touch rounded-np-md border-2 border-transparent bg-surface-container px-4 py-3 type-body-large text-on-surface placeholder:text-on-surface-variant focus:border-on-surface focus:outline-none disabled:cursor-not-allowed disabled:bg-surface-container/50 disabled:text-on-surface/38"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-on-surface mb-2">اللون</label>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_COLORS.map(c => (
                      <button
                        key={c}
                        onClick={() => setForm({ ...form, color: c })}
                        className="w-8 h-8 rounded-full border-2 transition flex items-center justify-center"
                        style={{ backgroundColor: c, borderColor: form.color === c ? 'var(--np-primary)' : 'transparent' }}
                      >
                        {form.color === c && <Icon name="check" className={`w-4 h-4 ${isLightSwatch(c) ? 'text-ink-surface' : 'text-on-ink-surface'}`} />}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
          </Dialog>
        )}
      </div>
      <ConfirmDialog
        open={!!categoryToDelete}
        onClose={() => setCategoryToDelete(null)}
        title="حذف التصنيف"
        description="هل أنت متأكد من حذف هذا التصنيف؟"
        confirmLabel="حذف"
        cancelLabel="تراجع"
        onConfirm={() => categoryToDelete && deleteConfirmed(categoryToDelete)}
      />
    </>
  );
}
