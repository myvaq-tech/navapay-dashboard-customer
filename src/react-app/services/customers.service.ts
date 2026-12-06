/**
 * Customers Service
 * NavaPay Merchant Dashboard
 */

import { api, ApiResponse, PaginatedResponse } from './api';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  totalSpent: number;
  transactionsCount: number;
  lastTransactionAt?: string;
  notes?: string;
  tags?: string[];
  createdAt: string;
}

export interface CreateCustomerDto {
  name: string;
  phone: string;
  email?: string;
  notes?: string;
  tags?: string[];
}

export interface UpdateCustomerDto {
  name?: string;
  phone?: string;
  email?: string;
  notes?: string;
  tags?: string[];
}

export interface CustomerTransaction {
  id: string;
  amount: number;
  // Derived: refund when the payment status is refunded / partially_refunded
  type: 'payment' | 'refund' | 'transfer';
  status: 'completed' | 'pending' | 'failed' | 'processing' | 'refunded' | 'partially_refunded' | 'cancelled';
  method: 'nfc' | 'qr' | 'phone' | 'wallet' | 'link';
  referenceNumber?: string;
  employeeName?: string;
  branchName?: string;
  description?: string;
  createdAt: string;
}

export const customersService = {
  /**
   * List customers with pagination
   */
  async list(params?: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<PaginatedResponse<Customer>> {
    try {
      const response = await api.get<PaginatedResponse<Customer>>('/merchant/customers', {
        page: params?.page,
        limit: params?.limit,
        search: params?.search,
      });
      // Backend returns { success, data, pagination } and totalSpent as a numeric string
      const raw = response as unknown as {
        success: boolean;
        data?: Array<Omit<Customer, 'totalSpent'> & { totalSpent: string | number }>;
        pagination?: { page: number; limit: number; total: number; totalPages: number };
      };
      if (raw.success && raw.data && raw.pagination) {
        return {
          success: true,
          data: raw.data.map((c): Customer => ({ ...c, totalSpent: Number(c.totalSpent) })),
          page: raw.pagination.page,
          total: raw.pagination.total,
          totalPages: raw.pagination.totalPages,
        };
      }
      return response;
    } catch {
      // API not available
    }
    return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
  },

  /**
   * Get customer by ID
   */
  async getById(id: string): Promise<Customer> {
    const response = await api.get<ApiResponse<Customer>>(`/merchant/customers/${id}`);
    if (response.success && response.data) {
      // Backend returns totalSpent as a numeric string
      return {
        ...response.data,
        totalSpent: Number(response.data.totalSpent) || 0,
        transactionsCount: Number(response.data.transactionsCount) || 0,
      };
    }
    throw new Error('Failed to get customer');
  },

  /**
   * Create new customer
   */
  async create(data: CreateCustomerDto): Promise<Customer> {
    const response = await api.post<ApiResponse<Customer>>('/merchant/customers', data);
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('Failed to create customer');
  },

  /**
   * Update customer
   */
  async update(id: string, data: UpdateCustomerDto): Promise<Customer> {
    const response = await api.patch<ApiResponse<Customer>>(`/merchant/customers/${id}`, data);
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('Failed to update customer');
  },

  /**
   * Delete customer
   */
  async delete(id: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/merchant/customers/${id}`);
    if (!response.success) {
      throw new Error('Failed to delete customer');
    }
  },

  /**
   * Get customer transactions
   */
  async getTransactions(id: string, params?: {
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<CustomerTransaction>> {
    try {
      // Backend returns raw Payment rows: string amount, paymentMethod wallet/qr_code/nfc/link,
      // status incl. refunded/partially_refunded, referenceNumber; { page, limit, total, totalPages } pagination
      const response = await api.get<ApiResponse<Array<{
        id: string;
        referenceNumber?: string | null;
        amount: string | number;
        paymentMethod?: string;
        status: string;
        createdAt: string;
      }>> & { pagination?: { page: number | string; limit: number | string; total: number; totalPages?: number } }>(
        `/merchant/customers/${id}/transactions`,
        params,
      );
      if (response.success && Array.isArray(response.data)) {
        const methodMap: Record<string, CustomerTransaction['method']> = {
          wallet: 'wallet',
          qr_code: 'qr',
          nfc: 'nfc',
          link: 'link',
        };
        const total = response.pagination?.total ?? response.data.length;
        const limit = Number(response.pagination?.limit) || params?.limit || 20;
        return {
          success: true,
          data: response.data.map((p): CustomerTransaction => ({
            id: p.id,
            referenceNumber: p.referenceNumber || undefined,
            amount: Number(p.amount),
            type: p.status === 'refunded' || p.status === 'partially_refunded' ? 'refund' : 'payment',
            status: p.status as CustomerTransaction['status'],
            method: methodMap[p.paymentMethod || ''] || 'phone',
            createdAt: p.createdAt,
          })),
          page: Number(response.pagination?.page) || params?.page || 1,
          total,
          totalPages: response.pagination?.totalPages ?? Math.ceil(total / limit),
        };
      }
      return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
    } catch {
      // API not available
    }
    return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
  },
};

export default customersService;
