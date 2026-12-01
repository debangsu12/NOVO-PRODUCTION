import React, { useEffect, useState } from 'react';
import { LifeBuoy, Send, MessageSquare } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canRespond: boolean;
}

export function SupportTicketsModule({ canRespond }: Props) {
  const [tickets, setTickets] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getTickets(statusFilter);
      const list = res.tickets || [];
      setTickets(list);
      if (!selectedId && list.length > 0) setSelectedId(list[0].id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load support tickets.');
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const activeTicket = tickets.find((t) => t.id === selectedId) || tickets[0] || null;

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyText.trim()) return;
    setError('');
    try {
      await adminApi.replyTicket(activeTicket.id, replyText);
      setReplyText('');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send support reply.');
    }
  };

  const handleUpdateMeta = async (patch: any) => {
    if (!activeTicket) return;
    setError('');
    try {
      await adminApi.updateTicket(activeTicket.id, patch);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update ticket metadata.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Support Tickets & Client Resolution Desk</h2>
          <p className="text-xs text-slate-500">Manage customer complaints, delivery issues, refund questions, and multi-agent threads.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['all', 'open', 'in_progress', 'waiting_customer', 'resolved', 'closed'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold uppercase cursor-pointer ${
                statusFilter === s ? 'bg-teal-600 text-white' : 'bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800'
              }`}
            >
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Ticket List */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-[620px] overflow-y-auto">
          {tickets.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              className={`w-full text-left p-4 transition-colors cursor-pointer ${
                activeTicket?.id === t.id ? 'bg-teal-50/70 dark:bg-teal-950/30 border-l-4 border-teal-600' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-mono font-bold text-teal-600">{t.ticket_number}</span>
                <span className={`px-2 py-0.5 rounded font-bold uppercase ${t.priority === 'urgent' || t.priority === 'high' ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                  {t.priority}
                </span>
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white mt-1 line-clamp-1">{t.subject}</div>
              <div className="text-[11px] text-slate-500 mt-1 flex justify-between">
                <span>{t.customer_name}</span>
                <span className="uppercase">{String(t.status).replace(/_/g, ' ')}</span>
              </div>
            </button>
          ))}
        </div>

        {/* Active Conversation */}
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 flex flex-col min-h-[460px]">
          {activeTicket ? (
            <>
              <div className="pb-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <LifeBuoy className="w-4 h-4 text-teal-600" />
                    <span className="font-mono text-xs font-bold text-teal-600">{activeTicket.ticket_number}</span>
                    <span className="text-xs text-slate-400">· {activeTicket.category.replace(/_/g, ' ')}</span>
                  </div>
                  <h3 className="text-base font-bold mt-1">{activeTicket.subject}</h3>
                  <div className="text-xs text-slate-500">
                    Client: {activeTicket.customer_name} ({activeTicket.customer_email})
                    {activeTicket.order_number ? ` · Order ${activeTicket.order_number}` : ''}
                  </div>
                </div>

                {canRespond && (
                  <div className="flex gap-2 text-xs">
                    <select
                      value={activeTicket.priority}
                      onChange={(e) => handleUpdateMeta({ priority: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold"
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="urgent">Urgent</option>
                    </select>
                    <select
                      value={activeTicket.status}
                      onChange={(e) => handleUpdateMeta({ status: e.target.value })}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold"
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="waiting_customer">Waiting Customer</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="flex-1 py-4 space-y-3 overflow-y-auto max-h-[340px]">
                {(activeTicket.messages || []).map((m: any) => (
                  <div
                    key={m.id}
                    className={`p-3.5 rounded-xl text-xs max-w-[85%] ${
                      m.sender_type === 'employee'
                        ? 'ml-auto bg-teal-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="font-bold text-[10px] opacity-80 mb-1 flex items-center gap-1">
                      <MessageSquare className="w-3 h-3" />
                      {m.sender_name} · {String(m.created_at).slice(0, 16)}
                    </div>
                    <p className="leading-relaxed">{m.message}</p>
                  </div>
                ))}
              </div>

              {canRespond && (
                <form onSubmit={handleSendReply} className="pt-3 border-t border-slate-200 dark:border-slate-800 flex gap-2">
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type an official support response to customer..."
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-xs outline-none focus:border-teal-500"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Reply
                  </button>
                </form>
              )}
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500">Select a support ticket to inspect thread.</div>
          )}
        </div>
      </div>
    </div>
  );
}
