/**
 * Employees Service
 * NavaPay Merchant Dashboard
 */

import { api, ApiResponse, PaginatedResponse } from './api';

export interface Employee {
  id: string;
  name: string;
  phone: string;
  email?: string;
  // 'owner' is returned by the backend for the merchant owner account
  role: 'owner' | 'admin' | 'manager' | 'cashier' | 'accountant';
  pin?: string;
  permissions: string[];
  branchId?: string;
  branchName?: string;
  isActive: boolean;
  lastLoginAt?: string;
  createdAt: string;
}

export interface CreateEmployeeDto {
  name: string;
  phone: string;
  email?: string;
  role: 'admin' | 'manager' | 'cashier' | 'accountant';
  pinCode: string;
  permissions?: string[];
  branchId?: string;
}

export interface UpdateEmployeeDto {
  name?: string;
  phone?: string;
  email?: string;
  // 'owner' is accepted by the backend enum (it only refuses changing the owner's role to another one)
  role?: 'owner' | 'admin' | 'manager' | 'cashier' | 'accountant';
  pinCode?: string;
  branchId?: string;
  status?: 'active' | 'inactive' | 'suspended';
}

// Permission keys use the backend dot format (libs/features/src/employees/entities/employee-permission.entity.ts).
// POST /merchant/employees/:id/permissions rejects any key that is not in the backend list.
export const EMPLOYEE_PERMISSIONS = {
  // Dashboard
  DASHBOARD_VIEW: 'dashboard.view',

  // Payments
  PAYMENTS_ACCEPT: 'payments.accept',
  PAYMENTS_REFUND: 'payments.refund',
  PAYMENTS_VIEW: 'payments.view',

  // POS
  POS_ACCESS: 'pos.access',
  POS_REFUND: 'payments.refund', // backend has no separate POS refund key
  POS_DISCOUNT: 'pos.discount', // not supported by the backend yet

  // Transactions (backend: payments.*)
  TRANSACTIONS_VIEW: 'payments.view',
  TRANSACTIONS_EXPORT: 'reports.export',

  // Customers (not supported by the backend yet)
  CUSTOMERS_VIEW: 'customers.view',
  CUSTOMERS_MANAGE: 'customers.manage',

  // Invoices
  INVOICES_VIEW: 'invoices.view',
  INVOICES_CREATE: 'invoices.create',
  INVOICES_CANCEL: 'invoices.cancel',
  INVOICES_MANAGE: 'invoices.create',

  // Bulk transfers
  BULK_CREATE: 'bulk.create',
  BULK_APPROVE: 'bulk.approve',

  // Wallet
  WALLET_VIEW: 'wallet.view', // not supported by the backend yet
  WALLET_WITHDRAW: 'wallet.withdraw',
  WALLET_TRANSFER: 'wallet.withdraw',

  // Reports
  REPORTS_VIEW: 'reports.view',
  REPORTS_EXPORT: 'reports.export',

  // Settings
  SETTINGS_VIEW: 'settings.view', // not supported by the backend yet
  SETTINGS_MANAGE: 'settings.manage',

  // Employees
  EMPLOYEES_VIEW: 'employees.manage', // backend has a single employees permission
  EMPLOYEES_MANAGE: 'employees.manage',

  // Branches
  BRANCHES_VIEW: 'branches.view',
  BRANCHES_MANAGE: 'branches.manage',
};

// Backend returns status (active/inactive/suspended) instead of isActive
const normalizeEmployee = (employee: Employee): Employee => {
  const raw = employee as Employee & { status?: string };
  return {
    ...employee,
    isActive: raw.status ? raw.status === 'active' : employee.isActive,
  };
};

export const employeesService = {
  /**
   * List employees
   */
  async list(params?: {
    page?: number;
    limit?: number;
    branchId?: string;
    role?: string;
  }): Promise<PaginatedResponse<Employee>> {
    const response = await api.get<PaginatedResponse<Employee>>('/merchant/employees', {
      branchId: params?.branchId,
      role: params?.role,
    });
    // Backend returns { success, data: Employee[] } without pagination and rejects page/limit
    if (!response.success || !Array.isArray(response.data)) {
      throw new Error((response as { message?: string }).message || 'Failed to load employees');
    }
    return {
      success: true,
      data: response.data.map(normalizeEmployee),
      page: 1,
      total: response.data.length,
      totalPages: 1,
    };
  },

  /**
   * Get employee by ID
   */
  async getById(id: string): Promise<Employee> {
    const response = await api.get<ApiResponse<Employee>>(`/merchant/employees/${id}`);
    if (response.success && response.data) {
      return normalizeEmployee(response.data);
    }
    throw new Error(response.message || 'Failed to get employee');
  },

  /**
   * Create employee
   */
  async create(data: CreateEmployeeDto): Promise<Employee> {
    const response = await api.post<ApiResponse<Employee>>('/merchant/employees', data);
    if (response.success && response.data) {
      return normalizeEmployee(response.data);
    }
    throw new Error(response.message || 'Failed to create employee');
  },

  /**
   * Update employee
   * PUT /api/v1/merchant/employees/:id
   */
  async update(id: string, data: UpdateEmployeeDto): Promise<Employee> {
    const response = await api.put<ApiResponse<Employee>>(`/merchant/employees/${id}`, data);
    if (response.success && response.data) {
      return normalizeEmployee(response.data);
    }
    throw new Error(response.message || 'Failed to update employee');
  },

  /**
   * Delete employee
   */
  async delete(id: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/merchant/employees/${id}`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to delete employee');
    }
  },

  /**
   * Toggle employee active status
   */
  async toggleActive(id: string, isActive: boolean): Promise<Employee> {
    // Dedicated endpoints (POST /:id/activate | /:id/suspend) so the backend's owner protection applies
    return isActive ? employeesService.activate(id) : employeesService.suspend(id);
  },

  /**
   * Suspend employee (backend refuses to suspend the owner)
   * POST /api/v1/merchant/employees/:id/suspend
   */
  async suspend(id: string): Promise<Employee> {
    const response = await api.post<ApiResponse<Employee>>(`/merchant/employees/${id}/suspend`);
    if (response.success && response.data) {
      return normalizeEmployee(response.data);
    }
    throw new Error(response.message || 'Failed to suspend employee');
  },

  /**
   * Activate employee
   * POST /api/v1/merchant/employees/:id/activate
   */
  async activate(id: string): Promise<Employee> {
    const response = await api.post<ApiResponse<Employee>>(`/merchant/employees/${id}/activate`);
    if (response.success && response.data) {
      return normalizeEmployee(response.data);
    }
    throw new Error(response.message || 'Failed to activate employee');
  },

  /**
   * Replace employee permissions (dot keys, see EMPLOYEE_PERMISSIONS)
   * POST /api/v1/merchant/employees/:id/permissions
   */
  async assignPermissions(id: string, permissions: string[]): Promise<void> {
    const response = await api.post<ApiResponse>(`/merchant/employees/${id}/permissions`, { permissions });
    if (!response.success) {
      throw new Error(response.message || 'Failed to assign permissions');
    }
  },

  /**
   * Reset employee PIN
   * PUT /api/v1/merchant/employees/:id
   */
  async resetPin(id: string, newPin: string): Promise<void> {
    const response = await api.put<ApiResponse>(`/merchant/employees/${id}`, { pinCode: newPin });
    if (!response.success) {
      throw new Error(response.message || 'Failed to reset PIN');
    }
  },
};

export default employeesService;
