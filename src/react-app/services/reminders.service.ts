/**
 * Reminders Service
 * APIs: reminders.controller.ts -> /merchant/reminders/*
 */

import { api } from './api';

export interface Reminder {
  id: string;
  customerPhone: string;
  customerName?: string;
  amount: number;
  currency: string;
  message?: string;
  // Backend statuses: scheduled (mapped to 'pending') | sent | failed | cancelled
  status: 'pending' | 'sent' | 'cancelled' | 'failed';
  dueDate?: string;
  // Returned by the backend: scheduled send time, actual send time and the send error (failed reminders)
  sendAt?: string;
  sentAt?: string | null;
  errorMessage?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RemindersListResponse {
  reminders: Reminder[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateReminderDto {
  customerPhone: string;
  amount: number;
  currency?: string;
  message?: string;
  dueDate?: string;
}

export const remindersService = {
  /**
   * List reminders
   * GET /merchant/reminders
   */
  async list(params?: { page?: number; limit?: number; status?: string; customerPhone?: string }) {
    const response = await api.get<RemindersListResponse>('/merchant/reminders', {
      page: params?.page || 1,
      limit: params?.limit || 20,
      ...(params?.status && { status: params.status === 'pending' ? 'scheduled' : params.status }),
      ...(params?.customerPhone && { customerPhone: params.customerPhone }),
    });
    // Backend returns { success, data, pagination } with amount as a numeric string and status 'scheduled'
    const raw = response as unknown as {
      success: boolean;
      data?: Array<Omit<Reminder, 'amount' | 'status'> & { amount: string | number; status: string }>;
      pagination?: { page: number | string; limit: number | string; total: number };
    };
    if (raw.success && Array.isArray(raw.data)) {
      const limit = Number(raw.pagination?.limit) || params?.limit || 20;
      const total = raw.pagination?.total ?? raw.data.length;
      return {
        reminders: raw.data.map((r): Reminder => ({
          ...r,
          amount: Number(r.amount),
          status: r.status === 'scheduled' ? 'pending' : (r.status as Reminder['status']),
        })),
        pagination: {
          page: Number(raw.pagination?.page) || 1,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    }
    return response;
  },

  /**
   * Get single reminder
   * GET /merchant/reminders/:id
   */
  async getById(id: string) {
    return api.get<Reminder>(`/merchant/reminders/${id}`);
  },

  /**
   * Create reminder
   * POST /merchant/reminders
   */
  async create(data: CreateReminderDto) {
    // Backend requires message and a future sendAt, and rejects unknown fields (currency, dueDate)
    return api.post<Reminder>('/merchant/reminders', {
      customerPhone: data.customerPhone,
      amount: data.amount,
      message: data.message || 'تذكير بدفعة مستحقة',
      sendAt: new Date(Date.now() + 60 * 1000).toISOString(),
    });
  },

  /**
   * Cancel reminder
   * DELETE /merchant/reminders/:id
   */
  async cancel(id: string) {
    return api.delete(`/merchant/reminders/${id}`);
  },
};
