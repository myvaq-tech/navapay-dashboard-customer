/**
 * Reports Service
 * NavaPay Merchant Dashboard
 */

import { api, ApiResponse } from './api';

export interface SalesReport {
  totalSales: number;
  transactionsCount: number;
  averageTransaction: number;
  salesByMethod: Record<string, number>;
  /** Real transaction count per method (same keys as salesByMethod) */
  countByMethod?: Record<string, number>;
  /** Largest / smallest completed payment in the range (backend highestTransaction / lowestTransaction) */
  highestTransaction?: number;
  lowestTransaction?: number;
  salesByDay: Array<{
    date: string;
    amount: number;
    count: number;
  }>;
}

export interface DailyReport {
  date: string;
  sales: number;
  transactions: number;
  refunds: number;
  netSales: number;
  hourlyBreakdown: Array<{
    hour: number;
    amount: number;
    count: number;
  }>;
  paymentMethods?: Array<{
    method: string;
    amount: number;
    count: number;
  }>;
}

export interface MonthlyReport {
  month: string;
  year: number;
  totalSales: number;
  totalTransactions: number;
  averageDaily: number;
  bestDay: {
    date: string;
    amount: number;
  };
  worstDay: {
    date: string;
    amount: number;
  };
  dailyBreakdown: Array<{
    date: string;
    amount: number;
    count: number;
  }>;
}

export interface YearlyReport {
  year: number;
  totalSales: number;
  totalTransactions: number;
  averageMonthly: number;
  bestMonth: {
    month: string;
    amount: number;
  };
  monthlyBreakdown: Array<{
    month: string;
    amount: number;
    count: number;
  }>;
  growthRate: number;
}

export interface TransactionExport {
  data: string; // CSV or JSON string
  filename: string;
}

