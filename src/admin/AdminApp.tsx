import React, { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  UserCheck,
  Package,
  FolderTree,
  Boxes,
  ShoppingCart,
  Users,
  LifeBuoy,
  UserCog,
  ShieldCheck,
  Megaphone,
  CreditCard,
  Truck,
  Settings,
  FileSearch,
  LogOut,
  Menu,
  X,
  Sun,
  Moon,
  Store,
  ChevronRight,
  Clock,
  Timer,
  BellRing,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Receipt,
  Repeat,
} from 'lucide-react';
import { adminApi } from '../lib/adminApi';
import { syncAttendanceToFirestore } from '../lib/firestoreWorkspace';
import { AdminAuthProvider, useAdminAuth } from './AdminAuthContext';
import { AdminLogin } from './AdminLogin';

const WorkspaceProfileModule = lazy(() =>
  import('./modules/WorkspaceProfileModule').then((m) => ({ default: m.WorkspaceProfileModule }))
);
const DashboardModule = lazy(() =>
  import('./modules/DashboardModule').then((m) => ({ default: m.DashboardModule }))
);
const ProductsModule = lazy(() =>
  import('./modules/ProductsModule').then((m) => ({ default: m.ProductsModule }))
);
const CategoriesModule = lazy(() =>
  import('./modules/CategoriesModule').then((m) => ({ default: m.CategoriesModule }))
);
const InventoryModule = lazy(() =>
  import('./modules/InventoryModule').then((m) => ({ default: m.InventoryModule }))
);
const OrdersModule = lazy(() =>
  import('./modules/OrdersModule').then((m) => ({ default: m.OrdersModule }))
);
const SubscriptionsModule = lazy(() =>
  import('./modules/SubscriptionsModule').then((m) => ({ default: m.SubscriptionsModule }))
);
const CustomersModule = lazy(() =>
  import('./modules/CustomersModule').then((m) => ({ default: m.CustomersModule }))
);
const SupportTicketsModule = lazy(() =>
  import('./modules/SupportTicketsModule').then((m) => ({ default: m.SupportTicketsModule }))
);
const EmployeesModule = lazy(() =>
  import('./modules/EmployeesModule').then((m) => ({ default: m.EmployeesModule }))
);
const RolesModule = lazy(() =>
  import('./modules/RolesModule').then((m) => ({ default: m.RolesModule }))
);
const MarketingModule = lazy(() =>
  import('./modules/MarketingModule').then((m) => ({ default: m.MarketingModule }))
);
const PaymentsModule = lazy(() =>
  import('./modules/PaymentsModule').then((m) => ({ default: m.PaymentsModule }))
);
const InvoiceStudioModule = lazy(() =>
  import('./modules/InvoiceStudioModule').then((m) => ({ default: m.InvoiceStudioModule }))
);
const ShippingModule = lazy(() =>
  import('./modules/ShippingModule').then((m) => ({ default: m.ShippingModule }))
);
const SettingsModule = lazy(() =>
  import('./modules/SettingsAuditModule').then((m) => ({ default: m.SettingsModule }))
);
const AuditLogsModule = lazy(() =>
  import('./modules/SettingsAuditModule').then((m) => ({ default: m.AuditLogsModule }))
);

interface AdminAppProps {
  onExitToStore: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AdminErrorBoundary extends React.Component<
  { children: React.ReactNode; onExitToStore: () => void },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode; onExitToStore: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected administrative workspace error.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0D1117] text-slate-100 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#0F172A] border border-red-500/40 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/40 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-red-400" />
              </div>
              <div>
                <h2 className="text-base font-bold text-white">Administrative Module Recovery</h2>
                <p className="text-xs text-slate-400">An unexpected rendering exception was isolated cleanly.</p>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-black/40 border border-slate-800 text-xs font-mono text-red-300 break-words">
              {this.state.message}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="flex-1 py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reload Module
              </button>
              <button
                type="button"
                onClick={this.props.onExitToStore}
                className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                Storefront
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const SIX_HOURS_SECONDS = 6 * 3600;

function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

const ADMIN_MODULE_SECTION_MAP: Record<string, string> = {
  workspace: 'Workspace',
  dashboard: 'Overview',
  orders: 'Commerce',
  subscriptions: 'Commerce',
  products: 'Commerce',
  categories: 'Commerce',
  inventory: 'Commerce',
  customers: 'CRM & Growth',
  tickets: 'CRM & Growth',
  marketing: 'CRM & Growth',
  payments: 'Finance & Billing',
  'invoice-studio': 'Finance & Billing',
  shipping: 'Logistics',
  employees: 'Administration',
  roles: 'Administration',
  settings: 'Administration',
  audit: 'Administration',
};

