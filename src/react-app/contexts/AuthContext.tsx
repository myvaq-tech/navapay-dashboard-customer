/**
 * Authentication Context
 * NavaPay Merchant Dashboard
 *
 * متوافق مع النواة المالية (fincore) - OTP Flow
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Navigate } from 'react-router';
import { authService, tokenManager, PinLoginRequest, LoginResponse, OtpResponse, OtpVerifyResponse, AuthResponse } from '../services';

interface User {
  id: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
  plan?: 'pos' | 'enterprise';
  merchantName?: string;
}

interface Merchant {
  id: string;
  name: string;
  type: string;
  plan: 'pos' | 'enterprise';
  logo?: string;
  address?: string;
  phone?: string;
  contactEmail?: string;
}

interface AuthContextType {
  user: User | null;
  merchant: Merchant | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  // OTP Flow methods
  requestOtp: (phone: string, purpose?: 'login' | 'register' | 'reset_pin') => Promise<OtpResponse>;
  verifyOtp: (phone: string, code: string, purpose?: 'login' | 'register' | 'reset_pin') => Promise<OtpVerifyResponse>;
  loginWithOtp: (otpToken: string) => Promise<AuthResponse>;
  registerWithOtp: (otpToken: string, fullName?: string, email?: string, password?: string) => Promise<AuthResponse>;
  // Password Login (for merchants)
  loginWithPassword: (email: string, password: string) => Promise<AuthResponse>;
  // PIN Login (for employees)
  loginWithPin: (credentials: PinLoginRequest) => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Parameters<typeof authService.updateProfile>[0]) => Promise<void>;
  updateUserProfile: (data: { fullName?: string; email?: string | null }) => Promise<void>;
  hasPermission: (permission: string) => boolean;
  isEnterprise: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize auth state from storage
  useEffect(() => {
    const initAuth = async () => {
      const storedUser = tokenManager.getUserData();
      const storedMerchant = tokenManager.getMerchantData();

      if (tokenManager.isAuthenticated() && storedUser) {
        setUser(storedUser as User);
        if (storedMerchant) {
          setMerchant(storedMerchant as Merchant);
        }

        try {
          const profile = await authService.getUserProfile();
          setUser(prev => {
            if (!prev) return prev;
            const updated: User = {
              ...prev,
              name: profile.fullName || profile.fullNameAr || prev.name,
              phone: profile.phone,
              email: profile.email || undefined,
            };
            tokenManager.setUserData(updated);
            return updated;
          });
        } catch (error) {
          console.error('User profile fetch failed, using stored data:', error);
        }

        // Try to load merchant profile
        try {
          const profile = await authService.getProfile();
          const merchantData: Merchant = {
            id: profile.id,
            name: profile.businessNameAr || profile.businessName,
            type: profile.businessType,
            plan: profile.planType || 'enterprise', // Plan from the backend (planType)
            logo: profile.logoUrl,
            address: profile.address,
            phone: profile.contactPhone,
            contactEmail: profile.contactEmail,
          };
          setMerchant(merchantData);
          tokenManager.setMerchantData(merchantData);

          // Update user with merchant name and plan
          setUser(prev => prev ? { ...prev, merchantName: merchantData.name, plan: merchantData.plan } : prev);
        } catch (error) {
          console.error('Profile fetch failed, using stored data:', error);
          // Default to enterprise when no merchant profile exists
          if (!storedMerchant) {
            const defaultMerchant: Merchant = { id: '', name: '', type: 'default', plan: 'enterprise' };
            setMerchant(defaultMerchant);
            tokenManager.setMerchantData(defaultMerchant);
          }
          setUser(prev => prev ? { ...prev, plan: 'enterprise' } : prev);
        }
      }
      setIsLoading(false);
    };

    initAuth();
  }, []);

  // OTP Flow Methods
  const requestOtp = useCallback(async (phone: string, purpose: 'login' | 'register' | 'reset_pin' = 'login'): Promise<OtpResponse> => {
    return authService.requestOtp(phone, purpose);
  }, []);

  const verifyOtp = useCallback(async (phone: string, code: string, purpose: 'login' | 'register' | 'reset_pin' = 'login'): Promise<OtpVerifyResponse> => {
    return authService.verifyOtp(phone, code, purpose);
  }, []);

  const loginWithOtp = useCallback(async (otpToken: string): Promise<AuthResponse> => {
    setIsLoading(true);
    try {
      const response = await authService.login(otpToken);

      const userData: User = {
        id: response.user.id,
        name: response.user.fullName || response.user.name || '',
        phone: response.user.phone,
        role: 'owner',
      };

      setUser(userData);
      tokenManager.setUserData(userData);

      // Load merchant profile
      try {
        const profile = await authService.getProfile();
        const merchantData: Merchant = {
          id: profile.id,
          name: profile.businessNameAr || profile.businessName,
          type: profile.businessType,
          plan: profile.planType || 'enterprise',
          logo: profile.logoUrl,
          address: profile.address,
          phone: profile.contactPhone,
          contactEmail: profile.contactEmail,
        };
        setMerchant(merchantData);
        tokenManager.setMerchantData(merchantData);

        // Update user with merchant name and plan
        const updatedUser: User = { ...userData, merchantName: merchantData.name, plan: merchantData.plan };
        setUser(updatedUser);
        tokenManager.setUserData(updatedUser);
      } catch (error) {
        console.error('New user without merchant profile:', error);
        const defaultMerchant: Merchant = { id: '', name: '', type: 'default', plan: 'enterprise' };
        setMerchant(defaultMerchant);
        tokenManager.setMerchantData(defaultMerchant);
        const updatedUser: User = { ...userData, plan: 'enterprise' };
        setUser(updatedUser);
        tokenManager.setUserData(updatedUser);
      }

      return response;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loginWithPassword = useCallback(async (email: string, password: string): Promise<AuthResponse> => {
    setIsLoading(true);
    try {
      const response = await authService.loginWithPassword(email, password);

      const userData: User = {
        id: response.user.id,
        name: response.user.fullName || response.user.name || '',
        phone: response.user.phone,
        email,
        role: 'owner',
      };

      setUser(userData);
      tokenManager.setUserData(userData);

      // Load merchant profile
      try {
        const profile = await authService.getProfile();
        const merchantData: Merchant = {
          id: profile.id,
          name: profile.businessNameAr || profile.businessName,
          type: profile.businessType,
          plan: profile.planType || 'enterprise',
          logo: profile.logoUrl,
          address: profile.address,
          phone: profile.contactPhone,
          contactEmail: profile.contactEmail,
        };
        setMerchant(merchantData);
        tokenManager.setMerchantData(merchantData);

        const updatedUser: User = { ...userData, merchantName: merchantData.name, plan: merchantData.plan };
        setUser(updatedUser);
        tokenManager.setUserData(updatedUser);
      } catch (error) {
        console.error('New user without merchant profile:', error);
        const defaultMerchant: Merchant = { id: '', name: '', type: 'default', plan: 'enterprise' };
        setMerchant(defaultMerchant);
        tokenManager.setMerchantData(defaultMerchant);
        const updatedUser: User = { ...userData, plan: 'enterprise' };
        setUser(updatedUser);
        tokenManager.setUserData(updatedUser);
      }

      return response;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const registerWithOtp = useCallback(async (otpToken: string, fullName?: string, email?: string, password?: string): Promise<AuthResponse> => {
    setIsLoading(true);
    try {
      const response = await authService.register(otpToken, fullName, email, password);

      const userData: User = {
        id: response.user.id,
        name: response.user.fullName || response.user.name || fullName || '',
        phone: response.user.phone,
        email,
        role: 'owner',
      };

      setUser(userData);
      tokenManager.setUserData(userData);

      return response;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loginWithPin = useCallback(async (credentials: PinLoginRequest) => {
    setIsLoading(true);
    try {
      const response: LoginResponse = await authService.loginWithPin(credentials);
      setUser(response.user as User);
      setMerchant(response.merchant as Merchant);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    setIsLoading(true);
    try {
      await authService.logout();
    } finally {
      setUser(null);
      setMerchant(null);
      setIsLoading(false);
    }
  }, []);

  const updateProfile = useCallback(async (data: Parameters<typeof authService.updateProfile>[0]) => {
    await authService.updateProfile(data);
    // Reload profile
    try {
      const profile = await authService.getProfile();
      setMerchant((prev) => {
        if (!prev) return null;
        const updated: Merchant = {
          ...prev,
          name: profile.businessNameAr || profile.businessName || prev.name,
          type: profile.businessType,
          plan: profile.planType || prev.plan,
          logo: profile.logoUrl,
          address: profile.address,
          phone: profile.contactPhone,
          contactEmail: profile.contactEmail,
        };
        tokenManager.setMerchantData(updated);
        return updated;
      });
      // Sidebar and header read the store name from user.merchantName: update it immediately
      setUser((prev) => {
        if (!prev) return null;
        const updated: User = { ...prev, merchantName: profile.businessNameAr || profile.businessName || prev.merchantName };
        tokenManager.setUserData(updated);
        return updated;
      });
    } catch (error) {
      console.error('Profile reload after update failed:', error);
    }
  }, []);

  const updateUserProfile = useCallback(async (data: { fullName?: string; email?: string | null }) => {
    await authService.updateUserProfile(data);
    const profile = await authService.getUserProfile();
    setUser((prev) => {
      if (!prev) return null;
      const updated: User = {
        ...prev,
        name: profile.fullName || profile.fullNameAr || prev.name,
        phone: profile.phone,
        email: profile.email || undefined,
      };
      tokenManager.setUserData(updated);
      return updated;
    });
  }, []);

  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user) return false;
      if (user.role === 'owner' || user.role === 'admin') return true;
      // Check employee permissions from user object
      const permissions = (user as any).permissions || [];
      return permissions.includes(permission);
    },
    [user],
  );

  const value: AuthContextType = {
    user,
    merchant,
    isAuthenticated: !!user && tokenManager.isAuthenticated(),
    isLoading,
    requestOtp,
    verifyOtp,
    loginWithOtp,
    registerWithOtp,
    loginWithPassword,
    loginWithPin,
    logout,
    updateProfile,
    updateUserProfile,
    hasPermission,
    // TEST MODE: All features unlocked. In production, gate by: merchant?.plan === 'enterprise' || user?.plan === 'enterprise'
    isEnterprise: true,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// Protected Route Component
interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredPermission?: string;
  requireEnterprise?: boolean;
}

export function ProtectedRoute({
  children,
  requiredPermission,
  requireEnterprise,
}: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, hasPermission, isEnterprise } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-outline-variant border-t-on-surface" role="status"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    // Redirect to login via the router (basename /merchant is added automatically; no full page reload)
    return <Navigate to="/login" replace />;
  }

  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="type-headline-medium text-on-surface mb-2">غير مصرح</h1>
          <p className="type-body-large text-on-surface-variant">ليس لديك صلاحية للوصول إلى هذه الصفحة</p>
        </div>
      </div>
    );
  }

  if (requireEnterprise && !isEnterprise) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <h1 className="type-headline-medium text-on-surface mb-2">الترقية مطلوبة</h1>
          <p className="type-body-large text-on-surface-variant">هذه الميزة متاحة فقط لخطة Enterprise</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export default AuthContext;