export const reportsService = {
  /**
   * Get sales report
   */
  async getSalesReport(from: string, to: string): Promise<SalesReport> {
    try {
      // `to` is end-of-day so the selected last day (today) is included (the backend compares created_at <= to)
      const response = await api.get<ApiResponse<SalesReport>>('/merchant/reports/sales', {
        from,
        to: to && to.length === 10 ? `${to}T23:59:59.999Z` : to,
      });
      if (response.success && response.data) {
        // Backend: amounts as strings, byPaymentMethod as an array, byDay[{ day: 'YYYY-MM-DD', amount, count }] (days with sales only)
        const raw = response.data as unknown as {
          totalSales: string | number;
          transactionsCount: number;
          averageTransaction: string | number;
          highestTransaction?: string | number;
          lowestTransaction?: string | number;
          byPaymentMethod?: Array<{ method: string; amount: string | number; count: number }>;
          byDay?: Array<{ day: string; amount: string | number; count: number }>;
        };
        const methodKey: Record<string, string> = { qr_code: 'qr', wallet: 'phone' };
        // One entry per calendar day in the range (zero when no sales) so the chart, table and daily average cover the whole period
        const salesByDay: SalesReport['salesByDay'] = [];
        const byDay = new Map((raw.byDay || []).map(d => [d.day, d]));
        for (let d = new Date(`${from.slice(0, 10)}T00:00:00Z`); d <= new Date(`${to.slice(0, 10)}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
          const key = d.toISOString().slice(0, 10);
          const found = byDay.get(key);
          salesByDay.push({ date: key, amount: Number(found?.amount || 0), count: Number(found?.count || 0) });
        }
        return {
          totalSales: Number(raw.totalSales) || 0,
          transactionsCount: Number(raw.transactionsCount) || 0,
          averageTransaction: Number(raw.averageTransaction) || 0,
          salesByMethod: (raw.byPaymentMethod || []).reduce<Record<string, number>>((acc, m) => {
            const key = methodKey[m.method] || m.method;
            acc[key] = (acc[key] || 0) + Number(m.amount);
            return acc;
          }, {}),
          countByMethod: (raw.byPaymentMethod || []).reduce<Record<string, number>>((acc, m) => {
            const key = methodKey[m.method] || m.method;
            acc[key] = (acc[key] || 0) + (Number(m.count) || 0);
            return acc;
          }, {}),
          highestTransaction: Number(raw.highestTransaction) || 0,
          lowestTransaction: Number(raw.lowestTransaction) || 0,
          salesByDay,
        };
      }
    } catch {
      // API not available
    }
    return { totalSales: 0, transactionsCount: 0, averageTransaction: 0, salesByMethod: {}, salesByDay: [] };
  },

  /**
   * Get daily report
   */
  async getDailyReport(date?: string): Promise<DailyReport> {
    try {
      const params = date ? { date } : {};
      const response = await api.get<ApiResponse<DailyReport>>('/merchant/reports/daily', params);
      if (response.success && response.data) {
        // Backend: { date, totalSales (string), transactionsCount, byHour[], byPaymentMethod[] }; no refunds data
        const raw = response.data as unknown as {
          date: string;
          totalSales: string | number;
          transactionsCount: number;
          byHour?: Array<{ hour: number; amount: string | number; count: number }>;
          byPaymentMethod?: Array<{ method: string; amount: string | number; count: number }>;
        };
        const methodLabel: Record<string, string> = { nfc: 'NFC', qr_code: 'QR Code', wallet: 'رقم الجوال', link: 'رابط دفع' };
        return {
          date: raw.date,
          sales: Number(raw.totalSales) || 0,
          transactions: Number(raw.transactionsCount) || 0,
          refunds: 0,
          // No refunds data from the backend, so net revenue equals sales
          netSales: Number(raw.totalSales) || 0,
          hourlyBreakdown: (raw.byHour || []).map(h => ({ hour: Number(h.hour), amount: Number(h.amount), count: Number(h.count) })),
          paymentMethods: (raw.byPaymentMethod || []).map(m => ({
            method: methodLabel[m.method] || m.method,
            amount: Number(m.amount) || 0,
            count: Number(m.count) || 0,
          })),
        };
      }
    } catch {
      // API not available
    }
    return { date: new Date().toISOString().split('T')[0], sales: 0, transactions: 0, refunds: 0, netSales: 0, hourlyBreakdown: [] };
  },

  /**
   * Get monthly report
   */
  async getMonthlyReport(month?: number, year?: number): Promise<MonthlyReport> {
    try {
      const params: any = {};
      if (month) params.month = month;
      if (year) params.year = year;
      const response = await api.get<ApiResponse<MonthlyReport>>('/merchant/reports/monthly', params);
      if (response.success && response.data) {
        // Backend: { month (number), year, totalSales (string), transactionsCount, byDay[{ day, amount, count }] } (days with sales only)
        const raw = response.data as unknown as {
          month: number | string;
          year: number;
          totalSales: string | number;
          transactionsCount: number;
          byDay?: Array<{ day: number; amount: string | number; count: number }>;
        };
        const now = new Date();
        const m = Number(raw.month) || month || now.getMonth() + 1;
        const y = Number(raw.year) || year || now.getFullYear();
        const daysInMonth = new Date(y, m, 0).getDate();
        const pad = (n: number) => String(n).padStart(2, '0');
        // One entry per calendar day so the page's day labels and 7-day groups line up
        const dailyBreakdown = Array.from({ length: daysInMonth }, (_, i) => {
          const found = (raw.byDay || []).find(d => Number(d.day) === i + 1);
          return { date: `${y}-${pad(m)}-${pad(i + 1)}`, amount: Number(found?.amount || 0), count: Number(found?.count || 0) };
        });
        const totalSales = Number(raw.totalSales) || 0;
        const elapsedDays = y === now.getFullYear() && m === now.getMonth() + 1 ? now.getDate() : daysInMonth;
        const ranked = dailyBreakdown.filter(d => d.amount > 0).sort((a, b) => b.amount - a.amount);
        return {
          month: String(m),
          year: y,
          totalSales,
          totalTransactions: Number(raw.transactionsCount) || 0,
          averageDaily: elapsedDays > 0 ? totalSales / elapsedDays : 0,
          bestDay: ranked.length ? { date: ranked[0].date, amount: ranked[0].amount } : { date: '', amount: 0 },
          worstDay: ranked.length ? { date: ranked[ranked.length - 1].date, amount: ranked[ranked.length - 1].amount } : { date: '', amount: 0 },
          dailyBreakdown,
        };
      }
    } catch {
      // API not available
    }
    return { month: '', year: new Date().getFullYear(), totalSales: 0, totalTransactions: 0, averageDaily: 0, bestDay: { date: '', amount: 0 }, worstDay: { date: '', amount: 0 }, dailyBreakdown: [] };
  },

  /**
   * Get yearly report
   */
  async getYearlyReport(year?: number): Promise<YearlyReport> {
    try {
      const params = year ? { year } : {};
      const response = await api.get<ApiResponse<YearlyReport>>('/merchant/reports/yearly', params);
      if (response.success && response.data) {
        // Backend: { year, totalSales (string), transactionsCount, byMonth[{ month (1-12), amount, count }] } (months with sales only)
        const raw = response.data as unknown as {
          year: number;
          totalSales: string | number;
          transactionsCount: number;
          byMonth?: Array<{ month: number; amount: string | number; count: number }>;
        };
        const now = new Date();
        const y = Number(raw.year) || year || now.getFullYear();
        // One entry per month (Jan..Dec) so the page's month labels (by index) line up
        const monthlyBreakdown = Array.from({ length: 12 }, (_, i) => {
          const found = (raw.byMonth || []).find(mm => Number(mm.month) === i + 1);
          return { month: new Date(y, i, 1).toLocaleDateString('ar-SY-u-nu-latn', { month: 'long' }), amount: Number(found?.amount || 0), count: Number(found?.count || 0) };
        });
        const totalSales = Number(raw.totalSales) || 0;
        const elapsedMonths = y === now.getFullYear() ? now.getMonth() + 1 : 12;
        const best = monthlyBreakdown.filter(mm => mm.amount > 0).sort((a, b) => b.amount - a.amount)[0];
        return {
          year: y,
          totalSales,
          totalTransactions: Number(raw.transactionsCount) || 0,
          averageMonthly: elapsedMonths > 0 ? totalSales / elapsedMonths : 0,
          bestMonth: best ? { month: best.month, amount: best.amount } : { month: '', amount: 0 },
          monthlyBreakdown,
          growthRate: 0,
        };
      }
    } catch {
      // API not available
    }
    return { year: new Date().getFullYear(), totalSales: 0, totalTransactions: 0, averageMonthly: 0, bestMonth: { month: '', amount: 0 }, monthlyBreakdown: [], growthRate: 0 };
  },

  /**
   * Export transactions
   */
  async exportTransactions(params: {
    from: string;
    to: string;
    format?: 'csv' | 'json';
    status?: string;
  }): Promise<TransactionExport> {
    // Backend: GET /merchant/reports/transactions/export?format=json returns a plain JSON array (snake_case), not { success, data }.
    // `to` is end-of-day so the selected last day is included (the backend compares created_at <= to).
    const response = await api.get<ApiResponse<TransactionExport> | Array<Record<string, unknown>>>('/merchant/reports/transactions/export', {
      format: 'json',
      from: params.from || undefined,
      to: params.to && params.to.length === 10 ? `${params.to}T23:59:59.999Z` : params.to || undefined,
    });
    if (Array.isArray(response)) {
      const rows = params.status ? response.filter(r => r.status === params.status) : response;
      const columns = ['reference_number', 'amount', 'currency', 'fee_amount', 'net_amount', 'payment_method', 'status', 'created_at', 'completed_at'];
      const headers = ['Reference', 'Amount', 'Currency', 'Fee', 'Net Amount', 'Payment Method', 'Status', 'Created At', 'Completed At'];
      const escape = (v: unknown) => {
        const s = v === null || v === undefined ? '' : String(v);
        return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
      };
      const csv = [headers.join(','), ...rows.map(r => columns.map(c => escape(r[c])).join(','))].join('\n');
      // BOM so Excel opens the UTF-8 file correctly
      return { data: '\uFEFF' + csv, filename: `transactions-${params.from}-${params.to}.csv` };
    }
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('Failed to export transactions');
  },

  /**
   * Download exported file
   */
  downloadFile(content: string, filename: string, format: 'csv' | 'json' = 'csv') {
    const mimeType = format === 'csv' ? 'text/csv' : 'application/json';
    const blob = new Blob([content], { type: mimeType });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  },
};

export default reportsService;
