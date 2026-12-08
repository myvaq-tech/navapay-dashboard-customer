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
  /** Net sales of completed payments over all time (the backend has no period filter) */
  totalSales: number;
  totalTransactions: number;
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
    const response = await api.get<ApiResponse<Branch[]>>('/merchant/branches');
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to load branches');
    }
    return response.data.map(normalizeBranch);
  },

  /**
   * Get branch by ID
   */
  async getById(id: string): Promise<Branch> {
    const response = await api.get<ApiResponse<Branch>>(`/merchant/branches/${id}`);
    if (response.success && response.data) {
      return normalizeBranch(response.data);
    }
    throw new Error(response.message || 'Failed to get branch');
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
    throw new Error(response.message || 'Failed to create branch');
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
      // Never PATCH with a partial address: a failed pre-fetch must stop the update
      if (!current.success || !current.data) {
        throw new Error(current.message || 'Failed to load branch before update');
      }
      const currentAddress = current.data.address;
      address = currentAddress && typeof currentAddress === 'object'
        ? { ...currentAddress, street: data.address }
        : { street: data.address };
    }
    const response = await api.patch<ApiResponse<Branch>>(`/merchant/branches/${id}`, { ...data, address });
    if (response.success && response.data) {
      return normalizeBranch(response.data);
    }
    throw new Error(response.message || 'Failed to update branch');
  },

  /**
   * Delete branch
   */
  async delete(id: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/merchant/branches/${id}`);
    if (!response.success) {
      throw new Error(response.message || 'Failed to delete branch');
    }
  },

  /**
   * Get branch statistics
   */
  async getStats(id: string): Promise<BranchStats> {
    const response = await api.get<ApiResponse<BranchStats>>(`/merchant/branches/${id}/stats`);
    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to load branch stats');
    }
    // النواة تُرجع { totalSales (نص، صافي المبيعات المكتملة لكل الفترات), transactionsCount, employeesCount (النشطون) }
    const raw = response.data as unknown as {
      totalSales?: string | number;
      transactionsCount?: number;
      employeesCount?: number;
    };
    return {
      totalSales: Number(raw.totalSales) || 0,
      totalTransactions: Number(raw.transactionsCount) || 0,
      employeesCount: Number(raw.employeesCount) || 0,
      activeEmployees: Number(raw.employeesCount) || 0,
    };
  },

  /**
   * Toggle branch active status
   */
  async toggleActive(id: string, isActive: boolean): Promise<Branch> {
    return this.update(id, { isActive });
  },
};

export default branchesService;
