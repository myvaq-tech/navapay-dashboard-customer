/**
 * Authentication Service
 * NavaPay Merchant Dashboard
 *
 * متوافق مع النواة المالية (fincore)
 * النواة تستخدم نظام OTP للمصادقة
 */

import { api, tokenManager, ApiResponse } from './api';

// ============================================
// Security tab types (GET /users/me/sessions, GET /users/me/devices, GET /auth/session)
// ============================================

export interface UserSession {
  sessionId: string;
  deviceId: string;
  deviceType: string;
  deviceName: string;
  ipAddress: string;
  createdAt: string;
  lastActiveAt: string;
  isActive: boolean;
}

export interface UserDevice {
  /** Row id (not accepted by DELETE /users/me/devices/:id) */
  id: string;
  /** The device id string (e.g. web_<uuid>): the value DELETE /users/me/devices/:id expects */
  deviceId: string;
  deviceName: string;
  osVersion: string;
  appVersion: string;
  isTrusted: boolean;
  isPrimary: boolean;
  status: string;
  lastUsedAt: string;
  createdAt: string;
}

/** The session behind the current access token (GET /auth/session) */
export interface CurrentSessionInfo {
  sessionId: string;
  deviceId: string;
}

// ============================================
// Types - متوافقة مع النواة
// ============================================

export interface RequestOtpDto {
  phone: string;
  purpose: 'login' | 'register' | 'reset_pin';
}

export interface VerifyOtpDto {
  phone: string;
  code: string;
  purpose: 'login' | 'register' | 'reset_pin';
}

export interface RegisterDto {
  otpToken: string;
  fullName?: string;
  email?: string;
  password?: string;
}

export interface LoginDto {
  otpToken: string;
}

export interface PasswordLoginDto {
  email: string;
  password: string;
}

export interface PinLoginRequest {
  phone: string;
  pin: string;
}

// Response من النواة
export interface OtpResponse {
  expiresIn: number;
  attemptsRemaining?: number;
}

export interface OtpVerifyResponse {
  verified: boolean;
  otpToken?: string;
  attemptsRemaining?: number;
}

export interface AuthResponse {
  user: {
    id: string;
    phone: string;
    fullName?: string;
    name?: string;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
  };
  requiresPinSetup?: boolean;
  device?: {
    isTrusted: boolean;
    requiresVerification: boolean;
  };
}

// GET /users/me
export interface UserProfile {
  id: string;
  phone: string;
  phoneVerified: boolean;
  email: string | null;
  emailVerified: boolean;
  fullName: string | null;
  fullNameAr: string | null;
  status: string;
  language: string;
  timezone: string;
  createdAt: string;
}

export interface MerchantProfile {
  id: string;
  merchantCode: string;
  businessName: string;
  businessNameAr?: string;
  businessType: string;
  status: string;
  feeRate?: string;
  settlementCycle?: string;
  address?: string;
  contactEmail?: string;
  contactPhone?: string;
  logoUrl?: string;
  planType?: 'pos' | 'enterprise';
  createdAt: string;
}

export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    name: string;
    phone: string;
    email?: string;
    role: string;
  };
  merchant: {
    id: string;
    name: string;
    type: string;
    plan: 'pos' | 'enterprise';
    logo?: string;
  };
}

/**
 * Convert the backend address (jsonb object such as { street } or { city, street }) to a string
 */
const toAddressString = (address: Record<string, unknown> | string | null | undefined): string | undefined => {
  if (!address) return undefined;
  if (typeof address === 'string') return address;
  if (typeof address.street === 'string' && address.street) return address.street;
  const parts = Object.values(address).filter((v): v is string => typeof v === 'string' && v !== '');
  return parts.length ? parts.join('، ') : undefined;
};

// ============================================
// Auth Service - متوافق مع النواة
// ============================================

