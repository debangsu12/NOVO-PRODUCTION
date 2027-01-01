const CUSTOMER_TOKEN_KEY = 'novo_customer_session_token';

export interface DeliveryMethodOption {
  id: string;
  optionCode: string;
  label: string;
  pricePaise: number | null;
  priceRupees: number | null;
  isActive: boolean;
  available: boolean;
}

export interface DeliveryMethod {
  id: string;
  code: string;
  name: string;
  description: string;
  conditionsText: string;
  badgeText: string;
  pricePaise: number | null;
  priceRupees: number | null;
  isActive: boolean;
  requiresAddress: boolean;
  available: boolean;
  options: DeliveryMethodOption[];
}

export interface NoticeSection {
  id: string;
  number: number;
  title: string;
  body: string;
  bullets?: string[];
}

export interface NoticePayload {
  version: string;
  legalReviewDone: boolean;
  businessName: string;
  businessAddress: string;
  grievanceEmail: string;
  supportPhone: string;
  retentionContact: string;
  retentionOrders: string;
  sections: NoticeSection[];
}

export interface SubscriptionPlan {
  id: string;
  name: string;
  description: string;
  pricePaise: number;
  priceRupees: number;
  periodDays: number;
}

export interface CustomerSubscription {
  id: string;
  subscriptionCode: string;
  tokenNumber: string;
  customerCode: string;
  planId: string;
  planName: string;
  periodDays: number;
  pricePaise: number;
  priceRupees: number;
  orderId: string;
  invoiceNumber: string;
  status: string;
  displayStatus: 'pending' | 'active' | 'expired' | 'cancelled';
  purchasedAt: string;
  startsAt: string | null;
  endsAt: string | null;
}

export interface CheckoutQuoteResponse {
  grossSubtotal: number;
  catalogDiscount: number;
  saleSubtotal: number;
  couponCode: string;
  couponDiscount: number;
  netAfterCoupon: number;
  transactionAmount?: number;
  serviceFee: number;
  serviceFeeCode: string;
  serviceChargeEnabled?: boolean;
  serviceChargePercent?: number;
  serviceChargeCap?: number;
  serviceChargeNotice?: string;
  hasSubscriptions?: boolean;
  isSubscriptionOnly?: boolean;
  shippingCharge: number;
  deliveryMethodCode: string;
  deliveryMethodName: string;
  deliveryOptionCode: string;
  deliveryOptionLabel: string;
  requiresAddress: boolean;
  roundOff: number;
  finalTotal: number;
  novoCredits: number;
  items: any[];
}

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
  getDeliveryMethods: () => storeFetch<{ methods: DeliveryMethod[] }>('/api/store/delivery-methods'),
  getSubscriptionPlans: () => storeFetch<{ plans: SubscriptionPlan[] }>('/api/store/subscription-plans'),
  getNotice: () => storeFetch<NoticePayload>('/api/store/notice'),
  getCheckoutQuote: (payload: any) =>
    storeFetch<CheckoutQuoteResponse>('/api/store/checkout/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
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
      idempotentReplay?: boolean;
      orderId: string;
      orderNumber: string;
      invoiceNumber: string;
      customerCode?: string | null;
      customerDigits?: string;
      paymentStatus: string;
      paymentPendingMessage: string;
      deliveryMethodCode: string;
      deliveryMethodName: string;
      deliveryOptionCode: string;
      deliveryOptionLabel: string;
      shippingCharge: number;
      grossSubtotal: number;
      catalogDiscount: number;
      saleSubtotal: number;
      couponDiscount: number;
      netAfterCoupon: number;
      transactionAmount?: number;
      serviceFee: number;
      serviceFeeCode: string;
      serviceChargeNotice?: string;
      serviceChargeEnabled?: boolean;
      serviceChargePercent?: number;
      serviceChargeCap?: number;
      roundOff: number;
      finalTotal: number;
      novoCredits: number;
      subscriptions?: Array<{
        subscriptionCode: string;
        tokenNumber: string;
        planName: string;
        periodDays: number;
        status: string;
      }>;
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
  getMySubscriptions: () => storeFetch<{ subscriptions: CustomerSubscription[] }>('/api/customer/subscriptions'),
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
