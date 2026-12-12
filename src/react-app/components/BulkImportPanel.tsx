import { useRef, useState } from 'react';
import Button from './Button';
import Input from './Input';
import Card from './ui/Card';
import { Icon } from './ui/Icon';
import { StatusBadge } from './ui/Badge';
import { DataTable, THead, Th, Tr, Td } from './ui/Table';
import { getErrorMessage, payrollService, reportsService } from '../services';
import type { BulkTransferType } from '../services/payroll.service';
import { useToast } from '../contexts/ToastContext';
import {
  BULK_IMPORT_MAX_FILE_BYTES,
  EMPTY_IMPORT_STATE,
  IMPORT_ERROR_LABELS,
  type ImportRow,
  type ImportState,
  formatSyrianMobile,
  parseWholeAmount,
  normalizeSyrianMobile,
  recipientError,
} from '../utils/bulkPayroll';

const PAGE = 100;
const formatNumber = (n: number) => new Intl.NumberFormat('ar-SY-u-nu-latn').format(n);

// Same formula-injection guard as the export CSV: free-text cells starting with = + - @ get a leading '
const csvCell = (value: string, guard = true) => {
  let text = value;
  if (guard && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

interface BulkImportPanelProps {
  type: BulkTransferType;
  state: ImportState;
  onChange: (state: ImportState) => void;
  disabled?: boolean;
}

/**
 * "استيراد من ملف" mode of the create modal: template download, upload, server-side validation
 * preview with row-level errors, duplicate warnings and inline fixes before the batch is created.
 */
export default function BulkImportPanel({ type, state, onChange, disabled }: BulkImportPanelProps) {
  const { showToast } = useToast();
  const fileInput = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  const { preview, rows } = state;

  const handleTemplate = async () => {
    setIsDownloading(true);
    try {
      await payrollService.downloadTemplate(type);
    } catch (error) {
      showToast('error', getErrorMessage(error, 'فشل تنزيل النموذج'), 6000);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setFileError(null);
    const ext = file.name.toLowerCase().split('.').pop();
    if (ext === 'xls') {
      setFileError('صيغة ‎.xls القديمة غير مدعومة. احفظ الملف بصيغة ‎.xlsx أو ‎.csv وحاول مجدداً.');
      return;
    }
    if (ext !== 'xlsx' && ext !== 'csv') {
      setFileError('اختر ملف Excel بصيغة ‎.xlsx أو ملف ‎.csv.');
      return;
    }
    if (file.size > BULK_IMPORT_MAX_FILE_BYTES) {
      setFileError('حجم الملف أكبر من 5 ميغابايت.');
      return;
    }
    setIsUploading(true);
    try {
      const result = await payrollService.previewImport(file);
      onChange({
        preview: result,
        rows: result.validRows.map((r) => ({
          key: `r${r.rowNumber}`,
          rowNumber: r.rowNumber,
          name: r.recipientName,
          phone: formatSyrianMobile(r.recipientPhone),
          amount: String(r.amount),
        })),
        ignoreInvalid: false,
      });
      setShowAll(false);
      setEditingKey(null);
    } catch (error) {
      setFileError(getErrorMessage(error, 'تعذّرت قراءة الملف'));
      onChange(EMPTY_IMPORT_STATE);
    } finally {
      setIsUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const updateRow = (key: string, patch: Partial<ImportRow>) =>
    onChange({ ...state, rows: rows.map((r) => (r.key === key ? { ...r, ...patch } : r)) });

  const removeRow = (key: string) => onChange({ ...state, rows: rows.filter((r) => r.key !== key) });

  const downloadErrors = () => {
    if (!preview) return;
    const header = ['رقم الصف', 'الاسم', 'رقم الجوال', 'المبلغ', 'الأخطاء'];
    const lines = preview.invalidRows.map((r) =>
      [
        String(r.rowNumber),
        csvCell(r.raw.name),
        csvCell(r.raw.phone, false),
        csvCell(r.raw.amount, false),
        csvCell(r.errors.map((e) => IMPORT_ERROR_LABELS[e.code]).join('، ')),
      ].join(','),
    );
    reportsService.downloadFile('﻿' + [header.join(','), ...lines].join('\n'), 'bulk-import-errors.csv', 'csv');
  };

  // Duplicates are recomputed on the (possibly edited) rows
  const phoneCounts = new Map<string, number>();
  for (const r of rows) {
    const p = normalizeSyrianMobile(r.phone) ?? r.phone;
    phoneCounts.set(p, (phoneCounts.get(p) ?? 0) + 1);
  }
  const isDuplicate = (r: ImportRow) => (phoneCounts.get(normalizeSyrianMobile(r.phone) ?? r.phone) ?? 0) > 1;
  const duplicateCount = rows.filter(isDuplicate).length;
  const rowErrors = new Map(rows.map((r) => [r.key, recipientError(r)]));
  const editedInvalid = rows.filter((r) => rowErrors.get(r.key)).length;
  const visibleRows = showAll ? rows : rows.slice(0, PAGE);

  return (
    <div className="space-y-4">
      {/* Upload zone */}
      <Card variant="tile">
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (!disabled && !isUploading) void handleFile(e.dataTransfer.files[0]);
          }}
          className={`rounded-np-md border-2 border-dashed p-6 text-center transition-colors ${dragOver ? 'border-primary bg-surface-container' : 'border-outline-variant'}`}
        >
          <Icon name="upload_file" size={40} className="mx-auto mb-2 text-on-surface-variant" />
          <p className="type-title-medium text-on-surface mb-1">اسحب ملف Excel أو CSV إلى هنا</p>
          <p className="type-body-medium text-on-surface-variant mb-4">
            الأعمدة المطلوبة: الاسم، رقم الجوال، المبلغ (ل.س). حتى 5,000 مستلم و5 ميغابايت.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              leftIcon={<Icon name="upload" size={20} />}
              onClick={() => fileInput.current?.click()}
              isLoading={isUploading}
              disabled={disabled || isUploading}
            >
              {preview ? 'رفع ملف آخر' : 'اختيار ملف'}
            </Button>
            <Button
              type="button"
              variant="outline"
              leftIcon={<Icon name="download" size={20} />}
              onClick={handleTemplate}
              isLoading={isDownloading}
              disabled={isDownloading}
            >
              تنزيل النموذج
            </Button>
          </div>
          <input
            ref={fileInput}
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            className="hidden"
            onChange={(e) => void handleFile(e.target.files?.[0])}
          />
        </div>
        {fileError && (
          <p role="alert" className="type-body-medium text-error mt-3 flex items-start gap-2">
            <Icon name="error" size={18} className="mt-0.5 flex-shrink-0" />
            <span>{fileError}</span>
          </p>
        )}
      </Card>

      {preview && (
        <>
          {/* Summary */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="type-body-medium text-on-surface-variant">
              <bdi>{preview.fileName}</bdi> · <bdi className="font-numbers">{preview.totalRows}</bdi> صف
            </span>
            <StatusBadge status="success">صالحة: <bdi className="font-numbers ms-1">{rows.length}</bdi></StatusBadge>
            {preview.invalidRows.length > 0 && (
              <StatusBadge status="error">بها أخطاء: <bdi className="font-numbers ms-1">{preview.invalidRows.length}</bdi></StatusBadge>
            )}
            {duplicateCount > 0 && (
              <StatusBadge status="pending">أرقام مكررة: <bdi className="font-numbers ms-1">{duplicateCount}</bdi></StatusBadge>
            )}
            {preview.ignoredColumns.length > 0 && (
              <span className="type-body-small text-on-surface-variant">
                أعمدة متجاهلة: {preview.ignoredColumns.join('، ')}
              </span>
            )}
          </div>

          {/* Invalid rows */}
          {preview.invalidRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="type-title-small text-error">صفوف لم تُقبل ({preview.invalidRows.length})</h4>
                <Button type="button" size="sm" variant="ghost" leftIcon={<Icon name="download" size={18} />} onClick={downloadErrors}>
                  تنزيل الأخطاء
                </Button>
              </div>
              <div className="max-h-64 overflow-y-auto rounded-np-md">
              <DataTable>
                <THead>
                  <tr>
                    <Th>الصف</Th>
                    <Th>الاسم</Th>
                    <Th>رقم الجوال</Th>
                    <Th>المبلغ</Th>
                    <Th>السبب</Th>
                  </tr>
                </THead>
                <tbody>
                  {preview.invalidRows.slice(0, PAGE).map((r) => (
                    <Tr key={r.rowNumber}>
                      <Td className="font-numbers">{r.rowNumber}</Td>
                      <Td>{r.raw.name || '—'}</Td>
                      <Td className="font-numbers"><bdi>{r.raw.phone || '—'}</bdi></Td>
                      <Td className="font-numbers"><bdi>{r.raw.amount || '—'}</bdi></Td>
                      <Td className="text-error">{r.errors.map((e) => IMPORT_ERROR_LABELS[e.code]).join('، ')}</Td>
                    </Tr>
                  ))}
                </tbody>
              </DataTable>
              </div>
              {preview.invalidRows.length > PAGE && (
                <p className="type-body-small text-on-surface-variant">
                  يُعرض أول {PAGE} صف؛ نزّل ملف الأخطاء لرؤيتها كلها.
                </p>
              )}
              <label className="flex items-start gap-2 type-body-medium text-on-surface">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={state.ignoreInvalid}
                  onChange={(e) => onChange({ ...state, ignoreInvalid: e.target.checked })}
                />
                <span>
                  إنشاء الدفعة بالصفوف الصالحة فقط وتجاهل <bdi className="font-numbers">{preview.invalidRows.length}</bdi> صف غير صالح
                </span>
              </label>
            </div>
          )}

          {/* Valid rows, editable */}
          {rows.length > 0 && (
            <div className="space-y-2">
              <h4 className="type-title-small text-on-surface">المستلمون المقبولون ({rows.length})</h4>
              {editedInvalid > 0 && (
                <p className="type-body-medium text-error">يوجد <bdi className="font-numbers">{editedInvalid}</bdi> صف بحاجة إلى تصحيح.</p>
              )}
              <div className="max-h-96 overflow-y-auto rounded-np-md">
              <DataTable>
                <THead>
                  <tr>
                    <Th>الصف</Th>
                    <Th>الاسم</Th>
                    <Th>رقم الجوال</Th>
                    <Th>المبلغ (ل.س)</Th>
                    <Th><span className="sr-only">إجراءات</span></Th>
                  </tr>
                </THead>
                <tbody>
                  {visibleRows.map((r) => {
                    const error = rowErrors.get(r.key);
                    const editing = editingKey === r.key || Boolean(error);
                    return (
                      <Tr key={r.key} className={error ? 'bg-error-container/40' : undefined}>
                        <Td className="font-numbers">{r.rowNumber}</Td>
                        {editing ? (
                          <>
                            <Td>
                              <Input aria-label="الاسم" value={r.name} onChange={(e) => updateRow(r.key, { name: e.target.value })} />
                              {error && <p className="type-body-small text-error mt-1">{error}</p>}
                            </Td>
                            <Td>
                              <Input aria-label="رقم الجوال" dir="ltr" inputMode="tel" className="font-numbers" value={r.phone} onChange={(e) => updateRow(r.key, { phone: e.target.value })} />
                            </Td>
                            <Td>
                              <Input aria-label="المبلغ" dir="ltr" inputMode="numeric" className="font-numbers" value={r.amount} onChange={(e) => updateRow(r.key, { amount: e.target.value })} />
                            </Td>
                          </>
                        ) : (
                          <>
                            <Td>
                              {r.name}
                              {isDuplicate(r) && <StatusBadge status="pending" className="ms-2">مكرر</StatusBadge>}
                            </Td>
                            <Td className="font-numbers"><bdi>{r.phone}</bdi></Td>
                            <Td className="font-numbers">{formatNumber(parseWholeAmount(r.amount) ?? 0)}</Td>
                          </>
                        )}
                        <Td className="whitespace-nowrap">
                          {!error && (
                            <button
                              type="button"
                              aria-label={editing ? 'إنهاء التعديل' : 'تعديل'}
                              onClick={() => setEditingKey(editing ? null : r.key)}
                              className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
                            >
                              <Icon name={editing ? 'check' : 'edit'} size={20} />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="حذف"
                            onClick={() => removeRow(r.key)}
                            className="press inline-flex h-10 w-10 items-center justify-center rounded-full text-error hover:bg-error-container"
                          >
                            <Icon name="delete" size={20} />
                          </button>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </DataTable>
              </div>
              {rows.length > PAGE && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setShowAll(!showAll)}>
                  {showAll ? 'عرض أقل' : `عرض كل الصفوف (${rows.length})`}
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
