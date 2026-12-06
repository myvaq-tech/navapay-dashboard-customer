/**
 * Invoices Service
 * NavaPay Merchant Dashboard
 */

import { api, ApiResponse, PaginatedResponse } from './api';

export interface InvoiceItem {
  description: string;
  quantity: number;
  unitPrice: number;
  price: number; // alias for unitPrice for backward compatibility
  amount: number;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: InvoiceItem[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  status: 'draft' | 'pending' | 'paid' | 'overdue' | 'cancelled';
  dueDate: string;
  notes?: string;
  paymentLink?: string;
  createdAt: string;
  paidAt?: string;
}

export interface CreateInvoiceDto {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
  }>;
  tax?: number;
  discount?: number;
  dueDate: string;
  notes?: string;
  sendReminder?: boolean;
  sendNow?: boolean;
  status?: 'draft';
}

export interface UpdateInvoiceDto {
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  items?: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
  }>;
  tax?: number;
  discount?: number;
  dueDate?: string;
  notes?: string;
  status?: 'draft' | 'pending' | 'paid' | 'overdue' | 'cancelled';
}

// Manual mark-paid: the backend accepts cash or other only
export interface MarkInvoicePaidDto {
  method: 'cash' | 'other';
  reference?: string;
  note?: string;
  // ISO date; backend defaults to now and rejects future dates
  paidAt?: string;
}

// Tab counts from GET /merchant/invoices/stats (undefined when the backend shape cannot provide it)
export type InvoiceStatusCounts = Partial<Record<'all' | 'draft' | 'pending' | 'paid' | 'overdue' | 'cancelled', number>>;

// Backend returns invoices with string amounts (totalAmount...) and sent/viewed/expired statuses
const normalizeInvoice = (inv: Invoice): Invoice => {
  const raw = inv as unknown as {
    status: string;
    customerName: string | null;
    subtotal: string | number;
    taxAmount?: string;
    discountAmount?: string;
    totalAmount?: string;
    dueDate: string | null;
    paidAt: string | null;
    paymentLinkToken?: string | null;
    notes: string | null;
  };
  if (raw.totalAmount === undefined) return inv;
  const isPastDue = !!raw.dueDate && new Date(raw.dueDate).getTime() < Date.now();
  const statusMap: Record<string, Invoice['status']> = {
    sent: isPastDue ? 'overdue' : 'pending',
    viewed: isPastDue ? 'overdue' : 'pending',
    expired: 'overdue',
  };
  return {
    ...inv,
    customerName: raw.customerName || '',
    items: inv.items || [],
    subtotal: Number(raw.subtotal),
    tax: Number(raw.taxAmount),
    discount: Number(raw.discountAmount),
    total: Number(raw.totalAmount),
    status: statusMap[raw.status] || (raw.status as Invoice['status']),
    dueDate: raw.dueDate || '',
    notes: raw.notes || undefined,
    paymentLink: raw.paymentLinkToken ? `/api/v1/pay/${raw.paymentLinkToken}` : undefined,
    paidAt: raw.paidAt || undefined,
  };
};

// Backend max page size (ListInvoicesQueryDto: limit <= 100), used when filtering on the client
const CLIENT_FILTER_FETCH_LIMIT = 100;