const ADMIN_NAV_HISTORY_STORAGE_KEY = 'novo_admin_nav_history_v1';

function extractAdminModuleFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const path = window.location.pathname.replace(/\/+$/, '');
  if (path.startsWith('/admin/')) {
    const slug = path.slice('/admin/'.length).split('/')[0].trim().toLowerCase();
    if (slug && Object.prototype.hasOwnProperty.call(ADMIN_MODULE_SECTION_MAP, slug)) {
      return slug;
    }
  }
  const params = new URLSearchParams(window.location.search);
  const queryTab = (params.get('module') || params.get('tab') || '').trim().toLowerCase();
  if (queryTab && Object.prototype.hasOwnProperty.call(ADMIN_MODULE_SECTION_MAP, queryTab)) {
    return queryTab;
  }
  return null;
}

function readStoredNavHistory(activeModule: string): string[] {
  let list: string[] = [];
  try {
    const raw = window.sessionStorage.getItem(ADMIN_NAV_HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        list = parsed.filter(
          (id): id is string =>
            typeof id === 'string' && Object.prototype.hasOwnProperty.call(ADMIN_MODULE_SECTION_MAP, id)
        );
      }
    }
  } catch {
    // ignore storage errors
  }
  if (list.length === 0) {
    return [activeModule];
  }
  if (list[list.length - 1] !== activeModule) {
    return [...list, activeModule].slice(-12);
  }
  return list.slice(-12);
}

function persistNavHistory(history: string[]): void {
  try {
    window.sessionStorage.setItem(ADMIN_NAV_HISTORY_STORAGE_KEY, JSON.stringify(history.slice(-12)));
  } catch {
    // ignore storage errors
  }
}