export const authService = {
  // ==========================================
  // OTP Flow (النظام الأساسي بالنواة)
  // ==========================================

  /**
   * طلب OTP
   * POST /api/v1/auth/otp/request
   */
  async requestOtp(phone: string, purpose: 'login' | 'register' | 'reset_pin' = 'login'): Promise<OtpResponse> {
    const response = await api.post<ApiResponse<OtpResponse>>('/auth/otp/request', {
      phone,
      purpose,
    });

    if (response.success && response.data) {
      return response.data;
    }

    throw new Error(response.message || 'فشل في إرسال رمز التحقق');
  },

  /**
   * التحقق من OTP
   * POST /api/v1/auth/otp/verify
   */
  async verifyOtp(phone: string, code: string, purpose: 'login' | 'register' | 'reset_pin' = 'login'): Promise<OtpVerifyResponse> {
    const response = await api.post<ApiResponse<OtpVerifyResponse>>('/auth/otp/verify', {
      phone,
      code,
      purpose,
    });

    if (response.success && response.data) {
      return response.data;
    }

    throw new Error(response.message || 'رمز التحقق غير صحيح');
  },

  /**
   * تسجيل مستخدم جديد (بعد التحقق من OTP)
   * POST /api/v1/auth/register
   */
  async register(otpToken: string, fullName?: string, email?: string, password?: string): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/auth/register', {
      otpToken,
      fullName,
      email,
      password,
    });

    if (response.success && response.data) {
      const { tokens, user } = response.data;
      tokenManager.setTokens(tokens.accessToken, tokens.refreshToken);
      tokenManager.setUserData(user);
      return response.data;
    }

    throw new Error(response.message || 'فشل في التسجيل');
  },

  /**
   * تسجيل الدخول (بعد التحقق من OTP)
   * POST /api/v1/auth/login
   */
  async login(otpToken: string): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/auth/login', {
      otpToken,
    });

    if (response.success && response.data) {
      const { tokens, user } = response.data;
      tokenManager.setTokens(tokens.accessToken, tokens.refreshToken);
      tokenManager.setUserData(user);
      return response.data;
    }

    throw new Error(response.message || 'فشل في تسجيل الدخول');
  },

  /**
   * تسجيل الدخول بالبريد وكلمة المرور (للوحة التاجر)
   * POST /api/v1/auth/login/password
   */
  async loginWithPassword(email: string, password: string): Promise<AuthResponse> {
    const response = await api.post<ApiResponse<AuthResponse>>('/auth/login/password', {
      email,
      password,
    });

    if (response.success && response.data) {
      const { tokens, user } = response.data;
      tokenManager.setTokens(tokens.accessToken, tokens.refreshToken);
      tokenManager.setUserData(user);
      return response.data;
    }

    throw new Error(response.message || 'فشل في تسجيل الدخول');
  },

  /**
   * تسجيل دخول الموظف بـ PIN
   * POST /api/v1/merchant/pos/login
   */
  async loginWithPin(credentials: PinLoginRequest): Promise<LoginResponse> {
    const response = await api.post<ApiResponse<{ employee: any; permissions: string[] }>>(
      '/merchant/pos/login',
      // Backend PosLoginDto expects pinCode (unknown `pin` field is rejected)
      { phone: credentials.phone, pinCode: credentials.pin },
    );

    if (response.success && response.data) {
      const { employee, permissions: _permissions } = response.data;

      // تحويل Response للشكل المتوقع
      const loginResponse: LoginResponse = {
        accessToken: '', // POS login قد لا يعطي tokens
        refreshToken: '',
        user: {
          id: employee.id,
          name: employee.name,
          phone: employee.phone,
          role: employee.role,
        },
        merchant: {
          id: '',
          name: '',
          type: 'pos',
          plan: 'pos',
        },
      };

      tokenManager.setUserData(loginResponse.user);
      return loginResponse;
    }

    throw new Error(response.message || 'فشل في تسجيل الدخول');
  },

  /**
   * تسجيل الخروج
   * POST /api/v1/auth/logout
   */
  async logout(): Promise<void> {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore errors on logout
    } finally {
      tokenManager.clearTokens();
    }
  },

  /**
   * تسجيل الخروج من جميع الأجهزة
   * POST /api/v1/auth/logout-all
   */
  async logoutAll(): Promise<{ terminatedSessions: number }> {
    const response = await api.post<ApiResponse<{ terminatedSessions: number }>>('/auth/logout-all');

    // HTTP 200 { success: false } is a failure: the tokens stay (the sessions were not terminated)
    if (!response.success) {
      throw new Error(response.message || 'فشل في إنهاء الجلسات');
    }

    // The current session is terminated too: clear the tokens only after the backend confirmed it
    tokenManager.clearTokens();
    return { terminatedSessions: Number(response.data?.terminatedSessions) || 0 };
  },

  // ==========================================
  // Sessions & devices (Settings → Security)
  // ==========================================

  /**
   * الجلسة الحالية
   * GET /api/v1/auth/session
   */
  async getCurrentSession(): Promise<CurrentSessionInfo> {
    const response = await api.get<ApiResponse<{ sessionId: string; deviceId: string } | null>>('/auth/session');
    if (response.success && response.data) {
      return { sessionId: response.data.sessionId, deviceId: response.data.deviceId };
    }
    throw new Error(response.message || 'تعذّر تحديد الجلسة الحالية');
  },

  /**
   * الجلسات النشطة
   * GET /api/v1/users/me/sessions
   */
  async getSessions(): Promise<UserSession[]> {
    const response = await api.get<ApiResponse<Array<{
      sessionId: string;
      deviceId: string;
      deviceInfo?: { deviceType?: string; deviceName?: string };
      ipAddress?: string;
      createdAt: string;
      lastActiveAt: string;
      isActive: boolean;
    }>>>('/users/me/sessions');
    if (!response.success || !response.data) {
      throw new Error(response.message || 'تعذّر تحميل الجلسات');
    }
    return response.data.map((s) => ({
      sessionId: s.sessionId,
      deviceId: s.deviceId,
      deviceType: s.deviceInfo?.deviceType || '',
      deviceName: s.deviceInfo?.deviceName || '',
      ipAddress: s.ipAddress || '',
      createdAt: s.createdAt,
      lastActiveAt: s.lastActiveAt,
      isActive: s.isActive,
    }));
  },

  /**
   * إنهاء جلسة
   * DELETE /api/v1/users/me/sessions/:id
   * HTTP 200 { success: false } for the current session ("Cannot revoke current session") or an unknown one
   */
  async revokeSession(sessionId: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/users/me/sessions/${encodeURIComponent(sessionId)}`);
    if (!response.success) {
      throw new Error(response.message || 'فشل في إنهاء الجلسة');
    }
  },

  /**
   * الأجهزة المرتبطة
   * GET /api/v1/users/me/devices
   */
  async getDevices(): Promise<UserDevice[]> {
    const response = await api.get<ApiResponse<UserDevice[]>>('/users/me/devices');
    if (!response.success || !response.data) {
      throw new Error(response.message || 'تعذّر تحميل الأجهزة');
    }
    return response.data;
  },

  /**
   * إزالة جهاز (وإنهاء جلسته)
   * DELETE /api/v1/users/me/devices/:deviceId — the path value is the device id string, not the row id
   */
  async removeDevice(deviceId: string): Promise<void> {
    const response = await api.delete<ApiResponse>(`/users/me/devices/${encodeURIComponent(deviceId)}`);
    if (!response.success) {
      throw new Error(response.message || 'فشل في إزالة الجهاز');
    }
  },

  // ==========================================
  // PIN Management
  // ==========================================

  /**
   * تعيين PIN
   * POST /api/v1/auth/pin/set
   */
  async setPin(pin: string, confirmPin: string): Promise<void> {
    const response = await api.post<ApiResponse>('/auth/pin/set', {
      pin,
      confirmPin,
    });

    if (!response.success) {
      throw new Error(response.message || 'فشل في تعيين PIN');
    }
  },

  /**
   * طلب OTP لتغيير PIN
   * POST /api/v1/auth/pin/change/request
   */
  async requestPinChangeOtp(): Promise<{ expiresIn: number }> {
    const response = await api.post<ApiResponse<{ expiresIn: number }>>('/auth/pin/change/request');

    if (response.success && response.data) {
      return response.data;
    }

    throw new Error(response.message || 'فشل في إرسال رمز التحقق');
  },

  /**
   * تغيير PIN مع OTP
   * POST /api/v1/auth/pin/change/confirm
   */
  async changePinWithOtp(otp: string, currentPin: string, newPin: string, confirmNewPin: string): Promise<void> {
    const response = await api.post<ApiResponse>('/auth/pin/change/confirm', {
      otp,
      currentPin,
      newPin,
      confirmNewPin,
    });

    if (!response.success) {
      throw new Error(response.message || 'فشل في تغيير PIN');
    }
  },

  /**
   * تغيير PIN (بدون OTP - deprecated)
   * POST /api/v1/auth/pin/change
   */
  async changePin(currentPin: string, newPin: string, confirmNewPin: string): Promise<void> {
    const response = await api.post<ApiResponse>('/auth/pin/change', {
      currentPin,
      newPin,
      confirmNewPin,
    });

    if (!response.success) {
      throw new Error(response.message || 'فشل في تغيير PIN');
    }
  },

  /**
   * التحقق من PIN
   * POST /api/v1/auth/pin/verify
   */
  async verifyPin(pin: string, action?: string, amount?: number): Promise<{ pinToken: string; expiresIn: number }> {
    const response = await api.post<ApiResponse<{ pinToken: string; expiresIn: number }>>('/auth/pin/verify', {
      pin,
      action,
      amount,
    });

    if (response.success && response.data) {
      return response.data;
    }

    throw new Error(response.message || 'PIN غير صحيح');
  },

  /**
   * طلب إعادة تعيين PIN
   * POST /api/v1/auth/pin/reset/request
   */
  async requestPinReset(phone: string): Promise<{ expiresIn: number }> {
    const response = await api.post<ApiResponse<{ expiresIn: number }>>('/auth/pin/reset/request', {
      phone,
      purpose: 'reset_pin',
    });

    if (response.success && response.data) {
      return response.data;
    }

    throw new Error(response.message || 'فشل في إرسال رمز التحقق');
  },

  /**
   * تأكيد إعادة تعيين PIN
   * POST /api/v1/auth/pin/reset/confirm
   */
  async confirmPinReset(otpToken: string, newPin: string, confirmNewPin: string): Promise<void> {
    const response = await api.post<ApiResponse>('/auth/pin/reset/confirm', {
      otpToken,
      newPin,
      confirmNewPin,
    });

    if (!response.success) {
      throw new Error(response.message || 'فشل في إعادة تعيين PIN');
    }
  },

  // ==========================================
  // User Profile
  // ==========================================

  /**
   * Get the current user's profile
   * GET /api/v1/users/me
   */
  async getUserProfile(): Promise<UserProfile> {
    const response = await api.get<ApiResponse<UserProfile>>('/users/me');
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('فشل في الحصول على الملف الشخصي');
  },

  /**
   * Update the current user's profile (name and email only; the phone is the login identity and is not editable here)
   * PATCH /api/v1/users/me
   */
  async updateUserProfile(data: { fullName?: string; email?: string | null }): Promise<void> {
    const response = await api.patch<ApiResponse>('/users/me', data);
    if (!response.success) {
      // Backend returns { success: false, message: 'Email already in use' } for a duplicate email
      throw new Error(response.message === 'Email already in use' ? 'البريد الإلكتروني مستخدم مسبقاً' : response.message || 'فشل في تحديث الملف الشخصي');
    }
  },

  // ==========================================
  // Merchant Profile
  // ==========================================

  /**
   * الحصول على ملف التاجر
   * GET /api/v1/merchant/profile
   */
  async getProfile(): Promise<MerchantProfile> {
    const response = await api.get<ApiResponse<MerchantProfile>>('/merchant/profile');
    if (response.success && response.data) {
      // Backend returns address as a jsonb object: convert it to a string for the settings form
      const raw = response.data as unknown as Omit<MerchantProfile, 'address'> & {
        address?: Record<string, unknown> | string | null;
      };
      return { ...raw, address: toAddressString(raw.address) };
    }
    throw new Error('فشل في الحصول على الملف الشخصي');
  },

  /**
   * تحديث ملف التاجر
   * PATCH /api/v1/merchant/profile
   */
  async updateProfile(data: Partial<{
    businessNameAr: string;
    address: string;
    contactEmail: string | null;
    contactPhone: string;
    logo: string;
  }>): Promise<void> {
    // Backend expects address as an object: merge street into the current address so other fields (city...) are kept
    let address: Record<string, unknown> | undefined;
    if (data.address) {
      const current = await api.get<ApiResponse<{ address?: Record<string, unknown> | string | null }>>('/merchant/profile');
      const currentAddress = current.data?.address;
      address = currentAddress && typeof currentAddress === 'object'
        ? { ...currentAddress, street: data.address }
        : { street: data.address };
    }
    const response = await api.patch<ApiResponse>('/merchant/profile', { ...data, address });
    if (!response.success) {
      throw new Error(response.message || 'فشل في تحديث الملف الشخصي');
    }
  },

  /**
   * تسجيل كتاجر
   * POST /api/v1/merchant/register
   */
  async registerMerchant(data: {
    businessName: string;
    businessNameAr?: string;
    businessType: string;
    categoryCode?: string;
    registrationNumber?: string;
    taxId?: string;
    address?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Promise<{ merchantId: string; merchantCode: string; status: string }> {
    const response = await api.post<ApiResponse<{ merchantId: string; merchantCode: string; status: string }>>(
      '/merchant/register',
      data,
    );

    if (response.success && response.data) {
      return response.data;
    }

    throw new Error(response.message || 'فشل في تسجيل التاجر');
  },

  // ==========================================
  // Session & Utility
  // ==========================================

  /**
   * الحصول على معلومات الجلسة
   * GET /api/v1/auth/session
   */
  async getSession(): Promise<any> {
    const response = await api.get<ApiResponse>('/auth/session');
    if (response.success && response.data) {
      return response.data;
    }
    throw new Error('فشل في الحصول على معلومات الجلسة');
  },

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return tokenManager.isAuthenticated();
  },

  /**
   * Get stored user data
   */
  getUser() {
    return tokenManager.getUserData();
  },

  /**
   * Get stored merchant data
   */
  getMerchant() {
    return tokenManager.getMerchantData();
  },
};

export default authService;
