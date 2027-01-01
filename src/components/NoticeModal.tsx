import React, { useEffect, useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { storeApi, type NoticePayload } from '../lib/storeApi';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  initialNotice?: NoticePayload | null;
}

export function NoticeModal({ isOpen, onClose, initialNotice }: Props) {
  const [notice, setNotice] = useState<NoticePayload | null>(initialNotice || null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (initialNotice) {
      setNotice(initialNotice);
    }
  }, [initialNotice]);

  useEffect(() => {
    if (!isOpen || notice) return;
    setLoading(true);
    setError('');
    storeApi
      .getNotice()
      .then((res) => setNotice(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load Privacy Notice & Terms.'))
      .finally(() => setLoading(false));
  }, [isOpen, notice]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[100020] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Privacy Notice and Order Terms"
    >
      <div className="w-full max-w-2xl max-h-[88vh] rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-slate-100">
        <div className="px-5 py-4 bg-[#0F172A] text-white flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-teal-400 shrink-0" />
            <div>
              <h3 className="text-base font-bold">Privacy Notice &amp; Order Terms</h3>
              {notice && (
                <p className="text-[11px] text-slate-400">
                  Version {notice.version} · {notice.businessName}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
            aria-label="Close Terms and Privacy modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs sm:text-sm leading-relaxed">
          {loading && <div className="py-8 text-center text-slate-500">Loading privacy notice...</div>}
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-500 text-xs">
              {error}
            </div>
          )}
          {notice &&
            notice.sections.map((sec) => (
              <div
                key={sec.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                  {sec.number}. {sec.title}
                </h4>
                <p className="text-slate-600 dark:text-slate-300 text-xs sm:text-[13px]">{sec.body}</p>
                {Array.isArray(sec.bullets) && sec.bullets.length > 0 && (
                  <ul className="space-y-1 pl-4 list-disc text-slate-600 dark:text-slate-300 text-xs">
                    {sec.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
        </div>

        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0 bg-slate-50 dark:bg-slate-900/60">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