function clearStoredNavHistory(): void {
  try {
    window.sessionStorage.removeItem(ADMIN_NAV_HISTORY_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function AdminAppShell({ onExitToStore }: AdminAppProps) {
  const {
    employee,
    bootStatus,
    authError,
    attendance,
    clockOffsetMs,
    completeLogin,
    retryVerification,
    refreshProfile,
    syncWorkspaceAttendance,
    clearSessionToLogin,
    logout,
  } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<string>(() => extractAdminModuleFromLocation() || 'workspace');
  const [navHistory, setNavHistory] = useState<string[]>(() => {
    const initial = extractAdminModuleFromLocation() || 'workspace';
    const loaded = readStoredNavHistory(initial);
    persistNavHistory(loaded);
    return loaded;
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => document.documentElement.classList.contains('dark'));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [attendanceBusy, setAttendanceBusy] = useState(false);
  const [attendanceError, setAttendanceError] = useState('');
  const [simulatedExtraSeconds, setSimulatedExtraSeconds] = useState(0);
  const [forceSixHourPreview, setForceSixHourPreview] = useState(false);
  const [shiftNotes, setShiftNotes] = useState('');
  const [sixHourSnoozeUntil, setSixHourSnoozeUntil] = useState<number>(0);
  const [alertCountdown, setAlertCountdown] = useState<number>(60);

  const hasPerm = (code?: string) => {
    if (!employee) return false;
    if (!code) return true;
    return employee.isSuperAdmin || employee.permissions.includes(code);
  };

  const syncedNowMs = nowMs + clockOffsetMs;
  const isCheckedIn = Boolean(attendance?.check_in_at || attendance?.check_in);
  const isActiveShift = Boolean(isCheckedIn && !attendance?.check_out_at && !attendance?.check_out);

  // Live 1-second shift timer tick while shift is active
  useEffect(() => {
    if (!employee || !isActiveShift) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [employee, isActiveShift]);

  let realElapsedSeconds = Number(attendance?.accumulated_seconds || 0);
  if (isActiveShift && attendance?.check_in_at) {
    const startMs = Date.parse(String(attendance.check_in_at));
    if (Number.isFinite(startMs)) {
      realElapsedSeconds += Math.max(0, Math.floor((syncedNowMs - startMs) / 1000));
    }
  }

  const elapsedSeconds = realElapsedSeconds + (isActiveShift ? simulatedExtraSeconds : 0);
  const overtimeSeconds = Math.max(0, elapsedSeconds - SIX_HOURS_SECONDS);
  const shiftProgressPct = Math.min(100, Math.round((elapsedSeconds / SIX_HOURS_SECONDS) * 100));

  const showSixHourAlert =
    Boolean(employee) &&
    isActiveShift &&
    nowMs >= sixHourSnoozeUntil &&
    (forceSixHourPreview || (elapsedSeconds >= SIX_HOURS_SECONDS && Number(attendance?.shift_extended || 0) !== 1));

  useEffect(() => {
    if (!showSixHourAlert) {
      setAlertCountdown(60);
      return;
    }
    const interval = window.setInterval(() => {
      setAlertCountdown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [showSixHourAlert]);

  useEffect(() => {
    if (showSixHourAlert && alertCountdown <= 0) {
      setSixHourSnoozeUntil(Date.now() + 15 * 60 * 1000);
      setAlertCountdown(60);
    }
  }, [showSixHourAlert, alertCountdown]);

  const handleRemindIn15Minutes = () => {
    setSixHourSnoozeUntil(Date.now() + 15 * 60 * 1000);
    setAlertCountdown(60);
  };

  const handleAttendanceAction = async (action: 'check_in' | 'check_out' | 'continue') => {
    setAttendanceBusy(true);
    setAttendanceError('');
    try {
      const notesPayload = action === 'check_out' ? shiftNotes.trim() : undefined;
      const res = await adminApi.selfAttendance(action, notesPayload);
      syncWorkspaceAttendance(res.attendance, res.serverTime);
      if (employee && res.attendance) {
        const statusValue: 'present' | 'checked_out' | 'extended' =
          action === 'check_out' || res.attendance.check_out_at
            ? 'checked_out'
            : action === 'continue' || Number(res.attendance.shift_extended) === 1
              ? 'extended'
              : 'present';
        void syncAttendanceToFirestore({
          employeeId: employee.id,
          employeeCode: employee.employeeCode,
          attendanceDate: String(res.attendance.attendance_date || new Date(syncedNowMs).toISOString().slice(0, 10)),
          status: statusValue,
          checkInAt: String(res.attendance.check_in_at || ''),
          checkOutAt: String(res.attendance.check_out_at || ''),
          elapsedSeconds,
          notes: String(res.attendance.notes || notesPayload || ''),
        }).catch(() => {
          // SQLite persistence succeeded; Firestore sync only runs when Firebase auth is linked
        });
      }
      if (action === 'continue') {
        setForceSixHourPreview(false);
      } else if (action === 'check_out') {
        setForceSixHourPreview(false);
        setSimulatedExtraSeconds(0);
        setShiftNotes('');
      }
    } catch (err) {
      setAttendanceError(err instanceof Error ? err.message : 'Unable to update attendance record.');
    } finally {
      setAttendanceBusy(false);
    }
  };

  const handleSimulateSixHours = async () => {
    setAttendanceBusy(true);
    setAttendanceError('');
    try {
      if (!isActiveShift) {
        const res = await adminApi.selfAttendance('check_in');
        syncWorkspaceAttendance(res.attendance, res.serverTime);
      }
      setSimulatedExtraSeconds(SIX_HOURS_SECONDS);
      setForceSixHourPreview(true);
    } catch (err) {
      setAttendanceError(err instanceof Error ? err.message : 'Unable to preview 6h shift alert.');
    } finally {
      setAttendanceBusy(false);
    }
  };

  const handleResetSimulation = () => {
    setSimulatedExtraSeconds(0);
    setForceSixHourPreview(false);
  };

  const toggleDark = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle('dark', next);
  };

  const navItems = useMemo(
    () =>
      [
        { id: 'workspace', label: 'My Workspace & Duties', icon: UserCheck },
        { id: 'dashboard', label: 'Analytics & KPIs', icon: LayoutDashboard, perm: 'dashboard.view' },
        { id: 'orders', label: 'Orders & Fulfillment', icon: ShoppingCart, perm: 'orders.view' },
        { id: 'subscriptions', label: 'Subscriptions', icon: Repeat, perm: 'orders.view' },
        { id: 'products', label: 'Products & Variants', icon: Package, perm: 'products.view' },
        { id: 'categories', label: 'Categories & Collections', icon: FolderTree, perm: 'products.view' },
        { id: 'inventory', label: 'Inventory & Purchases', icon: Boxes, perm: 'inventory.view' },
        { id: 'customers', label: 'Customers & CRM', icon: Users, perm: 'customers.view' },
        { id: 'tickets', label: 'Support Tickets', icon: LifeBuoy, perm: 'tickets.view' },
        { id: 'marketing', label: 'Marketing & Coupons', icon: Megaphone, perm: 'marketing.manage' },
        { id: 'payments', label: 'Payments & Invoices', icon: CreditCard, perm: 'payments.view' },
        { id: 'invoice-studio', label: 'Novo Invoice Studio', icon: Receipt, perm: 'payments.view' },
        { id: 'shipping', label: 'Shipping & Carriers', icon: Truck, perm: 'shipping.manage' },
        { id: 'employees', label: 'Employees & Attendance', icon: UserCog, perm: 'employees.view' },
        { id: 'roles', label: 'RBAC Roles Matrix', icon: ShieldCheck, perm: 'roles.manage' },
        { id: 'settings', label: 'System Settings', icon: Settings, perm: 'settings.manage' },
        { id: 'audit', label: 'Security Audit Logs', icon: FileSearch, perm: 'audit.view' },
      ].filter((item) => !item.perm || hasPerm(item.perm)),
    [employee]
  );

  const navigateToTab = useCallback(
    (nextTab: string, options?: { replace?: boolean; trimToIndex?: number }) => {
      const normalized = Object.prototype.hasOwnProperty.call(ADMIN_MODULE_SECTION_MAP, nextTab)
        ? nextTab
        : 'workspace';
      const resolved =
        employee && navItems.length > 0 && !navItems.some((item) => item.id === normalized)
          ? navItems[0].id
          : normalized;

      setActiveTab(resolved);
      setNavHistory((prev) => {
        let next: string[];
        if (options?.trimToIndex !== undefined && options.trimToIndex >= 0 && options.trimToIndex < prev.length) {
          next = prev.slice(0, options.trimToIndex + 1);
          if (next[next.length - 1] !== resolved) {
            next = [...next, resolved];
          }
        } else {
          next = prev[prev.length - 1] === resolved ? prev : [...prev, resolved];
        }
        const trimmed = next.slice(-12);
        persistNavHistory(trimmed);
        return trimmed;
      });

      const targetPath = resolved === 'workspace' ? '/admin' : `/admin/${resolved}`;
      if (window.location.pathname !== targetPath || window.location.search) {
        if (options?.replace) {
          window.history.replaceState({ adminTab: resolved }, '', targetPath);
        } else {
          window.history.pushState({ adminTab: resolved }, '', targetPath);
        }
      }
    },
    [employee, navItems]
  );

  // Sync module & breadcrumb trail with browser Back/Forward navigation
  useEffect(() => {
    const onPopState = () => {
      if (!window.location.pathname.startsWith('/admin')) return;
      const fromUrl = extractAdminModuleFromLocation() || 'workspace';
      const resolved =
        employee && navItems.length > 0 && !navItems.some((item) => item.id === fromUrl)
          ? navItems[0].id
          : fromUrl;
      setActiveTab(resolved);
      setNavHistory((prev) => {
        const lastIdx = prev.lastIndexOf(resolved);
        const next = lastIdx >= 0 ? prev.slice(0, lastIdx + 1) : [...prev, resolved].slice(-12);
        persistNavHistory(next);
        return next;
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [employee, navItems]);

  // Ensure deep-linked module & persisted history only retain modules permitted for this employee
  useEffect(() => {
    if (!employee || navItems.length === 0) return;
    const allowedIds = new Set(navItems.map((n) => n.id));
    setNavHistory((prev) => {
      const filtered = prev.filter((id) => allowedIds.has(id));
      const fallback = allowedIds.has(activeTab) ? activeTab : navItems[0].id;
      const next = filtered.length > 0 ? filtered : [fallback];
      if (next[next.length - 1] !== fallback) {
        next.push(fallback);
      }
      persistNavHistory(next);
      return next;
    });
    if (!allowedIds.has(activeTab)) {
      navigateToTab(navItems[0].id, { replace: true });
    }
  }, [employee, navItems, activeTab, navigateToTab]);

  const handleLogout = useCallback(async () => {
    clearStoredNavHistory();
    setNavHistory(['workspace']);
    await logout();
  }, [logout]);

  if (bootStatus === 'verifying') {
    return (
      <div className="min-h-screen bg-[#0D1117] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-sm w-full rounded-2xl bg-[#0F172A] border border-slate-800 p-6 text-center space-y-4 shadow-xl">
          <div className="w-10 h-10 rounded-xl border-2 border-teal-500/40 border-t-teal-400 animate-spin mx-auto" />
          <div className="space-y-1">
            <div className="text-sm font-bold text-white">Verifying administrative session...</div>
            <div className="text-xs text-slate-400 font-mono">Checking active credential & RBAC permissions</div>
          </div>
          <button
            type="button"
            onClick={onExitToStore}
            className="text-xs text-slate-400 hover:text-white underline cursor-pointer"
          >
            Return to Public Storefront
          </button>
        </div>
      </div>
    );
  }

  if (bootStatus === 'error') {
    return (
      <div className="min-h-screen bg-[#0D1117] text-slate-200 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#0F172A] border border-amber-500/40 p-6 space-y-4 shadow-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Session Verification Interrupted</h2>
              <p className="text-xs text-slate-400">Your local session was preserved. Retry verification below.</p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-black/40 border border-slate-800 text-xs text-amber-200 space-y-1">
            <div>{authError?.message || 'Unable to reach administrative authentication server.'}</div>
            {authError?.diagnosticRef && (
              <div className="font-mono text-[10px] text-slate-400">Ref: {authError.diagnosticRef}</div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void retryVerification()}
              className="flex-1 py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry Session Check
            </button>
            <button
              type="button"
              onClick={clearSessionToLogin}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              Sign In Again
            </button>
            <button
              type="button"
              onClick={onExitToStore}
              className="py-2.5 px-3 rounded-xl border border-slate-700 text-slate-300 hover:text-white text-xs cursor-pointer"
            >
              Storefront
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!employee) {
    return (
      <AdminLogin
        onLoginSuccess={(res) => {
          completeLogin(res);
          const deepLinked = extractAdminModuleFromLocation();
          navigateToTab(deepLinked || 'workspace', { replace: true });
        }}
        onExitToStore={onExitToStore}
      />
    );
  }

  const activeItem = navItems.find((n) => n.id === activeTab) || navItems[0];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 flex">
      {/* Left Sidebar Navigation (Strictly filtered by RBAC permissions) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-[#0F172A] text-slate-200 border-r border-slate-800 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center font-black text-white">N</div>
            <div>
              <div className="text-xs font-extrabold tracking-wider text-white">NOVO ADMIN</div>
              <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">Management Suite</div>
            </div>
          </div>
          <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden p-1 text-slate-400 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Employee Badge in Sidebar */}
        <div className="p-4 border-b border-slate-800/80 bg-slate-900/50 flex items-center gap-3">
          <img
            src={employee.avatarUrl}
            alt={employee.fullName}
            className="w-10 h-10 rounded-full border-2 border-teal-500 object-cover shrink-0"
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-white truncate">{employee.fullName}</span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-extrabold font-mono shrink-0">
                GR-{employee.grade}
              </span>
            </div>
            <div className="text-[10px] font-semibold text-teal-400 truncate">{employee.designation}</div>
            <div className="text-[10px] font-mono text-slate-400 truncate">
              {employee.employeeCode} · {employee.department}
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeItem?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  navigateToTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <item.icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {active && <ChevronRight className="w-3.5 h-3.5 opacity-80" />}
              </button>
            );
          })}
        </nav>

        {/* Bottom Actions */}
        <div className="p-3 border-t border-slate-800 space-y-1.5">
          <button
            type="button"
            onClick={onExitToStore}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            <Store className="w-4 h-4 text-teal-400" />
            <span>Open Public Storefront</span>
          </button>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out of Admin</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="min-h-16 py-2 bg-white dark:bg-[#0F172A] border-b border-slate-200 dark:border-slate-800 px-4 md:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                <button
                  type="button"
                  onClick={() => navigateToTab('workspace')}
                  className="hover:text-teal-600 dark:hover:text-teal-400 font-medium transition-colors cursor-pointer shrink-0"
                >
                  Admin
                </button>
                {(() => {
                  const navMap = new Map(navItems.map((n) => [n.id, n]));
                  const priorEntries = navHistory
                    .slice(0, -1)
                    .map((id, idx) => ({ id, idx, item: navMap.get(id) }))
                    .filter((entry): entry is { id: string; idx: number; item: (typeof navItems)[number] } =>
                      Boolean(entry.item) && entry.id !== activeItem?.id
                    );
                  const compactPrior =
                    priorEntries.length > 0 && priorEntries[0].id === 'workspace'
                      ? priorEntries.slice(1)
                      : priorEntries;
                  const visiblePrior = compactPrior.slice(-2);
                  const hasHiddenEarlier = compactPrior.length > visiblePrior.length;
                  const sectionLabel = activeItem ? ADMIN_MODULE_SECTION_MAP[activeItem.id] : undefined;

                  return (
                    <>
                      {hasHiddenEarlier && (
                        <>
                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                          <span className="text-slate-400 shrink-0" title="Earlier navigation history">
                            …
                          </span>
                        </>
                      )}
                      {visiblePrior.map((entry) => (
                        <React.Fragment key={`${entry.id}-${entry.idx}`}>
                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                          <button
                            type="button"
                            onClick={() => navigateToTab(entry.id, { trimToIndex: entry.idx })}
                            className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors cursor-pointer truncate max-w-[140px]"
                            title={`Return to ${entry.item.label}`}
                          >
                            {entry.item.label}
                          </button>
                        </React.Fragment>
                      ))}
                      {visiblePrior.length === 0 && sectionLabel && (
                        <>
                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                          <span className="truncate">{sectionLabel}</span>
                        </>
                      )}
                      {activeItem && (
                        <>
                          <ChevronRight className="w-3 h-3 text-slate-400 shrink-0" aria-hidden="true" />
                          <span
                            aria-current="page"
                            className="font-semibold text-teal-600 dark:text-teal-400 truncate"
                          >
                            {activeItem.label}
                          </span>
                        </>
                      )}
                    </>
                  );
                })()}
              </nav>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight truncate">
                {activeItem?.label}
              </div>
              <div className="text-[11px] text-slate-500 font-mono truncate">
                Workspace: {employee.employeeCode} · Grade {employee.grade} · Role: {employee.roles.map((r) => r.name).join(', ')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Live Shift Duration Indicator */}
            <button
              type="button"
              onClick={() => navigateToTab('workspace')}
              title="View live shift attendance and work duration"
              className={`hidden md:flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-mono transition-colors cursor-pointer ${
                elapsedSeconds >= SIX_HOURS_SECONDS && isActiveShift
                  ? 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : isActiveShift
                    ? 'bg-teal-500/10 border-teal-500/30 text-teal-700 dark:text-teal-300'
                    : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {isActiveShift ? (
                <span className="w-2 h-2 rounded-full bg-current animate-pulse shrink-0" />
              ) : (
                <Clock className="w-3.5 h-3.5 shrink-0" />
              )}
              <Timer className="w-3.5 h-3.5 shrink-0" />
              <span className="font-bold">
                {formatDurationHMS(elapsedSeconds)}
                {overtimeSeconds > 0 && (
                  <span className="ml-1.5 text-[10px] bg-amber-500/20 px-1 py-0.5 rounded font-extrabold text-amber-400">
                    +{formatDurationHMS(overtimeSeconds)} OT
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleDark}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Toggle Light / Midnight Theme"
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
            </button>

            <button
              type="button"
              onClick={() => navigateToTab('workspace')}
              className="hidden sm:flex items-center gap-2.5 pl-2 pr-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <img src={employee.avatarUrl} alt={employee.fullName} className="w-7 h-7 rounded-full object-cover" />
              <div className="text-left">
                <div className="text-xs font-bold leading-tight">{employee.fullName}</div>
                <div className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold leading-tight">
                  {employee.department}
                </div>
              </div>
            </button>
          </div>
        </header>

        {attendanceError && (
          <div className="bg-red-500/10 border-b border-red-500/30 px-4 md:px-6 py-2 text-xs text-red-700 dark:text-red-300 flex items-center justify-between">
            <span>{attendanceError}</span>
            <button type="button" onClick={() => setAttendanceError('')} className="underline text-[11px] cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Global 6+ Hour Shift Notification Banner */}
        {showSixHourAlert && (
          <div
            role="alert"
            className="bg-amber-500/15 dark:bg-amber-950/80 border-b border-amber-500/40 px-4 md:px-6 py-3"
          >
            <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-bounce" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                      Your shift is end, you may leave
                    </span>
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 font-mono text-xs font-bold">
                      {formatDurationHMS(elapsedSeconds)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold">
                      Auto-dismiss in {alertCountdown}s
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    You have reached 6+ hours of active shift today. Select Leave, Continue, or Remind in 15 mins.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleRemindIn15Minutes}
                  className="px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                  title="Snooze alert for 15 minutes"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Remind in 15m
                </button>
                <button
                  type="button"
                  disabled={attendanceBusy}
                  onClick={() => handleAttendanceAction('check_out')}
                  className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Leave
                </button>
                <button
                  type="button"
                  disabled={attendanceBusy}
                  onClick={() => handleAttendanceAction('continue')}
                  className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Continue
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Module Workspace Canvas (Code-Split via React.lazy + Suspense) */}
        <main className="flex-1 p-4 md:p-6 max-w-7xl w-full mx-auto">
          <Suspense
            fallback={
              <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-8 text-center text-xs font-mono text-slate-500">
                Loading {activeItem?.label || 'module'}...
              </div>
            }
          >
            {activeItem?.id === 'workspace' && (
              <WorkspaceProfileModule
                employee={employee}
                onRefreshProfile={() => void refreshProfile(false)}
                attendance={attendance}
                elapsedSeconds={elapsedSeconds}
                overtimeSeconds={overtimeSeconds}
                syncedNowMs={syncedNowMs}
                isCheckedIn={isCheckedIn}
                isActiveShift={isActiveShift}
                shiftProgressPct={shiftProgressPct}
                showSixHourAlert={showSixHourAlert}
                attendanceBusy={attendanceBusy}
                onAttendanceAction={handleAttendanceAction}
                isSimulatingSixHours={simulatedExtraSeconds > 0 || forceSixHourPreview}
                onSimulateSixHours={handleSimulateSixHours}
                onResetSimulation={handleResetSimulation}
                shiftNotes={shiftNotes}
                onShiftNotesChange={setShiftNotes}
                alertCountdown={alertCountdown}
                onRemindLater={handleRemindIn15Minutes}
              />
            )}
            {activeItem?.id === 'dashboard' && <DashboardModule onNavigateTab={(tab) => navigateToTab(tab)} />}
            {activeItem?.id === 'products' && (
              <ProductsModule canWrite={hasPerm('products.write')} canDelete={hasPerm('products.delete')} />
            )}
            {activeItem?.id === 'categories' && <CategoriesModule canManage={hasPerm('categories.manage')} />}
            {activeItem?.id === 'inventory' && <InventoryModule canAdjust={hasPerm('inventory.adjust')} />}
            {activeItem?.id === 'orders' && (
              <OrdersModule
                canProcess={hasPerm('orders.process')}
                canRefund={hasPerm('orders.refund')}
                canManagePayments={hasPerm('payments.manage')}
              />
            )}
            {activeItem?.id === 'subscriptions' && (
              <SubscriptionsModule canWrite={hasPerm('products.write')} />
            )}
            {activeItem?.id === 'customers' && <CustomersModule canManage={hasPerm('customers.manage')} />}
            {activeItem?.id === 'tickets' && <SupportTicketsModule canRespond={hasPerm('tickets.respond')} />}
            {activeItem?.id === 'marketing' && (
              <MarketingModule
                canManageCoupons={hasPerm('coupons.manage')}
                canManageCampaigns={hasPerm('marketing.manage')}
              />
            )}
            {activeItem?.id === 'payments' && <PaymentsModule canManage={hasPerm('payments.manage')} />}
            {activeItem?.id === 'invoice-studio' && (
              <InvoiceStudioModule
                canManage={hasPerm('payments.manage')}
                employeeName={employee.fullName}
              />
            )}
            {activeItem?.id === 'shipping' && <ShippingModule />}
            {activeItem?.id === 'employees' && (
              <EmployeesModule canManage={hasPerm('employees.manage')} canManageRoles={hasPerm('roles.manage')} />
            )}
            {activeItem?.id === 'roles' && <RolesModule canManage={hasPerm('roles.manage')} />}
            {activeItem?.id === 'settings' && <SettingsModule />}
            {activeItem?.id === 'audit' && <AuditLogsModule />}
          </Suspense>
        </main>
      </div>
    </div>
  );
}

export function AdminApp({ onExitToStore }: AdminAppProps) {
  return (
    <AdminErrorBoundary onExitToStore={onExitToStore}>
      <AdminAuthProvider>
        <AdminAppShell onExitToStore={onExitToStore} />
      </AdminAuthProvider>
    </AdminErrorBoundary>
  );
}
