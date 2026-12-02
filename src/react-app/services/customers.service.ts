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
  type: 'payment' | 'refund' | 'transfer';
  status: 'completed' | 'pending' | 'failed';
  method: 'nfc' | 'qr' | 'phone';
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
      return response.data;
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
      const response = await api.get<PaginatedResponse<CustomerTransaction>>(
        `/merchant/customers/${id}/transactions`,
        params,
      );
      return response;
    } catch {
      // API not available
    }
    return { success: false, data: [], page: 1, total: 0, totalPages: 0 };
  },
};

export default customersService;