export const invoicesService = {
  /**
   * List invoices
   * GET /api/v1/merchant/invoices
   */
  async list(params?: {
    page?: number;
    limit?: number;
    status?: string;
    customerPhone?: string;
    search?: string;
  }): Promise<PaginatedResponse<Invoice> & { truncated?: boolean }> {
    try {
      const page = params?.page || 1;
      const limit = params?.limit || 20;
      const search = params?.search?.trim().toLowerCase();
      const fetchPage = (query: { page: number; limit: number; status?: string }) =>
        api.get<ApiResponse<Invoice[]> & { pagination?: { page: number; total: number; totalPages: number } }>('/merchant/invoices', {
          ...query,
          customerPhone: params?.customerPhone,
        });

      // 'pending' / 'overdue' are UI statuses derived from sent/viewed/expired + due date, and the backend
      // has no search: these are filtered here over the newest invoices (backend max page size) and
      // paginated locally, so the totals always describe what is displayed
      const needsClientFilter = params?.status === 'pending' || params?.status === 'overdue' || !!search;

      if (!needsClientFilter) {
        const response = await fetchPage({ page, limit, status: params?.status });
        if (response.success && response.data) {
          return {
            success: true,
            data: response.data.map(normalizeInvoice),
            page: response.pagination?.page || page,
            total: response.pagination?.total ?? response.data.length,
            totalPages: response.pagination?.totalPages || 1,
          };
        }
        return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
      }

      const backendStatuses = ['draft', 'sent', 'viewed', 'paid', 'cancelled', 'expired'];
      // Pending invoices are sent (or viewed by the customer) on the backend
      const statusQueries: Array<string | undefined> = params?.status === 'pending'
        ? ['sent', 'viewed']
        : [params?.status && backendStatuses.includes(params.status) ? params.status : undefined];
      const responses = await Promise.all(
        statusQueries.map(status => fetchPage({ page: 1, limit: CLIENT_FILTER_FETCH_LIMIT, status })),
      );
      if (!responses.every(r => r.success && r.data)) {
        return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
      }

      const truncated = responses.some(r => (r.pagination?.total ?? 0) > (r.data?.length ?? 0));
      const filtered = responses
        .flatMap(r => r.data || [])
        .map(normalizeInvoice)
        .filter(inv =>
          (!params?.status || params.status === 'all' || inv.status === params.status) &&
          (!search ||
            (inv.invoiceNumber || '').toLowerCase().includes(search) ||
            inv.customerName.toLowerCase().includes(search) ||
            (inv.customerPhone || '').includes(search)))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

      return {
        success: true,
        data: filtered.slice((page - 1) * limit, page * limit),
        page,
        total: filtered.length,
        totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
        truncated,
      };
    } catch {
      // API not available
    }
    return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
  },

  /**
   * Get invoice by ID
   * GET /api/v1/merchant/invoices/:id
   */
  async getById(id: string): Promise<Invoice> {
    const response = await api.get<ApiResponse<Invoice>>(`/merchant/invoices/${id}`);
    if (response.success && response.data) {
      // Backend returns { invoice, items } with string amounts and different statuses
      const raw = response.data as unknown as {
        invoice?: {
          id: string;
          invoiceNumber: string;
          customerName: string | null;
          customerPhone: string;
          status: string;
          subtotal: string;
          taxAmount: string;
          discountAmount: string;
          totalAmount: string;
          dueDate: string | null;
          paidAt: string | null;
          paymentLinkToken: string | null;
          notes: string | null;
          createdAt: string;
        };
        items?: Array<{ description: string; quantity: string; unitPrice: string; total: string }>;
      };
      if (raw.invoice) {
        const inv = raw.invoice;
        const isPastDue = !!inv.dueDate && new Date(inv.dueDate).getTime() < Date.now();
        const statusMap: Record<string, Invoice['status']> = {
          sent: isPastDue ? 'overdue' : 'pending',
          viewed: isPastDue ? 'overdue' : 'pending',
          expired: 'overdue',
        };
        return {
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          customerName: inv.customerName || '',
          customerPhone: inv.customerPhone,
          items: (raw.items || []).map(item => ({
            description: item.description,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            price: Number(item.unitPrice),
            amount: Number(item.total),
          })),
          subtotal: Number(inv.subtotal),
          tax: Number(inv.taxAmount),
          discount: Number(inv.discountAmount),
          total: Number(inv.totalAmount),
          status: statusMap[inv.status] || (inv.status as Invoice['status']),
          dueDate: inv.dueDate || '',
          notes: inv.notes || undefined,
          paymentLink: inv.paymentLinkToken ? `/api/v1/pay/${inv.paymentLinkToken}` : undefined,
          createdAt: inv.createdAt,
          paidAt: inv.paidAt || undefined,
        };
      }
      return response.data;
    }
    throw new Error('Failed to get invoice');
  },

  /**
   * Create invoice
   * POST /api/v1/merchant/invoices
   */
  async create(data: CreateInvoiceDto): Promise<Invoice> {
    // Backend accepts taxAmount/discountAmount/sendImmediately and rejects customerEmail/tax/discount/sendReminder/sendNow/status
    const response = await api.post<ApiResponse<Invoice>>('/merchant/invoices', {
      customerPhone: data.customerPhone,
      customerName: data.customerName || undefined,
      items: data.items,
      taxAmount: data.tax || undefined,
      discountAmount: data.discount || undefined,
      dueDate: data.dueDate || undefined,
      notes: data.notes || undefined,
      sendImmediately: data.sendNow || undefined,
    });
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('Failed to create invoice');
  },

  /**
   * Update invoice
   * PUT /api/v1/merchant/invoices/:id (النواة تستخدم PUT)
   */
  async update(id: string, data: UpdateInvoiceDto): Promise<Invoice> {
    // Backend UpdateInvoiceDto (drafts only) accepts customerPhone/customerName/items/taxAmount/
    // discountAmount/dueDate/notes and rejects unknown fields (customerEmail/tax/discount/status)
    const response = await api.put<ApiResponse<Invoice>>(`/merchant/invoices/${id}`, {
      customerPhone: data.customerPhone || undefined,
      customerName: data.customerName !== undefined ? data.customerName : undefined,
      items: data.items,
      taxAmount: data.tax !== undefined ? data.tax : undefined,
      discountAmount: data.discount !== undefined ? data.discount : undefined,
      dueDate: data.dueDate || undefined,
      notes: data.notes !== undefined ? data.notes : undefined,
    });
    if (response.success && response.data) {
      return normalizeInvoice(response.data);
    }
    throw new Error('Failed to update invoice');
  },

  /**
   * Invoice counts per status
   * GET /api/v1/merchant/invoices/stats
   * Two backend controllers declare this route with different shapes:
   * - invoicing: { total, paid, pending (sent+viewed incl. past due), overdue, draft, ... }
   * - merchant-stats: { total, paid, pending (sent+viewed+draft), overdue, ... } (no draft)
   */
  async getStats(): Promise<InvoiceStatusCounts> {
    const response = await api.get<ApiResponse<Record<string, unknown>>>('/merchant/invoices/stats');
    if (!response.success || !response.data) {
      throw new Error('Failed to get invoice stats');
    }
    const raw = response.data;
    const num = (v: unknown): number | undefined => {
      if (v === undefined || v === null || v === '') return undefined;
      const n = Number(v);
      return Number.isFinite(n) ? n : undefined;
    };
    const total = num(raw.total);
    const paid = num(raw.paid);
    const overdue = num(raw.overdue);
    const draft = num(raw.draft);
    const pendingRaw = num(raw.pending);
    // UI "pending" excludes past-due invoices (shown as overdue); only derivable when draft is reported separately
    const pending = draft !== undefined && pendingRaw !== undefined && overdue !== undefined
      ? Math.max(0, pendingRaw - overdue)
      : undefined;
    return { all: total, paid, overdue, draft, pending };
  },

  /**
   * Delete invoice
   * DELETE /api/v1/merchant/invoices/:id
   */
  async delete(id: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/merchant/invoices/${id}`);
    if (!response.success) {
      throw new Error('Failed to delete invoice');
    }
  },

  /**
   * Send invoice
   * POST /api/v1/merchant/invoices/:id/send
   */
  async sendInvoice(id: string): Promise<void> {
    const response = await api.post<ApiResponse>(`/merchant/invoices/${id}/send`);
    if (!response.success) {
      throw new Error('Failed to send invoice');
    }
  },

  /**
   * Send payment reminder for an invoice
   * POST /api/v1/merchant/reminders (relatedType: invoice); /send accepts drafts only
   */
  async sendPaymentReminder(invoice: Pick<Invoice, 'id' | 'invoiceNumber' | 'customerName' | 'customerPhone' | 'total'>): Promise<void> {
    const response = await api.post<ApiResponse>('/merchant/reminders', {
      customerPhone: invoice.customerPhone,
      customerName: invoice.customerName || undefined,
      relatedType: 'invoice',
      relatedId: invoice.id,
      amount: invoice.total,
      message: invoice.invoiceNumber
        ? `تذكير بدفع الفاتورة ${invoice.invoiceNumber} بقيمة ${invoice.total} ل.س`
        : `تذكير بدفع فاتورة بقيمة ${invoice.total} ل.س`,
      // Backend requires sendAt in the future; the sender job runs every minute
      sendAt: new Date(Date.now() + 60 * 1000).toISOString(),
    });
    if (!response.success) {
      throw new Error('Failed to send reminder');
    }
  },

  /**
   * Mark invoice as paid
   * POST /api/v1/merchant/invoices/:id/mark-paid (PUT does not accept status)
   */
  async markAsPaid(id: string, data: MarkInvoicePaidDto = { method: 'cash' }): Promise<Invoice> {
    const response = await api.post<ApiResponse<Invoice>>(`/merchant/invoices/${id}/mark-paid`, {
      method: data.method,
      reference: data.reference || undefined,
      note: data.note || undefined,
      paidAt: data.paidAt || undefined,
    });
    if (response.success && response.data) {
      return normalizeInvoice(response.data);
    }
    throw new Error('Failed to mark as paid');
  },

  /**
   * Cancel invoice
   * POST /api/v1/merchant/invoices/:id/cancel
   */
  async cancel(id: string): Promise<Invoice> {
    const response = await api.post<ApiResponse<Invoice>>(`/merchant/invoices/${id}/cancel`);
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('Failed to cancel invoice');
  },
};

export default invoicesService;
