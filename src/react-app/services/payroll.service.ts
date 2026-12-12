/**
 * Payroll / Bulk Transfers Service
 * NavaPay Merchant Dashboard - Enterprise Only
 *
 * متوافق مع النواة المالية (fincore)
 *
 * ⚠️ ملاحظة: بعض الـ endpoints غير موجودة بالنواة وتم تعليمها
 */

import { api, ApiError, ApiResponse, PaginatedResponse } from './api';

// ============================================
// Types - متوافقة مع النواة
// ============================================

// حالات BulkTransfer بالنواة حصراً (لا توجد حالة اعتماد منفصلة: الاعتماد ينقل المسودة إلى pending)
export type BulkTransferStatus = 'draft' | 'pending' | 'processing' | 'completed' | 'partially_failed' | 'failed';

export type BulkTransferType = 'payroll' | 'suppliers' | 'refunds' | 'other';
export type BulkTransferSource = 'manual' | 'import';

export interface BulkTransfer {
  id: string;
  name: string;
  type: BulkTransferType;
  recipientsCount: number;
  totalAmount: number;
  status: BulkTransferStatus;
  createdAt: string;
  createdBy: string;
  approvedBy?: string;
  approvedAt?: string;
  processedAt?: string;
  /** Concurrency token: sent back as expectedVersion on every draft edit */
  version?: number;
  source?: BulkTransferSource;
}

export interface BulkTransferRecipient {
  id: string;
  name: string;
  phone: string;
  amount: number;
  status: 'completed' | 'pending' | 'failed';
  processedAt?: string;
  failureReason?: string;
}

export interface CreateBulkTransferDto {
  name: string;
  type: BulkTransferType;
  source?: BulkTransferSource;
  recipients?: Array<{
    name: string;
    phone: string;
    amount: number;
  }>;
}

export interface UpdateBulkTransferDto {
  name?: string;
  type?: 'payroll' | 'suppliers' | 'refunds' | 'other';
}

export interface AddItemsDto {
  items: Array<{
    name: string;
    phone: string;
    amount: number;
  }>;
}

export interface BulkTransferDetails extends BulkTransfer {
  recipients: BulkTransferRecipient[];
  items?: BulkTransferRecipient[]; // النواة تُرجع items
}

// ===== Excel / CSV import (POST /merchant/bulk-transfers/import/preview) =====

export type ImportField = 'recipientName' | 'recipientPhone' | 'amount';
export type ImportErrorCode =
  | 'NAME_REQUIRED' | 'NAME_TOO_LONG'
  | 'PHONE_REQUIRED' | 'PHONE_INVALID' | 'PHONE_SCIENTIFIC'
  | 'AMOUNT_REQUIRED' | 'AMOUNT_NOT_NUMBER' | 'AMOUNT_NOT_POSITIVE' | 'AMOUNT_NOT_WHOLE' | 'AMOUNT_TOO_LARGE'
  | 'INVALID';

export interface ImportValidRow {
  rowNumber: number;
  recipientName: string;
  recipientPhone: string;
  amount: number;
}

export interface ImportInvalidRow {
  rowNumber: number;
  raw: { name: string; phone: string; amount: string };
  errors: Array<{ field: ImportField; code: ImportErrorCode }>;
}

export interface ImportPreview {
  fileName: string;
  fileType: 'xlsx' | 'csv';
  delimiter?: ',' | ';' | '\t';
  totalRows: number;
  validRows: ImportValidRow[];
  invalidRows: ImportInvalidRow[];
  warnings: Array<{ code: 'DUPLICATE_PHONE'; recipientPhone: string; rowNumbers: number[] }>;
  ignoredColumns: string[];
  summary: { count: number; totalAmount: string; averageAmount: string };
}

// ===== Bulk adjustment (POST /merchant/bulk-transfers/:id/adjust[/preview]) =====

export type AdjustDirection = 'increase' | 'decrease';
export type AdjustKind = 'fixed' | 'percent';

