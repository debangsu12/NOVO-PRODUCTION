import React, { useState } from 'react';
import {
  ShieldCheck,
  KeyRound,
  ArrowRight,
  Lock,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  BadgeCheck,
  Eye,
  EyeOff,
} from 'lucide-react';
import { adminApi, resetAdminApiCircuit, setAdminToken, type AdminLoginResponse } from '../lib/adminApi';

interface AdminLoginProps {
  onLoginSuccess: (res: AdminLoginResponse) => void;
  onExitToStore: () => void;
}

export function AdminLogin({ onLoginSuccess, onExitToStore }: AdminLoginProps) {
  const [step, setStep] = useState<'code' | 'credentials'>('code');
  const [employeeCode, setEmployeeCode] = useState('');
  const [verifiedBadge, setVerifiedBadge] = useState<{
    employeeCode: string;
    fullName: string;
    avatarUrl: string;
    designation: string;
    grade: string;
    designationCode: string;
    department: string;
    roleName: string;
    mfaEnabled: boolean;
  } | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mfaCode, setMfaCode] = useState('');
  const [requiresMfa, setRequiresMfa] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    resetAdminApiCircuit();
    try {
      const badge = await adminApi.lookupCode(employeeCode.trim().toUpperCase());
      setVerifiedBadge(badge);
      setRequiresMfa(badge.mfaEnabled);
      setStep('credentials');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify Employee Code.');
    } finally {
      setLoading(false);
    }
  };

  const handleAuthenticate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedBadge) return;
    setError('');
    setLoading(true);
    resetAdminApiCircuit();
    try {
      const res = await adminApi.login(verifiedBadge.employeeCode, password, mfaCode || undefined);
      if (res.requiresMfa) {
        setRequiresMfa(true);
        setError('Multi-Factor Authentication enabled. Enter your 6-digit verification code.');
        setLoading(false);
        return;
      }
      if (res.token && res.employee) {
        setAdminToken(res.token);
        onLoginSuccess(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D1117] text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle geometric backdrop */}
      <div className="pointer-events-none absolute inset-0 opacity-20 bg-[radial-gradient(#14B8A6_1px,transparent_1px)] [background-size:28px_28px]" />
      <div className="pointer-events-none absolute -top-40 -right-40 w-96 h-96 rounded-full bg-teal-500/15 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-40 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl" />

      {/* Top Bar */}
      <header className="relative z-10 border-b border-slate-800/80 bg-[#0F172A]/80 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center font-black text-white shadow-lg shadow-teal-600/30">
              N
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wider text-white">NOVO PRODUCTION</div>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400">
                Administrative Workspace
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitToStore}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Public Storefront</span>
          </button>
        </div>
      </header>

      {/* Main Centered Login Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="rounded-2xl bg-[#0F172A] border border-slate-800 shadow-2xl overflow-hidden">
            {/* Security Header */}
            <div className="px-7 pt-7 pb-5 border-b border-slate-800/80 bg-gradient-to-br from-slate-900 to-[#0F172A]">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-teal-500/10 border border-teal-500/30 text-teal-400 text-[11px] font-bold uppercase tracking-wider mb-3">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Restricted Staff Portal</span>
              </div>
              <h1 className="text-2xl font-bold text-white tracking-tight">
                {step === 'code' ? 'Employee Code Verification' : 'Complete Authentication'}
              </h1>
              <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                {step === 'code'
                  ? 'Enter your assigned Employee Code to identify your role, department, and security requirements.'
                  : 'Employee Code alone cannot grant access. Verify your identity with your assigned password.'}
              </p>
            </div>

            <div className="p-7">
              {error && (
                <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-2.5 text-xs text-red-300">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              {step === 'code' ? (
                <form onSubmit={handleLookup} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                      Assigned Employee Code
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-teal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={employeeCode}
                        onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
                        placeholder="Employee Code"
                        autoFocus
                        required
                        className="w-full pl-10 pr-4 py-3 rounded-xl bg-[#0D1117] border border-slate-700 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 text-sm font-mono font-bold text-white placeholder:text-slate-600 outline-none uppercase"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !employeeCode.trim()}
                    className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-600/25 transition-all cursor-pointer"
                  >
                    <span>{loading ? 'Verifying Code...' : 'Identify Employee Workspace'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>
              ) : (
                verifiedBadge && (
                  <form onSubmit={handleAuthenticate} className="space-y-4">
                    {/* Retrieved Employee Identity Card */}
                    <div className="p-3.5 rounded-xl bg-[#0D1117] border border-teal-500/30 flex items-center gap-3.5">
                      <img
                        src={verifiedBadge.avatarUrl}
                        alt={verifiedBadge.fullName}
                        className="w-12 h-12 rounded-full border-2 border-teal-500/60 object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-bold text-white truncate">{verifiedBadge.fullName}</span>
                          <BadgeCheck className="w-4 h-4 text-teal-400 shrink-0" />
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[10px] font-extrabold font-mono">
                            GRADE {verifiedBadge.grade}
                          </span>
                        </div>
                        <div className="text-xs text-teal-400 font-medium truncate">
                          {verifiedBadge.designation}
                          {verifiedBadge.designationCode ? ` (${verifiedBadge.designationCode})` : ''}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 font-mono">
                          {verifiedBadge.employeeCode} · {verifiedBadge.department}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setStep('code');
                          setPassword('');
                          setMfaCode('');
                          setError('');
                        }}
                        className="text-[11px] font-semibold text-slate-400 hover:text-white underline cursor-pointer"
                      >
                        Change
                      </button>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                        Employee Password
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-teal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your secure password"
                          autoFocus
                          required
                          className="w-full pl-10 pr-11 py-3 rounded-xl bg-[#0D1117] border border-slate-700 focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 text-sm text-white placeholder:text-slate-600 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {requiresMfa && (
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-amber-400 mb-2">
                          6-Digit MFA Verification Code
                        </label>
                        <input
                          type="text"
                          value={mfaCode}
                          onChange={(e) => setMfaCode(e.target.value)}
                          placeholder="000000"
                          maxLength={6}
                          required
                          className="w-full px-4 py-3 rounded-xl bg-[#0D1117] border border-amber-500/40 focus:border-amber-400 text-center text-lg font-mono tracking-[0.4em] text-white outline-none"
                        />
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={loading || !password}
                      className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-600/25 transition-all cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{loading ? 'Authenticating...' : 'Sign In to Admin Workspace'}</span>
                    </button>
                  </form>
                )
              )}
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 py-4 text-center text-[11px] text-slate-500 border-t border-slate-800/60">
        Backend-Enforced RBAC · Scrypt Password Hashing · Immutable Security Audit Logging
      </footer>
    </div>
  );
}
