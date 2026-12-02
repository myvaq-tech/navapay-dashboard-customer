/**
 * Transactions Service
 * NavaPay Merchant Dashboard
 */

import { api, ApiResponse, PaginatedResponse } from './api';
import { reportsService } from './reports.service';

export interface Transaction {
  id: string;
  type: 'payment' | 'refund' | 'transfer';
  amount: number;
  status: 'completed' | 'pending' | 'failed' | 'processing' | 'refunded' | 'partially_refunded' | 'cancelled';
  method: 'nfc' | 'qr' | 'phone';
  customerName: string;
  customerPhone: string;
  employeeId?: string;
  employeeName?: string;
  branchId?: string;
  branchName?: string;
  description?: string;
  createdAt: string;
}

export interface TransactionFilters {
  type?: 'payment' | 'refund' | 'transfer';
  status?: 'completed' | 'pending' | 'failed';
  method?: 'nfc' | 'qr' | 'phone';
  employeeId?: string;
  branchId?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export interface TransactionStats {
  totalAmount: number;
  totalTransactions: number;
  averageTransaction: number;
  highestTransaction: number;
}

// Backend max page size (ListTransactionsDto: limit <= 100), used when filtering on the client
const CLIENT_FILTER_FETCH_LIMIT = 100;

// GET /merchant/transactions row (Payment entity + customer name/phone, null when the payer is unknown)
interface MerchantPaymentRow {
  id: string;
  amount: string;
  status: Transaction['status'];
  paymentMethod: string;
  branchId: string | null;
  orderDescription?: string;
  createdAt: string;
  customerName?: string | null;
  customerPhone?: string | null;
}

const methodMap: Record<string, Transaction['method']> = { nfc: 'nfc', qr_code: 'qr', wallet: 'phone' };

const toTransaction = (t: MerchantPaymentRow): Transaction => ({
  id: t.id,
  type: 'payment',
  amount: Number(t.amount),
  status: t.status,
  method: methodMap[t.paymentMethod] || (t.paymentMethod as Transaction['method']),
  customerName: t.customerName || '',
  customerPhone: t.customerPhone || '',
  branchId: t.branchId || undefined,
  description: t.orderDescription,
  createdAt: t.createdAt,
});

export const transactionsService = {
  /**
   * List transactions with filters
   */
  async list(filters?: TransactionFilters): Promise<PaginatedResponse<Transaction> & { truncated?: boolean }> {
    try {
      const page = filters?.page || 1;
      const limit = Math.min(filters?.limit || 20, CLIENT_FILTER_FETCH_LIMIT);
      const search = filters?.search?.trim().toLowerCase();
      // The backend filters by date only (startDate/endDate); every other filter is applied here
      const needsClientFilter = !!(filters?.type || filters?.status || filters?.method ||
        filters?.branchId || filters?.employeeId || search);

      const response = await api.get<ApiResponse<{
        transactions: MerchantPaymentRow[];
        pagination: { page: number; limit: number; total: number; totalPages: number };
      }>>('/merchant/transactions', {
        // Client-side filters run over the newest payments in the date range (backend max page size)
        // and are paginated locally, so the totals always describe what is displayed
        page: needsClientFilter ? 1 : page,
        limit: needsClientFilter ? CLIENT_FILTER_FETCH_LIMIT : limit,
        startDate: filters?.from || undefined,
        // Date-only end dates include the whole selected day
        endDate: filters?.to && filters.to.length === 10 ? `${filters.to}T23:59:59.999Z` : filters?.to || undefined,
      });
      if (!response.success || !response.data?.transactions) {
        return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
      }

      const { transactions, pagination } = response.data;
      const mapped = transactions.map(toTransaction);

      if (!needsClientFilter) {
        return {
          success: true,
          data: mapped,
          page: pagination?.page || page,
          total: pagination?.total ?? mapped.length,
          totalPages: pagination?.totalPages || 1,
        };
      }

      const filtered = mapped.filter(t =>
        (!filters?.type || t.type === filters.type) &&
        (!filters?.status || t.status === filters.status) &&
        (!filters?.method || t.method === filters.method) &&
        (!filters?.branchId || t.branchId === filters.branchId) &&
        (!filters?.employeeId || t.employeeId === filters.employeeId) &&
        (!search || t.id.toLowerCase().includes(search) || (t.description || '').toLowerCase().includes(search) ||
          t.customerName.toLowerCase().includes(search) || t.customerPhone.includes(search)));

      return {
        success: true,
        data: filtered.slice((page - 1) * limit, page * limit),
        page,
        total: filtered.length,
        totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
        truncated: (pagination?.total ?? 0) > transactions.length,
      };
    } catch {
      // API not available
    }
    return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
  },

  /**
   * Get transaction by ID
   */
  async getById(id: string): Promise<Transaction> {
    const response = await api.get<ApiResponse<Transaction>>(`/merchant/transactions/${id}`);
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('Failed to get transaction');
  },

  /**
   * Get transaction stats
   */
  async getStats(filters?: { from?: string; to?: string }): Promise<TransactionStats> {
    try {
      const response = await api.get<ApiResponse<TransactionStats>>('/merchant/transactions/stats', filters);
      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // API not available
    }
    return { totalAmount: 0, totalTransactions: 0, averageTransaction: 0, highestTransaction: 0 };
  },

  /**
   * Request refund
   * POST /api/v1/merchant/payments/:id/refund
   */
  async requestRefund(transactionId: string, amount?: number, reason?: string): Promise<Transaction> {
    const response = await api.post<ApiResponse<Transaction>>(`/merchant/payments/${transactionId}/refund`, {
      amount,
      reason
    });
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('Failed to request refund');
  },

  /**
   * Export transactions
   */
  async export(filters?: TransactionFilters & { format?: 'csv' | 'json' }): Promise<Blob> {
    // Backend route: /merchant/reports/transactions/export (JSON is converted to CSV in reportsService)
    const result = await reportsService.exportTransactions({ from: filters?.from || '', to: filters?.to || '', status: filters?.status });
    return new Blob([result.data], { type: 'text/csv' });
  },
};

export default transactionsService;