export interface AdjustParams {
  direction: AdjustDirection;
  mode: AdjustKind;
  /** Positive number as text: whole SYP for fixed, up to 2 decimals for percent */
  value: string;
  /** Omitted = every recipient */
  itemIds?: string[];
  expectedVersion: number;
}

export interface AdjustPreviewRow {
  itemId: string;
  recipientName: string | null;
  before: number;
  after: number;
  delta: number;
  blocked: boolean;
  blockReason?: 'NON_POSITIVE' | 'ABOVE_MAX';
}

export interface AmountSummary {
  count: number;
  total: number;
  average: number;
}

export interface AdjustPreview {
  rows: AdjustPreviewRow[];
  blockedItemIds: string[];
  summary: { before: AmountSummary; after: AmountSummary; delta: number };
  version: number;
}

/** 409 from a draft edit: the batch changed elsewhere (stale version) or is no longer a draft */
export const isBulkConflict = (error: unknown): boolean => error instanceof ApiError && error.statusCode === 409;

/** 422 from apply: some recipients would end at ≤ 0 (or above the limit) */
export const isFloorViolation = (error: unknown): boolean =>
  error instanceof ApiError && error.statusCode === 422 && (error.data as { code?: string } | undefined)?.code === 'ADJUSTMENT_FLOOR_VIOLATION';

const toItemPayload = (r: { name: string; phone: string; amount: number }) => ({
  recipientPhone: r.phone,
  recipientName: r.name,
  amount: r.amount,
});

const toSummary = (s: { count: number; total: string; average: string }): AmountSummary => ({
  count: s.count,
  total: Number(s.total),
  average: Number(s.average),
});

export interface BulkTransferStats {
  totalTransfers: number;
  completedTransfers: number;
  totalAmount: number;
  totalRecipients: number;
}

// صف التصدير كما يرجعه GET /merchant/bulk-transfers/:id/export
interface BulkTransferExportRow {
  recipientPhone: string;
  recipientName: string | null;
  amount: string | number;
  status: string;
  errorMessage: string | null;
  processedAt: string | null;
}

const EXPORT_COLUMNS = ['recipientPhone', 'recipientName', 'amount', 'status', 'errorMessage', 'processedAt'] as const;

// أعمدة نصية حرّة: قيمة تبدأ بـ = + - @ تُسبق بـ ' حتى لا ينفّذها Excel كصيغة (رقم الهاتف لا يُمس)
const FORMULA_GUARDED_COLUMNS = new Set<string>(['recipientName', 'errorMessage']);

