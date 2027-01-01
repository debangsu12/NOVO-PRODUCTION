const ADMIN_TOKEN_KEY = 'novo_admin_session_token';
const DEFAULT_TIMEOUT_MS = 8000;
const CIRCUIT_FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 15000;

export class AdminApiError extends Error {
  status: number;
  code: string;
  diagnosticRef: string;
  retryable: boolean;

  constructor(message: string, opts: { status?: number; code?: string; retryable?: boolean } = {}) {
    super(message);
    this.name = 'AdminApiError';
    this.status = opts.status ?? 0;
    this.code = opts.code ?? (this.status ? `HTTP_${this.status}` : 'NETWORK_ERROR');
    this.diagnosticRef = `ADM-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    this.retryable = Boolean(opts.retryable);
  }
}

export function isAuthInvalidationError(err: unknown): boolean {
  return err instanceof AdminApiError && (err.status === 401 || err.status === 403);
}

let consecutiveTransportFailures = 0;
let circuitOpenUntil = 0;
const inflightGets = new Map<string, Promise<unknown>>();

export function resetAdminApiCircuit(): void {
  consecutiveTransportFailures = 0;
  circuitOpenUntil = 0;
}

export function getAdminToken(): string | null {
  try {
    return sessionStorage.getItem(ADMIN_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAdminToken(token: string | null): void {
  try {
    if (token) sessionStorage.setItem(ADMIN_TOKEN_KEY, token);
    else sessionStorage.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function performAdminRequest<T>(path: string, options: RequestInit, timeoutMs: number): Promise<T> {
  const token = getAdminToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const res = await fetch(`/api/admin${path}`, {
      ...options,
      headers,
      credentials: 'include',
      signal: controller.signal,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const retryable = res.status >= 502 && res.status <= 504;
      if (retryable) {
        consecutiveTransportFailures += 1;
        if (consecutiveTransportFailures >= CIRCUIT_FAILURE_THRESHOLD) {
          circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
        }
      } else {
        consecutiveTransportFailures = 0;
      }
      throw new AdminApiError(data.error || `Request failed (${res.status})`, {
        status: res.status,
        retryable,
      });
    }

    consecutiveTransportFailures = 0;
    circuitOpenUntil = 0;
    return data as T;
  } catch (err) {
    if (err instanceof AdminApiError) throw err;
    consecutiveTransportFailures += 1;
    if (consecutiveTransportFailures >= CIRCUIT_FAILURE_THRESHOLD) {
      circuitOpenUntil = Date.now() + CIRCUIT_OPEN_MS;
    }
    const isAbort = err instanceof DOMException && err.name === 'AbortError';
    throw new AdminApiError(
      isAbort ? 'Request timed out contacting administrative server.' : 'Network error reaching administrative server.',
      { status: isAbort ? 408 : 0, code: isAbort ? 'TIMEOUT' : 'NETWORK_ERROR', retryable: true }
    );
  } finally {
    clearTimeout(timer);
  }
}

async function adminFetch<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number; retries?: number; deduplicate?: boolean } = {}
): Promise<T> {
  if (Date.now() < circuitOpenUntil) {
    const waitSec = Math.max(1, Math.ceil((circuitOpenUntil - Date.now()) / 1000));
    throw new AdminApiError(`Server temporarily unreachable. Retrying automatically in ${waitSec}s.`, {
      status: 503,
      code: 'CIRCUIT_OPEN',
      retryable: true,
    });
  }

  const method = (options.method || 'GET').toUpperCase();
  const isGet = method === 'GET';
  const deduplicate = options.deduplicate ?? isGet;
  const maxRetries = options.retries ?? (isGet ? 2 : 0);
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (deduplicate && isGet) {
    const dedupKey = `${method}:${path}:${getAdminToken() || ''}`;
    const existing = inflightGets.get(dedupKey);
    if (existing) {
      return existing as Promise<T>;
    }

    const promise = (async () => {
      let attempt = 0;
      while (true) {
        try {
          return await performAdminRequest<T>(path, options, timeoutMs);
        } catch (err) {
          if (attempt < maxRetries && err instanceof AdminApiError && err.retryable && Date.now() >= circuitOpenUntil) {
            attempt += 1;
            const backoff = 250 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 120);
            await sleep(backoff);
            continue;
          }
          throw err;
        }
      }
    })().finally(() => {
      inflightGets.delete(dedupKey);
    });

    inflightGets.set(dedupKey, promise);
    return promise;
  }

  return performAdminRequest<T>(path, options, timeoutMs);
}

export interface AdminEmployeeProfile {
  id: string;
  employeeCode: string;
  fullName: string;
  avatarUrl: string;
  designation: string;
  grade: string;
  designationCode: string;
  department: string;
  email: string;
  contactNumber: string;
  dateOfJoining: string;
  employmentStatus: string;
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  workResponsibilities: string;
  mfaEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  roles: Array<{ id: string; slug: string; name: string }>;
  permissions: string[];
  isSuperAdmin: boolean;
}

export interface AdminLoginResponse {
  token?: string;
  employee?: AdminEmployeeProfile;
  todayAttendance?: any;
  serverTime?: string;
  recentActivity?: any[];
  recentLogins?: any[];
  requiresMfa?: boolean;
  message?: string;
}

export const adminApi = {
  lookupCode: (employeeCode: string) =>
    adminFetch<{
      employeeCode: string;
      fullName: string;
      avatarUrl: string;
      designation: string;
      grade: string;
      designationCode: string;
      department: string;
      roleName: string;
      mfaEnabled: boolean;
    }>('/auth/lookup-code', {
      method: 'POST',
      body: JSON.stringify({ employeeCode }),
    }),

  login: (employeeCode: string, password: string, mfaCode?: string) =>
    adminFetch<AdminLoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ employeeCode, password, mfaCode }),
    }),

  logout: () => adminFetch<{ success: boolean }>('/auth/logout', { method: 'POST' }),

  me: (lite = false, isBoot = false) =>
    adminFetch<{
      employee: AdminEmployeeProfile;
      todayAttendance: any;
      serverTime: string;
      recentActivity?: any[];
      recentLogins?: any[];
    }>(lite ? '/auth/me?lite=1' : '/auth/me', {
      timeoutMs: isBoot ? 5000 : 8000,
      retries: isBoot ? 0 : 1,
    }),

  selfAttendance: (action: 'check_in' | 'check_out' | 'continue', notes?: string) =>
    adminFetch<{ attendance: any; serverTime: string }>('/auth/attendance', {
      method: 'POST',
      body: JSON.stringify({ action, ...(notes !== undefined ? { notes } : {}) }),
    }),

  toggleMfa: (enable: boolean) =>
    adminFetch<{ mfaEnabled: boolean; mfaSecret?: string; currentSampleCode?: string }>('/auth/mfa-toggle', {
      method: 'POST',
      body: JSON.stringify({ enable }),
    }),

  changeOwnPassword: (currentPassword: string, newPassword: string) =>
    adminFetch<{ success: boolean; message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  getAnalytics: (range = '30d', granularity = 'daily') =>
    adminFetch<any>(`/analytics?range=${encodeURIComponent(range)}&granularity=${encodeURIComponent(granularity)}`),

  // Employees, Designations & RBAC
  getEmployees: () => adminFetch<{ employees: any[]; canViewSalary: boolean }>('/employees'),
  getDesignations: () => adminFetch<{ designations: any[]; grades: any[] }>('/designations'),
  createDesignation: (payload: {
    grade: string;
    gradeTitle: string;
    designationName: string;
    firstDigits: string;
    secondDigits: string;
    defaultRoleSlug: string;
  }) => adminFetch<any>('/designations', { method: 'POST', body: JSON.stringify(payload) }),
  getNextEmployeeCode: (firstDigits = '13', secondDigits = '028') =>
    adminFetch<{ employeeCode: string }>(
      `/employees/next-code?firstDigits=${encodeURIComponent(firstDigits)}&secondDigits=${encodeURIComponent(secondDigits)}`
    ),
  getEmployeeDetails: (id: string) => adminFetch<any>(`/employees/${id}/details`),
  createEmployee: (payload: any) =>
    adminFetch<{ id: string; employeeCode: string }>('/employees', { method: 'POST', body: JSON.stringify(payload) }),
  updateEmployee: (id: string, payload: any) =>
    adminFetch<{ success: boolean }>(`/employees/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  changeEmployeeStatus: (id: string, status: string) =>
    adminFetch<{ success: boolean }>(`/employees/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  resetEmployeePassword: (id: string, newPassword: string) =>
    adminFetch<{ success: boolean }>(`/employees/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),
  recordAttendance: (id: string, payload: any) =>
    adminFetch<{ success: boolean }>(`/employees/${id}/attendance`, { method: 'POST', body: JSON.stringify(payload) }),

  getRoles: () => adminFetch<{ roles: any[]; permissions: any[] }>('/roles'),
  createRole: (payload: { name: string; description: string; permissionCodes: string[] }) =>
    adminFetch<{ id: string; slug: string }>('/roles', { method: 'POST', body: JSON.stringify(payload) }),
  updateRole: (id: string, payload: { name: string; description: string; permissionCodes: string[] }) =>
    adminFetch<{ success: boolean }>(`/roles/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Products & Categories
  getProducts: (status = 'active', search = '') =>
    adminFetch<{ products: any[] }>(`/products?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`),
  createProduct: (payload: any) =>
    adminFetch<{ id: string; sku: string }>('/products', { method: 'POST', body: JSON.stringify(payload) }),
  updateProduct: (id: string, payload: any) =>
    adminFetch<{ success: boolean }>(`/products/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  duplicateProduct: (id: string) =>
    adminFetch<{ id: string; sku: string }>(`/products/${id}/duplicate`, { method: 'POST' }),
  deleteProduct: (id: string) => adminFetch<any>(`/products/${id}`, { method: 'DELETE' }),
  addVariant: (productId: string, payload: any) =>
    adminFetch<{ id: string }>(`/products/${productId}/variants`, { method: 'POST', body: JSON.stringify(payload) }),

  getCategories: () => adminFetch<{ categories: any[]; collections: any[] }>('/categories'),
  createCategory: (payload: any) =>
    adminFetch<{ id: string }>('/categories', { method: 'POST', body: JSON.stringify(payload) }),
  deleteCategory: (id: string) => adminFetch<{ success: boolean }>(`/categories/${id}`, { method: 'DELETE' }),
  createCollection: (payload: any) =>
    adminFetch<{ id: string }>('/collections', { method: 'POST', body: JSON.stringify(payload) }),

  // Inventory
  getInventory: () => adminFetch<{ items: any[]; movements: any[]; purchases: any[] }>('/inventory'),
  adjustInventory: (id: string, payload: any) =>
    adminFetch<{ success: boolean; newQty: number }>(`/inventory/${id}/adjust`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createPurchaseRestock: (payload: any) =>
    adminFetch<{ id: string; newQty: number }>('/inventory/purchases', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Orders & Fulfillment
  getOrders: (status = 'all', search = '') =>
    adminFetch<{ orders: any[]; legalReviewDone?: boolean }>(
      `/orders?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`
    ),
  getOrderDetail: (id: string) => adminFetch<any>(`/orders/${id}`),
  getLegacyAutoPaidOrders: () => adminFetch<{ orders: any[] }>('/orders/legacy-auto-paid'),
  recordOrderPayment: (
    id: string,
    payload: { amount: number; method: 'UPI' | 'Bank transfer' | 'Cash' | 'Other'; reference?: string; note?: string }
  ) =>
    adminFetch<{
      paymentId: string;
      orderPaymentStatus: string;
      paidTotal: number;
      balanceDue: number;
      pointsCredited: number;
      activatedSubscriptions?: any[];
    }>(`/orders/${id}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markOrderNotReceived: (id: string, reason: string) =>
    adminFetch<{ success: boolean; orderPaymentStatus: string }>(`/orders/${id}/mark-not-received`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  updateOrderStatus: (id: string, status: string, note = '') =>
    adminFetch<{ success: boolean }>(`/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    }),
  refundOrder: (id: string, payload: { amount: number; reason: string; refundType: 'full' | 'partial' }) =>
    adminFetch<{ id: string; status: string; amount: number }>(`/orders/${id}/refund`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // CRM & Support Tickets
  getCustomers: (segment = 'all', search = '') =>
    adminFetch<{ customers: any[] }>(`/customers?segment=${encodeURIComponent(segment)}&search=${encodeURIComponent(search)}`),
  getCustomerOrders: (id: string) => adminFetch<{ orders: any[] }>(`/customers/${id}/orders`),
  updateCustomer: (id: string, payload: any) =>
    adminFetch<{ success: boolean }>(`/customers/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getTickets: (status = 'all') => adminFetch<{ tickets: any[] }>(`/tickets?status=${encodeURIComponent(status)}`),
  replyTicket: (id: string, message: string, status?: string) =>
    adminFetch<{ id: string }>(`/tickets/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ message, status }),
    }),
  updateTicket: (id: string, payload: any) =>
    adminFetch<{ success: boolean }>(`/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // Marketing
  getMarketing: () => adminFetch<{ coupons: any[]; campaigns: any[] }>('/marketing'),
  createCoupon: (payload: any) =>
    adminFetch<{ id: string; code: string }>('/marketing/coupons', { method: 'POST', body: JSON.stringify(payload) }),
  toggleCoupon: (id: string) =>
    adminFetch<{ isActive: boolean }>(`/marketing/coupons/${id}/toggle`, { method: 'PATCH' }),
  createCampaign: (payload: any) =>
    adminFetch<{ id: string }>('/marketing/campaigns', { method: 'POST', body: JSON.stringify(payload) }),

  // Payments & Shipping
  getPayments: () => adminFetch<{ payments: any[]; refunds: any[]; invoices: any[]; gatewaySettings: any[] }>('/payments'),
  updateGatewaySettings: (settings: Record<string, string>) =>
    adminFetch<{ success: boolean }>('/payments/gateways', { method: 'PUT', body: JSON.stringify({ settings }) }),

  // Novo Invoice Studio & Novo Points
  getBillingBootstrap: () =>
    adminFetch<{
      nextInvoiceNumber: string;
      studioSettings: Record<string, string>;
      products: Array<{
        id: string;
        code: string;
        sku: string;
        name: string;
        bio?: string;
        cost: number;
        sale: number;
        disc: number | null;
        isService: boolean;
        status: string;
        categoryId?: string;
        categoryName: string;
        categorySlug?: string;
        pricingRule?: 'fixed' | 'photo_per_4' | 'video_over_300s' | 'price_not_set';
        priceNotSet?: boolean;
        specialRule?: string;
        sortOrder?: number;
      }>;
      serviceFeeProduct?: any | null;
      customers: Array<{
        id: string;
        customer_code: string;
        full_name: string;
        email: string;
        phone: string;
        segment: string;
        total_orders: number;
        total_spent: number;
      }>;
      recentInvoices: any[];
    }>('/billing/bootstrap'),
  updateBillingSettings: (settings: Record<string, string>) =>
    adminFetch<{ success: boolean; studioSettings: Record<string, string> }>('/billing/settings', {
      method: 'PUT',
      body: JSON.stringify({ settings }),
    }),
  lookupBillingCustomer: (params: { customerId?: string; phone?: string; email?: string; q?: string }) => {
    const qs = new URLSearchParams();
    if (params.customerId) qs.set('customerId', params.customerId);
    if (params.phone) qs.set('phone', params.phone);
    if (params.email) qs.set('email', params.email);
    if (params.q) qs.set('q', params.q);
    return adminFetch<{ customer: any | null; availablePoints: number; transactions: any[] }>(
      `/billing/customers/lookup?${qs.toString()}`
    );
  },
  getBillingInvoices: (status = 'all', search = '') =>
    adminFetch<{ invoices: any[] }>(
      `/billing/invoices?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search)}`
    ),
  createBillingInvoice: (payload: any) =>
    adminFetch<{ invoice: any; alreadySynced: boolean; nextInvoiceNumber: string }>('/billing/invoices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  syncOfflineBillingInvoices: (invoices: any[]) =>
    adminFetch<{
      results: Array<{
        clientOfflineId: string;
        status: 'synced' | 'already_synced' | 'error';
        invoice?: any;
        error?: string;
      }>;
      nextInvoiceNumber: string;
    }>('/billing/invoices/sync', {
      method: 'POST',
      body: JSON.stringify({ invoices }),
    }),
  collectBillingPayment: (id: string, payload: { amount: number; paymentMethod: string }) =>
    adminFetch<{ invoice: any }>(`/billing/invoices/${encodeURIComponent(id)}/payment`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getShipping: () => adminFetch<{ zones: any[]; shipments: any[] }>('/shipping'),
  createShippingZone: (payload: any) =>
    adminFetch<{ id: string }>('/shipping/zones', { method: 'POST', body: JSON.stringify(payload) }),
  updateShipment: (id: string, payload: any) =>
    adminFetch<{ success: boolean }>(`/shipping/shipments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  // System Settings & Audit
  getSettings: () => adminFetch<{ settings: any[] }>('/settings'),
  updateSettings: (settings: Record<string, string>) =>
    adminFetch<{ success: boolean }>('/settings', { method: 'PUT', body: JSON.stringify({ settings }) }),
  getDeliverySettings: () => adminFetch<{ methods: any[] }>('/settings/delivery'),
  updateDeliverySettings: (methods: any[]) =>
    adminFetch<{ success: boolean }>('/settings/delivery', {
      method: 'PUT',
      body: JSON.stringify({ methods }),
    }),
  getServiceChargeSettings: () =>
    adminFetch<{
      enabled: boolean;
      percent: number;
      capRupees: number;
      noticeText: string;
      noticeIsCustom: boolean;
      defaultNoticeText: string;
    }>('/settings/service-charge'),
  updateServiceChargeSettings: (payload: {
    enabled: boolean;
    percent: number;
    capRupees: number;
    noticeText?: string;
    resetNoticeToDefault?: boolean;
  }) =>
    adminFetch<{
      enabled: boolean;
      percent: number;
      capRupees: number;
      noticeText: string;
      noticeIsCustom: boolean;
      defaultNoticeText: string;
    }>('/settings/service-charge', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getLegalSettings: () => adminFetch<any>('/settings/legal'),
  updateLegalSettings: (payload: {
    legalReviewDone?: boolean;
    grievanceEmail?: string;
    retentionContact?: string;
    retentionOrders?: string;
  }) =>
    adminFetch<any>('/settings/legal', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Subscriptions Admin
  getSubscriptionPlans: () =>
    adminFetch<{
      plans: Array<{
        id: string;
        name: string;
        description: string;
        pricePaise: number;
        priceRupees: number;
        periodDays: number;
        isActive: boolean;
        createdAt: string;
        updatedAt: string;
      }>;
    }>('/subscriptions/plans'),
  createSubscriptionPlan: (payload: {
    name: string;
    description?: string;
    priceRupees: number;
    periodDays: number;
    isActive?: boolean;
  }) =>
    adminFetch<{ id: string }>('/subscriptions/plans', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateSubscriptionPlan: (
    id: string,
    payload: {
      name?: string;
      description?: string;
      priceRupees?: number;
      periodDays?: number;
      isActive?: boolean;
    }
  ) =>
    adminFetch<{ success: boolean }>(`/subscriptions/plans/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getSubscriptions: (status = 'all', customerCode = '') => {
    const qs = new URLSearchParams();
    if (status && status !== 'all') qs.set('status', status);
    if (customerCode.trim()) qs.set('customerCode', customerCode.trim());
    return adminFetch<{ subscriptions: any[] }>(`/subscriptions?${qs.toString()}`);
  },
  downloadSubscriptionsCsv: async (status = 'all', customerCode = '') => {
    const qs = new URLSearchParams();
    if (status && status !== 'all') qs.set('status', status);
    if (customerCode.trim()) qs.set('customerCode', customerCode.trim());
    const token = getAdminToken();
    const res = await fetch(`/api/admin/subscriptions/export?${qs.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new AdminApiError(errData.error || `Export failed (${res.status})`, { status: res.status });
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `novo-subscriptions-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  getAuditLogs: (module = 'all', search = '') =>
    adminFetch<{ logs: any[] }>(`/audit-logs?module=${encodeURIComponent(module)}&search=${encodeURIComponent(search)}`),
};
