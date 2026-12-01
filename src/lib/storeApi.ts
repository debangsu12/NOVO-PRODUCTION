const CUSTOMER_TOKEN_KEY = 'novo_customer_session_token';

export function getCustomerToken(): string | null {
  try {
    return localStorage.getItem(CUSTOMER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setCustomerToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    else localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function storeFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = getCustomerToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['x-customer-token'] = token;
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const storeApi = {
  getProducts: () => storeFetch<{ products: any[]; serviceFeeProduct?: any | null }>('/api/store/products'),
  getCategories: () => storeFetch<{ categories: any[] }>('/api/store/categories'),
  getBanners: () => storeFetch<{ banners: any[] }>('/api/store/banners'),
  pingSession: (sessionKey?: string) =>
    storeFetch<{ sessionKey: string }>('/api/store/session-ping', {
      method: 'POST',
      body: JSON.stringify({ sessionKey }),
    }),
  validateCoupon: (code: string, subtotal: number) =>
    storeFetch<{ valid: boolean; code: string; discountType: string; discountAmount: number }>('/api/store/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    }),
  checkout: (payload: any) =>
    storeFetch<{
      orderId: string;
      orderNumber: string;
      invoiceNumber: string;
      grossSubtotal: number;
      catalogDiscount: number;
      saleSubtotal: number;
      couponDiscount: number;
      netAfterCoupon: number;
      serviceFee: number;
      serviceFeeCode: string;
      roundOff: number;
      finalTotal: number;
      novoCredits: number;
      items?: any[];
    }>('/api/store/checkout', { method: 'POST', body: JSON.stringify(payload) }),

  // Isolated Customer Account APIs
  register: (payload: { fullName: string; email: string; phone?: string; password: string }) =>
    storeFetch<{ token: string; user: any }>('/api/customer/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    storeFetch<{ token: string; user: any }>('/api/customer/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => storeFetch<{ success: boolean }>('/api/customer/logout', { method: 'POST' }),
  me: () => storeFetch<{ user: any }>('/api/customer/me'),
  getMyOrders: () => storeFetch<{ orders: any[] }>('/api/customer/orders'),
  getMyAddresses: () => storeFetch<{ addresses: any[] }>('/api/customer/addresses'),
  addAddress: (payload: any) =>
    storeFetch<{ id: string }>('/api/customer/addresses', { method: 'POST', body: JSON.stringify(payload) }),
  deleteAddress: (id: string) => storeFetch<{ success: boolean }>(`/api/customer/addresses/${id}`, { method: 'DELETE' }),
  getMyTickets: () => storeFetch<{ tickets: any[] }>('/api/customer/tickets'),
  createTicket: (payload: { subject: string; category: string; message: string; orderId?: string }) =>
    storeFetch<{ id: string; ticketNumber: string }>('/api/customer/tickets', { method: 'POST', body: JSON.stringify(payload) }),
  replyTicket: (id: string, message: string) =>
    storeFetch<{ success: boolean }>(`/api/customer/tickets/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
};