const toCsvCell = (column: string, value: unknown): string => {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_GUARDED_COLUMNS.has(column) && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

// ============================================
// Payroll Service - متوافق مع النواة
// ============================================

export const payrollService = {
  /**
   * List bulk transfers
   * GET /api/v1/merchant/bulk-transfers
   */
  async list(params?: {
    page?: number;
    limit?: number;
    type?: 'payroll' | 'suppliers' | 'refunds' | 'other';
    status?: BulkTransferStatus;
    search?: string;
  }): Promise<PaginatedResponse<BulkTransfer>> {
    const response = await api.get<ApiResponse<BulkTransfer[]> & { pagination?: { page?: number; total?: number; totalPages?: number } }>('/merchant/bulk-transfers', {
      page: params?.page || 1,
      limit: params?.limit || 20,
      status: params?.status,
    });

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to load bulk transfers');
    }
    // Backend: string totalAmount, totalItems instead of recipientsCount (الحالات تمرّ كما هي)
    response.data = response.data.map(t => {
      const raw = t as unknown as { totalAmount: string | number; totalItems?: number };
      return {
        ...t,
        recipientsCount: t.recipientsCount ?? raw.totalItems ?? 0,
        totalAmount: Number(raw.totalAmount),
      };
    });
    return {
      success: true,
      data: response.data,
      page: response.pagination?.page || params?.page || 1,
      total: response.pagination?.total || response.data.length,
      totalPages: response.pagination?.totalPages || Math.ceil((response.pagination?.total || response.data.length) / (params?.limit || 20)),
    };
  },

  /**
   * Get bulk transfer by ID with recipients
   * GET /api/v1/merchant/bulk-transfers/:id
   */
  async getById(id: string): Promise<BulkTransferDetails> {
    const response = await api.get<ApiResponse<BulkTransferDetails>>(`/merchant/bulk-transfers/${id}`);
    if (response.success && response.data) {
      // Backend returns { bulkTransfer, items } with string amounts and different statuses
      const raw = response.data as unknown as {
        bulkTransfer?: {
          id: string;
          name: string;
          type: BulkTransfer['type'];
          status: string;
          totalAmount: string;
          totalItems: number;
          createdAt: string;
          createdBy: string | null;
          approvedBy: string | null;
          completedAt: string | null;
          version?: number;
          source?: BulkTransferSource;
        };
        items?: Array<{
          id: string;
          recipientPhone: string;
          recipientName: string | null;
          amount: string;
          status: string;
          errorMessage: string | null;
          processedAt: string | null;
        }>;
      };
      if (raw.bulkTransfer) {
        const bt = raw.bulkTransfer;
        const itemStatusMap: Record<string, BulkTransferRecipient['status']> = { success: 'completed', processing: 'pending' };
        const recipients: BulkTransferRecipient[] = (raw.items || []).map(item => ({
          id: item.id,
          name: item.recipientName || '',
          phone: item.recipientPhone,
          amount: Number(item.amount),
          status: itemStatusMap[item.status] || (item.status as BulkTransferRecipient['status']),
          processedAt: item.processedAt || undefined,
          failureReason: item.errorMessage || undefined,
        }));
        return {
          id: bt.id,
          name: bt.name,
          type: bt.type,
          recipientsCount: bt.totalItems ?? recipients.length,
          totalAmount: Number(bt.totalAmount),
          status: bt.status as BulkTransferStatus,
          createdAt: bt.createdAt,
          createdBy: bt.createdBy || '',
          approvedBy: bt.approvedBy || undefined,
          processedAt: bt.completedAt || undefined,
          version: bt.version,
          source: bt.source,
          recipients,
        };
      }
      // النواة تُرجع items بدلاً من recipients
      const data = response.data;
      if (data.items && !data.recipients) {
        data.recipients = data.items;
      }
      return data;
    }
    throw new Error(response.message || 'Failed to get bulk transfer');
  },

  /**
   * Create bulk transfer
   * POST /api/v1/merchant/bulk-transfers
   */
  async create(data: CreateBulkTransferDto): Promise<BulkTransfer> {
    // Backend expects items: [{ recipientPhone, recipientName, amount }] instead of recipients
    const response = await api.post<ApiResponse<BulkTransfer>>('/merchant/bulk-transfers', {
      name: data.name,
      type: data.type,
      source: data.source,
      items: data.recipients?.map(toItemPayload),
    });
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error(response.message || 'Failed to create bulk transfer');
  },

  /**
   * Update bulk transfer
   * PUT /api/v1/merchant/bulk-transfers/:id
   */
  async update(id: string, data: UpdateBulkTransferDto): Promise<BulkTransfer> {
    const response = await api.put<ApiResponse<BulkTransfer>>(`/merchant/bulk-transfers/${id}`, data);
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error(response.message || 'Failed to update bulk transfer');
  },

  /**
   * Add items/recipients to bulk transfer
   * POST /api/v1/merchant/bulk-transfers/:id/items
   */
  async addItems(id: string, items: AddItemsDto['items'], expectedVersion?: number): Promise<BulkTransferRecipient[]> {
    const response = await api.post<ApiResponse<BulkTransferRecipient[]>>(`/merchant/bulk-transfers/${id}/items`, {
      // Backend expects { recipientPhone, recipientName, amount } instead of { name, phone }
      items: items.map(toItemPayload),
      expectedVersion,
    });
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error(response.message || 'Failed to add items to bulk transfer');
  },

  /**
   * Remove item/recipient from bulk transfer
   * DELETE /api/v1/merchant/bulk-transfers/:id/items/:itemId
   */
  async removeItem(id: string, itemId: string, expectedVersion?: number): Promise<void> {
    const query = expectedVersion !== undefined ? `?expectedVersion=${expectedVersion}` : '';
    const response = await api.delete<ApiResponse>(`/merchant/bulk-transfers/${id}/items/${itemId}${query}`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to remove item from bulk transfer');
    }
  },

  /**
   * Edit one recipient of a draft
   * PATCH /api/v1/merchant/bulk-transfers/:id/items/:itemId
   */
  async updateItem(
    id: string,
    itemId: string,
    patch: { name?: string; phone?: string; amount?: number },
    expectedVersion: number,
  ): Promise<void> {
    const response = await api.patch<ApiResponse>(`/merchant/bulk-transfers/${id}/items/${itemId}`, {
      recipientName: patch.name,
      recipientPhone: patch.phone,
      amount: patch.amount,
      expectedVersion,
    });
    if (!response.success) {
      throw new Error(response.message || 'Failed to update recipient');
    }
  },

  /**
   * Preview a bulk adjustment (nothing is saved)
   * POST /api/v1/merchant/bulk-transfers/:id/adjust/preview
   */
  async previewAdjustment(id: string, params: AdjustParams): Promise<AdjustPreview> {
    const response = await api.post<ApiResponse<{
      rows: Array<Omit<AdjustPreviewRow, 'before' | 'after' | 'delta'> & { before: string; after: string; delta: string }>;
      blockedItemIds: string[];
      summary: { before: { count: number; total: string; average: string }; after: { count: number; total: string; average: string }; delta: string };
      version: number;
    }>>(`/merchant/bulk-transfers/${id}/adjust/preview`, params);
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to preview adjustment');
    }
    const d = response.data;
    return {
      rows: d.rows.map(r => ({ ...r, before: Number(r.before), after: Number(r.after), delta: Number(r.delta) })),
      blockedItemIds: d.blockedItemIds,
      summary: { before: toSummary(d.summary.before), after: toSummary(d.summary.after), delta: Number(d.summary.delta) },
      version: d.version,
    };
  },

  /**
   * Apply a bulk adjustment atomically (the server recomputes every amount)
   * POST /api/v1/merchant/bulk-transfers/:id/adjust
   */
  async applyAdjustment(id: string, params: AdjustParams): Promise<void> {
    const response = await api.post<ApiResponse>(`/merchant/bulk-transfers/${id}/adjust`, params);
    if (!response.success) {
      throw new Error(response.message || 'Failed to apply adjustment');
    }
  },

  /**
   * Undo: restore exact whole-SYP amounts per recipient (mode "set")
   */
  async setAmounts(id: string, amounts: Array<{ itemId: string; amount: number }>, expectedVersion: number): Promise<void> {
    const response = await api.post<ApiResponse>(`/merchant/bulk-transfers/${id}/adjust`, {
      mode: 'set',
      amounts,
      expectedVersion,
    });
    if (!response.success) {
      throw new Error(response.message || 'Failed to restore amounts');
    }
  },

  /**
   * Parse and validate an .xlsx / .csv file (nothing is saved)
   * POST /api/v1/merchant/bulk-transfers/import/preview (multipart "file")
   */
  async previewImport(file: File): Promise<ImportPreview> {
    const form = new FormData();
    form.append('file', file);
    const response = await api.postForm<ApiResponse<ImportPreview>>('/merchant/bulk-transfers/import/preview', form);
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to read the file');
    }
    return response.data;
  },

  /**
   * Download the Excel template for a batch type
   * GET /api/v1/merchant/bulk-transfers/import/template?type=
   */
  async downloadTemplate(type: BulkTransferType): Promise<void> {
    const { blob, filename } = await api.getBlob('/merchant/bulk-transfers/import/template', { type });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || `navapay-bulk-template-${type}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },

  /**
   * Approve bulk transfer (before execution)
   * POST /api/v1/merchant/bulk-transfers/:id/approve
   */
  async approve(id: string): Promise<void> {
    // draft (بها بنود) → pending؛ الخادم يرد 400 إن لم تكن مسودة أو بلا بنود
    const response = await api.post<ApiResponse>(`/merchant/bulk-transfers/${id}/approve`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to approve bulk transfer');
    }
  },

  /**
   * Execute approved (pending) bulk transfer
   * POST /api/v1/merchant/bulk-transfers/:id/execute
   * التنفيذ غير متزامن: الرد "Bulk transfer execution started" والحالة تصير processing
   */
  async execute(id: string): Promise<{ message?: string }> {
    const response = await api.post<ApiResponse>(`/merchant/bulk-transfers/${id}/execute`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to execute bulk transfer');
    }
    return { message: response.message };
  },

  /**
   * Retry failed recipients
   * POST /api/v1/merchant/bulk-transfers/:id/retry
   */
  async retryFailed(id: string): Promise<BulkTransfer> {
    const response = await api.post<ApiResponse<BulkTransfer>>(`/merchant/bulk-transfers/${id}/retry`);
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error(response.message || 'Failed to retry bulk transfer');
  },

  /**
   * Cancel/Delete draft bulk transfer
   * DELETE /api/v1/merchant/bulk-transfers/:id
   */
  async cancel(id: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/merchant/bulk-transfers/${id}`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to delete bulk transfer');
    }
  },

  /**
   * Get bulk transfer stats
   * GET /api/v1/merchant/bulk-transfers/stats
   */
  async getStats(): Promise<BulkTransferStats> {
    const response = await api.get<ApiResponse<BulkTransferStats>>('/merchant/bulk-transfers/stats');
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to load bulk transfer stats');
    }
    return response.data;
  },

  /**
   * Export bulk transfer data
   * GET /api/v1/merchant/bulk-transfers/:id/export
   * يدعم format: 'csv' | 'json'
   */
  async export(id: string, format: 'csv' | 'json' = 'json'): Promise<{ data: string; filename: string }> {
    // api.ts يقرأ كل الردود بـ response.json() فلا يستطيع قراءة format=csv:
    // نجلب JSON دائماً ونولّد ملف CSV في الواجهة (كما في reportsService.exportTransactions)
    const response = await api.get<ApiResponse<BulkTransferExportRow[]> | BulkTransferExportRow[]>(
      `/merchant/bulk-transfers/${id}/export`,
      { format: 'json' },
    );
    let rows: BulkTransferExportRow[];
    if (Array.isArray(response)) {
      rows = response;
    } else if (response.success && Array.isArray(response.data)) {
      rows = response.data;
    } else {
      throw new Error(response.message || 'Failed to export bulk transfer');
    }

    if (format === 'json') {
      return { data: JSON.stringify(rows, null, 2), filename: `bulk-transfer-${id}.json` };
    }
    const csv = [
      EXPORT_COLUMNS.join(','),
      ...rows.map(row => EXPORT_COLUMNS.map(column => toCsvCell(column, row[column])).join(',')),
    ].join('\n');
    // BOM حتى يفتح Excel ملف UTF-8 (العربية) بشكل صحيح
    return { data: '﻿' + csv, filename: `bulk-transfer-${id}.csv` };
  },

  /**
   * Export bulk transfer to PDF
   * ⚠️ ناقص بالنواة - نستخدم JSON/CSV بدلاً منه
   * @deprecated استخدم export() بدلاً منه
   */
  async exportPdf(id: string): Promise<{ data: string; filename: string }> {
    // النواة لا توفر تصدير PDF - نستخدم CSV كبديل
    console.warn('PDF export is not supported - using CSV instead');
    return this.export(id, 'csv') as Promise<{ data: string; filename: string }>;
  },
};

export default payrollService;
