import React, { useEffect, useState } from 'react';
import { X, User, Package, MapPin, LifeBuoy, LogOut, Plus, Trash2, Send, Repeat } from 'lucide-react';
import {
  getCustomerToken,
  setCustomerToken,
  storeApi,
  type CustomerSubscription,
  type SubscriptionPlan,
} from '../lib/storeApi';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export function CustomerPortalModal({ isOpen, onClose }: Props) {
  const [user, setUser] = useState<any | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authForm, setAuthForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [tab, setTab] = useState<'orders' | 'subscriptions' | 'addresses' | 'support'>('orders');
  const [orders, setOrders] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<CustomerSubscription[]>([]);
  const [availablePlans, setAvailablePlans] = useState<SubscriptionPlan[]>([]);
  const [addresses, setAddresses] = useState<any[]>([]);
  const [tickets, setTickets] = useState<any[]>([]);
  const [addrForm, setAddrForm] = useState({ label: 'Home', line1: '', city: '', state: '', postalCode: '' });
  const [ticketForm, setTicketForm] = useState({ subject: '', category: 'general_inquiry', message: '' });
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [portalError, setPortalError] = useState('');

  const loadData = async () => {
    setPortalError('');
    try {
      const me = await storeApi.me();
      setUser(me.user);
      const [oRes, sRes, pRes, aRes, tRes] = await Promise.all([
        storeApi.getMyOrders(),
        storeApi.getMySubscriptions(),
        storeApi.getSubscriptionPlans(),
        storeApi.getMyAddresses(),
        storeApi.getMyTickets(),
      ]);
      setOrders(oRes.orders || []);
      setSubscriptions(sRes.subscriptions || []);
      setAvailablePlans(pRes.plans || []);
      setAddresses(aRes.addresses || []);
      setTickets(tRes.tickets || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('sign in') || msg.toLowerCase().includes('unauthorized') || msg.toLowerCase().includes('session')) {
        setCustomerToken(null);
        setUser(null);
      } else {
        setPortalError(msg || 'Failed to load portal data. Please retry.');
      }
    }
  };

  useEffect(() => {
    if (isOpen && getCustomerToken()) {
      loadData();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = authMode === 'login'
        ? await storeApi.login({ email: authForm.email, password: authForm.password })
        : await storeApi.register(authForm);
      setCustomerToken(res.token);
      setUser(res.user);
      loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  };

  const handleLogout = async () => {
    try {
      await storeApi.logout();
    } catch {
      // ignore
    }
    setCustomerToken(null);
    setUser(null);
    setPortalError('');
  };

  const handleAddAddr = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalError('');
    try {
      await storeApi.addAddress(addrForm);
      setAddrForm({ label: 'Home', line1: '', city: '', state: '', postalCode: '' });
      await loadData();
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Failed to save address.');
    }
  };

  const handleDeleteAddr = async (addressId: string) => {
    setPortalError('');
    try {
      await storeApi.deleteAddress(addressId);
      await loadData();
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Failed to delete address.');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setPortalError('');
    try {
      await storeApi.createTicket(ticketForm);
      setTicketForm({ subject: '', category: 'general_inquiry', message: '' });
      await loadData();
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Failed to open support ticket.');
    }
  };

  const handleReplyTicket = async (ticketId: string) => {
    const message = replyText[ticketId]?.trim();
    if (!message) return;
    setPortalError('');
    try {
      await storeApi.replyTicket(ticketId, message);
      setReplyText({ ...replyText, [ticketId]: '' });
      await loadData();
    } catch (err) {
      setPortalError(err instanceof Error ? err.message : 'Failed to send reply.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-3xl rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 bg-[#0F172A] text-white flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5 text-teal-400" />
            <div>
              <h2 className="text-base font-bold">Customer Account & Support Portal</h2>
              <p className="text-[11px] text-slate-400">Personal orders, saved addresses & customer support tickets</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {!user ? (
            <div className="max-w-md mx-auto space-y-4">
              <div className="flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => { setAuthMode('login'); setError(''); }}
                  className={`flex-1 py-2 rounded-lg cursor-pointer ${authMode === 'login' ? 'bg-teal-600 text-white' : ''}`}
                >
                  Customer Sign In
                </button>
                <button
                  type="button"
                  onClick={() => { setAuthMode('register'); setError(''); }}
                  className={`flex-1 py-2 rounded-lg cursor-pointer ${authMode === 'register' ? 'bg-teal-600 text-white' : ''}`}
                >
                  Create Customer Account
                </button>
              </div>

              {error && <div className="p-3 rounded-xl bg-red-500/10 text-red-500 text-xs">{error}</div>}

              <form onSubmit={handleAuth} className="space-y-3 text-xs">
                {authMode === 'register' && (
                  <>
                    <input required placeholder="Full Name" value={authForm.fullName} onChange={(e) => setAuthForm({ ...authForm, fullName: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
                    <input placeholder="Phone Number" value={authForm.phone} onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
                  </>
                )}
                <input required type="email" placeholder="Email Address" value={authForm.email} onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
                <input required type="password" placeholder="Password" value={authForm.password} onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
                <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer">
                  {authMode === 'login' ? 'Sign In to My Account' : 'Register Customer Account'}
                </button>
              </form>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                Demo Customer Account: <span className="font-mono font-bold text-teal-600">riya.kapoor@example.com</span> / Password: <span className="font-mono font-bold">Customer@2026</span>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold">{user.fullName}</span>
                    {user.customerCode && (
                      <span className="px-2 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono text-[11px] font-bold">
                        {user.customerCode}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500">{user.email}</div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {[
                    { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
                    { id: 'subscriptions', label: `Subscriptions (${subscriptions.length})`, icon: Repeat },
                    { id: 'addresses', label: `Addresses (${addresses.length})`, icon: MapPin },
                    { id: 'support', label: `Support (${tickets.length})`, icon: LifeBuoy },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id as any)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        tab === t.id ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                      }`}
                    >
                      <t.icon className="w-3.5 h-3.5" /> {t.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 text-xs font-bold cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              </div>

              {portalError && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2">
                  <span>{portalError}</span>
                  <button type="button" onClick={loadData} className="px-2.5 py-1 rounded bg-red-600 text-white font-bold cursor-pointer">
                    Retry
                  </button>
                </div>
              )}

              {tab === 'orders' && (
                <div className="space-y-3 text-xs">
                  {orders.length === 0 ? (
                    <p className="text-slate-500">No orders placed yet.</p>
                  ) : (
                    orders.map((o) => {
                      const isPaid = String(o.payment_status || 'pending').toLowerCase() === 'paid';
                      const shipCharge = Number(o.shipping_charge || 0);
                      const delivName = o.delivery_method_name
                        ? `${o.delivery_method_name}${o.delivery_option_label ? ` (${o.delivery_option_label})` : ''}`
                        : o.carrier || 'Cloud Vault';
                      return (
                        <div key={o.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                          <div className="flex flex-wrap justify-between items-center gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-teal-600">{o.order_number}</span>
                              {o.invoice_number && o.invoice_number !== o.order_number && (
                                <span className="font-mono text-[10px] text-slate-500">({o.invoice_number})</span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`px-2 py-0.5 rounded uppercase font-bold text-[10px] ${
                                  isPaid
                                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                {isPaid ? 'Paid' : 'Payment Pending'}
                              </span>
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 uppercase font-bold text-[10px]">
                                {String(o.status).replace(/_/g, ' ')}
                              </span>
                            </div>
                          </div>
                          {(o.subscription_code || o.token_number) && (
                            <div className="text-[11px] font-mono text-amber-600 dark:text-amber-400">
                              {o.subscription_code ? `Subscription: ${o.subscription_code}` : ''}
                              {o.subscription_code && o.token_number ? ' · ' : ''}
                              {o.token_number ? `Token #${o.token_number}` : ''}
                            </div>
                          )}
                          <div className="text-slate-500 flex flex-wrap justify-between gap-2">
                            <span>
                              Placed: {String(o.created_at).slice(0, 16)} · Delivery: {delivName} (
                              {shipCharge === 0 ? 'FREE' : `₹${shipCharge.toLocaleString('en-IN')}`})
                              {o.tracking_number ? ` · ${o.tracking_number}` : ''}
                            </span>
                            <span className="font-mono font-bold text-slate-900 dark:text-white">
                              ₹{Number(o.final_total || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                          {o.service_charge_notice && (
                            <div className="text-[11px] text-slate-400">{o.service_charge_notice}</div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {tab === 'subscriptions' && (
                <div className="space-y-5 text-xs">
                  <div className="space-y-2.5">
                    <div className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
                      My Subscriptions
                    </div>
                    {subscriptions.length === 0 ? (
                      <p className="text-slate-500">You have not purchased any subscriptions yet.</p>
                    ) : (
                      subscriptions.map((sub) => {
                        const badgeCls =
                          sub.displayStatus === 'active'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : sub.displayStatus === 'expired'
                              ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                              : 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
                        return (
                          <div key={sub.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                            <div className="flex flex-wrap justify-between items-center gap-2">
                              <div>
                                <div className="font-bold text-sm text-slate-900 dark:text-white">{sub.planName}</div>
                                <div className="font-mono text-[11px] text-teal-600">
                                  {sub.subscriptionCode} · Token #{sub.tokenNumber}
                                </div>
                              </div>
                              <span className={`px-2 py-0.5 rounded uppercase font-bold text-[10px] ${badgeCls}`}>
                                {sub.displayStatus}
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] text-slate-500">
                              <div>
                                Invoice: <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{sub.invoiceNumber}</span>
                              </div>
                              <div>
                                Start: <span className="font-mono">{sub.startsAt ? sub.startsAt.slice(0, 10) : 'Awaiting payment'}</span>
                              </div>
                              <div>
                                End: <span className="font-mono">{sub.endsAt ? sub.endsAt.slice(0, 10) : `${sub.periodDays} days after payment`}</span>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="font-bold uppercase tracking-wider text-[11px] text-slate-500">
                      Available Plans
                    </div>
                    {availablePlans.length === 0 ? (
                      <p className="text-slate-500">No subscription plans are currently published.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {availablePlans.map((plan) => (
                          <div key={plan.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3">
                            <div>
                              <div className="flex justify-between items-start gap-2">
                                <div className="font-bold text-sm text-slate-900 dark:text-white">{plan.name}</div>
                                <span className="font-mono font-extrabold text-teal-600 shrink-0">
                                  ₹{Number(plan.priceRupees).toLocaleString('en-IN')}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {plan.periodDays} {plan.periodDays === 1 ? 'day' : 'days'} · No auto-renewal
                              </div>
                              {plan.description && (
                                <p className="text-slate-600 dark:text-slate-300 mt-2">{plan.description}</p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                window.dispatchEvent(new CustomEvent('novo-checkout-subscription', { detail: plan }));
                                onClose();
                              }}
                              className="w-full py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                            >
                              Buy Plan
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {tab === 'addresses' && (
                <div className="space-y-4 text-xs">
                  <form onSubmit={handleAddAddr} className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border">
                    <input placeholder="Label (Home / Studio)" value={addrForm.label} onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
                    <input required placeholder="Address Line 1" value={addrForm.line1} onChange={(e) => setAddrForm({ ...addrForm, line1: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
                    <input required placeholder="City" value={addrForm.city} onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
                    <input placeholder="State / Postal" value={addrForm.state} onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
                    <button type="submit" className="sm:col-span-2 py-2 rounded-lg bg-teal-600 text-white font-bold flex items-center justify-center gap-1 cursor-pointer">
                      <Plus className="w-3.5 h-3.5" /> Add Address
                    </button>
                  </form>

                  <div className="space-y-2">
                    {addresses.map((a) => (
                      <div key={a.id} className="p-3 rounded-xl border flex justify-between items-center">
                        <div>
                          <div className="font-bold">{a.label}</div>
                          <div className="text-slate-500">{a.line1}, {a.city}, {a.state}</div>
                        </div>
                        <button type="button" onClick={() => handleDeleteAddr(a.id)} className="text-red-500 hover:text-red-600 p-1.5 cursor-pointer" aria-label={`Delete ${a.label}`}>
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'support' && (
                <div className="space-y-4 text-xs">
                  <form onSubmit={handleCreateTicket} className="space-y-2 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border">
                    <div className="grid grid-cols-2 gap-2">
                      <input required placeholder="Ticket Subject" value={ticketForm.subject} onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
                      <select value={ticketForm.category} onChange={(e) => setTicketForm({ ...ticketForm, category: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900">
                        <option value="general_inquiry">General Inquiry</option>
                        <option value="product_question">Product Question</option>
                        <option value="delivery_issue">Delivery Issue</option>
                        <option value="refund_request">Refund Request</option>
                        <option value="complaint">Complaint</option>
                      </select>
                    </div>
                    <textarea required rows={2} placeholder="Describe how our team can help..." value={ticketForm.message} onChange={(e) => setTicketForm({ ...ticketForm, message: e.target.value })} className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
                    <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">Open Support Ticket</button>
                  </form>

                  <div className="space-y-3">
                    {tickets.map((t) => (
                      <div key={t.id} className="p-3.5 rounded-xl border space-y-2">
                        <div className="flex justify-between">
                          <span className="font-mono font-bold text-teal-600">{t.ticket_number} — {t.subject}</span>
                          <span className="uppercase text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">{t.status}</span>
                        </div>
                        <div className="space-y-1.5">
                          {(t.messages || []).map((m: any) => (
                            <div key={m.id} className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/60">
                              <span className="font-bold text-teal-600">{m.sender_name}: </span>
                              <span>{m.message}</span>
                            </div>
                          ))}
                        </div>
                        <div className="flex gap-2">
                          <input
                            placeholder="Send follow-up reply..."
                            value={replyText[t.id] || ''}
                            onChange={(e) => setReplyText({ ...replyText, [t.id]: e.target.value })}
                            className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() => handleReplyTicket(t.id)}
                            className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Send className="w-3 h-3" /> Send
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
