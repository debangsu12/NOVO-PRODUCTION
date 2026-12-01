import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  adminApi,
  AdminApiError,
  getAdminToken,
  isAuthInvalidationError,
  resetAdminApiCircuit,
  setAdminToken,
  type AdminEmployeeProfile,
  type AdminLoginResponse,
} from '../lib/adminApi';

export type AdminBootStatus = 'verifying' | 'authenticated' | 'unauthenticated' | 'error';

export interface AdminAuthErrorInfo {
  message: string;
  diagnosticRef?: string;
  status?: number;
}

interface AdminAuthContextValue {
  employee: AdminEmployeeProfile | null;
  bootStatus: AdminBootStatus;
  authError: AdminAuthErrorInfo | null;
  attendance: any;
  clockOffsetMs: number;
  recentActivity: any[];
  recentLogins: any[];
  completeLogin: (res: AdminLoginResponse) => void;
  retryVerification: () => Promise<void>;
  refreshProfile: (lite?: boolean) => Promise<void>;
  syncWorkspaceAttendance: (todayAttendance?: any, serverTime?: string) => void;
  updateMfaLocal: (enabled: boolean) => void;
  clearSessionToLogin: () => void;
  logout: () => Promise<void>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | null>(null);

// Module-level single-flight promise deduplicates React StrictMode double-mounts cleanly.
let inflightVerifyPromise: Promise<{
  employee: AdminEmployeeProfile;
  todayAttendance: any;
  serverTime: string;
  recentActivity?: any[];
  recentLogins?: any[];
}> | null = null;

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [employee, setEmployee] = useState<AdminEmployeeProfile | null>(null);
  const [bootStatus, setBootStatus] = useState<AdminBootStatus>(() =>
    getAdminToken() ? 'verifying' : 'unauthenticated'
  );
  const [authError, setAuthError] = useState<AdminAuthErrorInfo | null>(null);
  const [attendance, setAttendance] = useState<any>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [recentLogins, setRecentLogins] = useState<any[]>([]);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const syncWorkspaceAttendance = useCallback((todayAttendance?: any, serverTime?: string) => {
    if (todayAttendance !== undefined) {
      setAttendance(todayAttendance);
    }
    if (serverTime) {
      const srvMs = Date.parse(serverTime);
      if (Number.isFinite(srvMs)) {
        setClockOffsetMs(srvMs - Date.now());
      }
    }
  }, []);

  const applyMePayload = useCallback(
    (res: {
      employee: AdminEmployeeProfile;
      todayAttendance: any;
      serverTime: string;
      recentActivity?: any[];
      recentLogins?: any[];
    }) => {
      setEmployee(res.employee);
      syncWorkspaceAttendance(res.todayAttendance, res.serverTime);
      if (Array.isArray(res.recentActivity)) {
        setRecentActivity(res.recentActivity);
      }
      if (Array.isArray(res.recentLogins)) {
        setRecentLogins(res.recentLogins);
      }
      setAuthError(null);
      setBootStatus('authenticated');
    },
    [syncWorkspaceAttendance]
  );

  const runSingleFlightVerify = useCallback(
    async (lite = false, isBoot = false) => {
      const token = getAdminToken();
      if (!token) {
        if (mountedRef.current) {
          setEmployee(null);
          setAttendance(null);
          setBootStatus('unauthenticated');
        }
        return;
      }

      if (isBoot && mountedRef.current) {
        setBootStatus('verifying');
        setAuthError(null);
      }

      try {
        if (!inflightVerifyPromise) {
          inflightVerifyPromise = adminApi.me(lite, isBoot).finally(() => {
            inflightVerifyPromise = null;
          });
        }
        const res = await inflightVerifyPromise;
        if (!mountedRef.current) return;
        applyMePayload(res);
      } catch (err) {
        if (!mountedRef.current) return;
        if (isAuthInvalidationError(err)) {
          // Only destroy local session when backend explicitly rejects (401 / 403)
          setAdminToken(null);
          setEmployee(null);
          setAttendance(null);
          setRecentActivity([]);
          setRecentLogins([]);
          setAuthError(null);
          setBootStatus('unauthenticated');
          return;
        }
        // Preserve token on transient timeout / network / 5xx so user can retry without losing session
        const apiErr = err instanceof AdminApiError ? err : null;
        if (isBoot || !employee) {
          setBootStatus('error');
          setAuthError({
            message: apiErr?.message || 'Unable to verify administrative session.',
            diagnosticRef: apiErr?.diagnosticRef,
            status: apiErr?.status,
          });
        }
      }
    },
    [applyMePayload, employee]
  );

  useEffect(() => {
    if (!getAdminToken()) {
      setBootStatus('unauthenticated');
      return;
    }
    void runSingleFlightVerify(false, true);
    // Run verification once on mount; explicit logins and retries use dedicated handlers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const completeLogin = useCallback(
    (res: AdminLoginResponse) => {
      resetAdminApiCircuit();
      if (res.token) {
        setAdminToken(res.token);
      }
      if (res.employee) {
        setEmployee(res.employee);
        syncWorkspaceAttendance(res.todayAttendance, res.serverTime);
        if (Array.isArray(res.recentActivity)) setRecentActivity(res.recentActivity);
        if (Array.isArray(res.recentLogins)) setRecentLogins(res.recentLogins);
        setAuthError(null);
        setBootStatus('authenticated');
      }
    },
    [syncWorkspaceAttendance]
  );

  const retryVerification = useCallback(async () => {
    resetAdminApiCircuit();
    await runSingleFlightVerify(false, true);
  }, [runSingleFlightVerify]);

  const refreshProfile = useCallback(
    async (lite = true) => {
      await runSingleFlightVerify(lite, false);
    },
    [runSingleFlightVerify]
  );

  const updateMfaLocal = useCallback((enabled: boolean) => {
    setEmployee((prev) => (prev ? { ...prev, mfaEnabled: enabled } : prev));
  }, []);

  const clearSessionToLogin = useCallback(() => {
    setAdminToken(null);
    setEmployee(null);
    setAttendance(null);
    setClockOffsetMs(0);
    setRecentActivity([]);
    setRecentLogins([]);
    setAuthError(null);
    setBootStatus('unauthenticated');
  }, []);

  const logout = useCallback(async () => {
    try {
      await adminApi.logout();
    } catch {
      // Clear local session state even if server is temporarily unreachable
    }
    clearSessionToLogin();
  }, [clearSessionToLogin]);

  return (
    <AdminAuthContext.Provider
      value={{
        employee,
        bootStatus,
        authError,
        attendance,
        clockOffsetMs,
        recentActivity,
        recentLogins,
        completeLogin,
        retryVerification,
        refreshProfile,
        syncWorkspaceAttendance,
        updateMfaLocal,
        clearSessionToLogin,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
}

export function useAdminAuth(): AdminAuthContextValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  }
  return ctx;
}
