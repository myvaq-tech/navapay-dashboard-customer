/**
 * Branches Service
 * NavaPay Merchant Dashboard - Enterprise Only
 */

import { api, ApiResponse } from './api';

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  phone?: string;
  email?: string;
  managerEmployeeId?: string;
  managerName?: string;
  isMain: boolean;
  isActive: boolean;
  operatingHours?: {
    [day: string]: {
      open: string;
      close: string;
      closed?: boolean;
    };
  };
  employeesCount: number;
  createdAt: string;
}

export interface BranchStats {
  todaySales: number;
  todayTransactions: number;
  monthSales: number;
  monthTransactions: number;
  employeesCount: number;
  activeEmployees: number;
}

export interface CreateBranchDto {
  name: string;
  code: string;
  address: string;
  phone?: string;
  email?: string;
  managerEmployeeId?: string;
  operatingHours?: {
    [day: string]: {
      open: string;
      close: string;
      closed?: boolean;
    };
  };
}

export interface UpdateBranchDto {
  name?: string;
  address?: string;
  phone?: string;
  email?: string;
  managerEmployeeId?: string;
  isActive?: boolean;
  operatingHours?: {
    [day: string]: {
      open: string;
      close: string;
      closed?: boolean;
    };
  };
}

// Backend returns address as an object (or null) and no employeesCount
const normalizeBranch = (branch: Branch): Branch => {
  const address = branch.address as unknown as string | Record<string, unknown> | null;
  return {
    ...branch,
    address: address && typeof address === 'object' ? Object.values(address).join('، ') : address || '',
    employeesCount: branch.employeesCount ?? 0,
  };
};

export const branchesService = {
  /**
   * List branches
   */
  async list(): Promise<Branch[]> {
    try {
      const response = await api.get<ApiResponse<Branch[]>>('/merchant/branches');
      if (response.success && response.data) {
        return response.data.map(normalizeBranch);
      }
    } catch {
      // API not available
    }
    return [];
  },

  /**
   * Get branch by ID
   */
  async getById(id: string): Promise<Branch> {
    const response = await api.get<ApiResponse<Branch>>(`/merchant/branches/${id}`);
    if (response.success && response.data) {
      return normalizeBranch(response.data);
    }
    throw new Error('Failed to get branch');
  },

  /**
   * Create branch
   */
  async create(data: CreateBranchDto): Promise<Branch> {
    // Backend expects address as an object
    const response = await api.post<ApiResponse<Branch>>('/merchant/branches', { ...data, address: data.address ? { street: data.address } : undefined });
    if (response.success && response.data) {
      return normalizeBranch(response.data);
    }
    throw new Error('Failed to create branch');
  },

  /**
   * Update branch
   */
  async update(id: string, data: UpdateBranchDto): Promise<Branch> {
    // Backend stores address as an object: an empty string clears it (null), otherwise street is merged
    // into the current address so other fields (city...) are kept
    let address: Record<string, unknown> | null | undefined;
    if (data.address === '') {
      address = null;
    } else if (data.address) {
      const current = await api.get<ApiResponse<{ address?: Record<string, unknown> | string | null }>>(`/merchant/branches/${id}`);
      const currentAddress = current.data?.address;
      address = currentAddress && typeof currentAddress === 'object'
        ? { ...currentAddress, street: data.address }
        : { street: data.address };
    }
    const response = await api.patch<ApiResponse<Branch>>(`/merchant/branches/${id}`, { ...data, address });
    if (response.success && response.data) {
      return normalizeBranch(response.data);
    }
    throw new Error('Failed to update branch');
  },

  /**
   * Delete branch
   */
  async delete(id: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/merchant/branches/${id}`);
    if (!response.success) {
      throw new Error('Failed to delete branch');
    }
  },

  /**
   * Get branch statistics
   */
  async getStats(id: string): Promise<BranchStats> {
    try {
      const response = await api.get<ApiResponse<BranchStats>>(`/merchant/branches/${id}/stats`);
      if (response.success && response.data) {
        // النواة تُرجع { totalSales (نص، صافي المبيعات المكتملة لكل الفترات), transactionsCount, employeesCount (النشطون) }
        const raw = response.data as unknown as {
          totalSales?: string | number;
          transactionsCount?: number;
          employeesCount?: number;
        };
        return {
          todaySales: 0,
          todayTransactions: 0,
          monthSales: Number(raw.totalSales) || 0,
          monthTransactions: Number(raw.transactionsCount) || 0,
          employeesCount: Number(raw.employeesCount) || 0,
          activeEmployees: Number(raw.employeesCount) || 0,
        };
      }
    } catch {
      // API not available
    }
    return { todaySales: 0, todayTransactions: 0, monthSales: 0, monthTransactions: 0, employeesCount: 0, activeEmployees: 0 };
  },

  /**
   * Toggle branch active status
   */
  async toggleActive(id: string, isActive: boolean): Promise<Branch> {
    return this.update(id, { isActive });
  },
};

export default branchesService;
