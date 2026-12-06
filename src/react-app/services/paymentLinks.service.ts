/**
 * Payment Links Service
 * NavaPay Merchant Dashboard
 *
 * متوافق مع النواة المالية (fincore)
 *
 * ⚠️ ملاحظة: روابط الدفع بالنواة تُنشأ عبر نظام الفواتير
 * POST /merchant/payment-links يُنشئ فاتورة مع رابط دفع
 */

import { api, ApiResponse, PaginatedResponse } from './api';

// ============================================
// Types
// ============================================

export interface PaymentLink {
  id: string;
  name: string;
  url: string;
  paymentUrl?: string;
  amount: number | 'open';
  // active = draft/sent/viewed, disabled = cancelled, expired = expired or past paymentLinkExpiresAt, paid = paid
  status: 'active' | 'disabled' | 'expired' | 'paid';
  usageCount: number;
  usageLimit?: number;
  expiresAt?: string;
  qrCode?: string;
  paymentLinkToken?: string;
  createdAt: string;
}

export interface CreatePaymentLinkDto {
  name: string;
  customerPhone?: string;
  amount: number | 'open';
  description?: string;
  expiryType?: 'unlimited' | 'date' | 'single';
  expiresAt?: string;
}

export interface UpdatePaymentLinkDto {
  name?: string;
  amount?: number | 'open';
  status?: 'active' | 'disabled';
  expiresAt?: string;
}

// Raw invoice as returned by the backend (decimal amounts are strings)
interface RawLinkInvoice {
  id: string;
  invoiceNumber: string;
  type?: string;
  status: string;
  totalAmount?: string | number;
  amount?: string | number;
  notes?: string | null;
  paymentLinkToken?: string | null;
  paymentLinkExpiresAt?: string | null;
  viewCount?: number;
  createdAt: string;
}

const mapLinkStatus = (inv: RawLinkInvoice): PaymentLink['status'] => {
  if (inv.status === 'paid') return 'paid';
  if (inv.status === 'cancelled') return 'disabled';
  if (inv.status === 'expired') return 'expired';
  if (inv.paymentLinkExpiresAt && new Date(inv.paymentLinkExpiresAt).getTime() < Date.now()) return 'expired';
  // draft / sent / viewed
  return 'active';
};

const toPaymentLink = (inv: RawLinkInvoice): PaymentLink => ({
  id: inv.id,
  name: inv.notes || `Invoice #${inv.invoiceNumber}`,
  url: inv.paymentLinkToken ? `/api/v1/pay/${inv.paymentLinkToken}` : '',
  paymentUrl: inv.paymentLinkToken ? `/api/v1/pay/${inv.paymentLinkToken}` : undefined,
  amount: Number(inv.totalAmount ?? inv.amount ?? 0),
  status: mapLinkStatus(inv),
  // No usage counter on the backend
  usageCount: inv.viewCount || 0,
  expiresAt: inv.paymentLinkExpiresAt || undefined,
  paymentLinkToken: inv.paymentLinkToken || undefined,
  createdAt: inv.createdAt,
});

// ============================================
// Payment Links Service - متوافق مع النواة
// ============================================

