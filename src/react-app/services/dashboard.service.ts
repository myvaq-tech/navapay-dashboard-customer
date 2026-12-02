/**
 * Dashboard Stats Service
 * NavaPay Merchant Dashboard
 */

import { api, ApiResponse } from './api';
import { transactionsService } from './transactions.service';

export interface TodayStats {
  sales: number;
  salesChange: number;
  transactionsCount: number;
  transactionsChange: number;
  averageTransaction: number;
  newCustomers: number;
}

export interface SalesDataPoint {
  date: string;
  amount: number;
}

export interface InvoiceStats {
  total: number;
  paid: number;
  pending: number;
  overdue: number;
  draft: number;
  totalAmount: number;
  paidAmount: number;
  pendingAmount: number;
  overdueAmount: number;
}

export interface RecentTransaction {
  id: string;
  type: string;
  amount: number;
  customerName: string;
  customerPhone: string;
  method: string;
  status: string;
  createdAt: string;
}

export const dashboardService = {
  /**
   * Get today's statistics
   */
  async getTodayStats(): Promise<TodayStats> {
    try {
      const response = await api.get<ApiResponse<TodayStats>>('/merchant/stats/today');
      if (response.success && response.data) {
        // One of the two duplicated backend routes returns sales/averageTransaction as strings
        return { ...response.data, sales: Number(response.data.sales), averageTransaction: Number(response.data.averageTransaction) };
      }
    } catch {
      // API not available
    }
    return { sales: 0, salesChange: 0, transactionsCount: 0, transactionsChange: 0, averageTransaction: 0, newCustomers: 0 };
  },

  /**
   * Get sales data for chart
   */
  async getSalesData(period: '7d' | '30d' | '90d' = '7d'): Promise<SalesDataPoint[]> {
    try {
      const response = await api.get<ApiResponse<SalesDataPoint[]>>('/merchant/stats/sales', { period });
      if (response.success && response.data) {
        // One duplicated backend route returns amount as a string and date as a full timestamp
        return response.data.map(d => ({ ...d, date: String(d.date).slice(0, 10), amount: Number(d.amount) || 0 }));
      }
    } catch {
      // API not available
    }
    return [];
  },

  /**
   * Get invoice statistics
   */
  async getInvoiceStats(): Promise<InvoiceStats> {
    try {
      const response = await api.get<ApiResponse<InvoiceStats>>('/merchant/invoices/stats');
      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // API not available
    }
    return { total: 0, paid: 0, pending: 0, overdue: 0, draft: 0, totalAmount: 0, paidAmount: 0, pendingAmount: 0, overdueAmount: 0 };
  },

  /**
   * Get recent transactions
   */
  async getRecentTransactions(limit = 10): Promise<RecentTransaction[]> {
    try {
      // Backend has no `sort` param (newest first by default) and returns { transactions, pagination };
      // reuse the transactions mapper instead of duplicating it
      const response = await transactionsService.list({ page: 1, limit });
      if (response.success && response.data) {
        return response.data;
      }
    } catch {
      // API not available
    }
    return [];
  },
};

export default dashboardService;