export const paymentLinksService = {
  /**
   * List payment links
   * Payment links are invoices of type "instant" (POST /merchant/payment-links); the backend list has
   * no type filter, so instant invoices are filtered here from the requested page of invoices
   */
  async list(params?: {
    page?: number;
    limit?: number;
    status?: 'active' | 'disabled' | 'expired';
  }): Promise<PaginatedResponse<PaymentLink>> {
    try {
      const response = await api.get<ApiResponse<RawLinkInvoice[]> & {
        pagination?: { page: number; total: number; totalPages: number };
      }>('/merchant/invoices', {
        page: params?.page || 1,
        limit: params?.limit || 20,
      });

      if (response.success && response.data) {
        const paymentLinks: PaymentLink[] = response.data
          // Older rows without `type`: keep the previous token-based filter
          .filter(inv => (inv.type ? inv.type === 'instant' : !!inv.paymentLinkToken))
          .map(toPaymentLink)
          .filter(link => !params?.status || link.status === params.status);

        return {
          success: true,
          data: paymentLinks,
          page: response.pagination?.page || params?.page || 1,
          // Counts describe the filtered links on this page; totalPages still walks the underlying invoice pages
          total: paymentLinks.length,
          totalPages: response.pagination?.totalPages || 1,
        };
      }
    } catch {
      // fallback
    }

    return {
      success: false,
      data: [],
      page: 1,
      total: 0,
      totalPages: 0,
    };
  },

  /**
   * Get payment link by ID
   * GET /api/v1/merchant/invoices/:id returns { invoice, items }
   */
  async getById(id: string): Promise<PaymentLink> {
    const response = await api.get<ApiResponse<{ invoice?: RawLinkInvoice } & Partial<RawLinkInvoice>>>(`/merchant/invoices/${id}`);

    if (response.success && response.data) {
      const inv = (response.data.invoice || response.data) as RawLinkInvoice;
      return toPaymentLink(inv);
    }

    throw new Error('Failed to get payment link');
  },

  /**
   * Create payment link
   * POST /api/v1/merchant/payment-links
   */
  async create(data: CreatePaymentLinkDto): Promise<PaymentLink> {
    const response = await api.post<ApiResponse<{
      invoice: any;
      paymentUrl: string;
    }>>('/merchant/payment-links', {
      // Backend accepts only: amount (required), customerPhone (required), customerName, description, expiresInHours
      customerPhone: data.customerPhone,
      description: data.description || data.name,
      amount: data.amount === 'open' ? undefined : data.amount,
      // Without an expiry date the link is valid for 1 year (the backend defaults to 24 hours when omitted)
      expiresInHours: data.expiryType === 'date' && data.expiresAt
        ? Math.max(1, Math.ceil((new Date(`${data.expiresAt}T23:59:59`).getTime() - Date.now()) / 3600000))
        : 24 * 365,
    });

    if (response.success && response.data) {
      const { invoice, paymentUrl } = response.data;
      return {
        id: invoice.id,
        name: data.name,
        url: paymentUrl,
        paymentUrl,
        amount: data.amount,
        status: 'active',
        usageCount: 0,
        paymentLinkToken: invoice.paymentLinkToken,
        createdAt: invoice.createdAt || new Date().toISOString(),
      };
    }

    throw new Error('Failed to create payment link');
  },

  /**
   * Update payment link
   * ⚠️ ناقص بالنواة - نستخدم تحديث الفاتورة
   */
  async update(id: string, data: UpdatePaymentLinkDto): Promise<PaymentLink> {
    // PUT /merchant/invoices/:id accepts drafts only and rejects unknown fields (no totalAmount):
    // the amount is sent as the single line item
    const response = await api.put<ApiResponse<RawLinkInvoice>>(`/merchant/invoices/${id}`, {
      notes: data.name,
      items: typeof data.amount === 'number'
        ? [{ description: data.name || 'Payment', quantity: 1, unitPrice: data.amount }]
        : undefined,
    });

    if (response.success && response.data) {
      const link = toPaymentLink(response.data);
      return { ...link, name: data.name || link.name };
    }

    throw new Error('Failed to update payment link');
  },

  /**
   * Delete payment link
   * Payment links are sent invoices, which DELETE rejects (drafts only): the link is cancelled instead
   * POST /api/v1/merchant/invoices/:id/cancel
   */
  async delete(id: string): Promise<void> {
    const response = await api.post<ApiResponse>(`/merchant/invoices/${id}/cancel`);
    if (!response.success) {
      throw new Error('Failed to cancel payment link');
    }
  },

  /**
   * Toggle payment link status
   * ⚠️ ناقص بالنواة
   */
  async toggleStatus(id: string, status: 'active' | 'disabled'): Promise<PaymentLink> {
    // النواة لا توفر تعطيل/تفعيل روابط الدفع
    // يمكن إلغاء الفاتورة كبديل للتعطيل
    if (status === 'disabled') {
      await this.delete(id);
    }

    return this.getById(id);
  },

  /**
   * Get QR code for payment link
   * ⚠️ ناقص بالنواة - يمكن توليده من الـ URL
   */
  async getQRCode(id: string): Promise<string> {
    // النواة لا توفر endpoint لـ QR code لروابط الدفع
    // يمكن توليد QR من الـ payment URL في الواجهة
    console.warn('QR code generation is not directly supported by backend');

    // نُرجع الـ payment link كـ base64 string للتوليد في الواجهة
    const link = await this.getById(id);
    return link.url;
  },
};

export default paymentLinksService;
