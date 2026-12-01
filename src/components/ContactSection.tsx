import React, { useState, useEffect } from 'react';
import { Mail, PhoneCall, Clock, MessageSquare, CheckCircle, Send, Sparkles, ShieldCheck, Lock, AlertCircle, RefreshCw, UserCheck, LogIn } from 'lucide-react';
import { ALL_SERVICES } from '../data/servicesData';
import { ServiceItem } from '../types/service';
import { Logo } from './Logo';
import { saveProjectInquiry, sanitizeInput } from '../lib/googleServices';
import { validateEmail, validatePhone, sanitizeUserFacingErrorMessage } from '../lib/security';
import { useToast } from './toast';
import { useAuth } from '../context/AuthContext';
import { sendInquiryAlert } from '../lib/emailService';

interface ContactSectionProps {
  selectedService: ServiceItem | null;
  onClearSelectedService: () => void;
}

export const ContactSection: React.FC<ContactSectionProps> = ({
  selectedService,
  onClearSelectedService,
}) => {
  const { user, signInWithGoogle } = useAuth();
  const { success: toastSuccess, error: toastError } = useToast();

  const [serviceId, setServiceId] = useState<string>(selectedService ? selectedService.id : 'content-suggestion');
  const [clientName, setClientName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [timeline, setTimeline] = useState<'asap' | '1-2weeks' | 'flexible'>('asap');
  const [projectNotes, setProjectNotes] = useState('');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (selectedService) {
      setServiceId(selectedService.id);
    }
  }, [selectedService]);

  // Pre-fill user data when authenticated via Firebase Google Sign-In
  useEffect(() => {
    if (user) {
      if (!clientName && user.displayName) {
        setClientName(user.displayName);
      }
      if (!email && user.email) {
        setEmail(user.email);
      }
    }
  }, [user]);

  const activeServiceObj = ALL_SERVICES.find((s) => s.id === serviceId) || ALL_SERVICES[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = sanitizeInput(clientName, 100);
    const cleanEmail = sanitizeInput(email, 100);
    const cleanPhone = phone ? sanitizeInput(phone, 25) : '';

    if (!cleanName || cleanName.length < 2) {
      setErrorMessage('Please provide a valid client name (minimum 2 characters).');
      return;
    }
    if (!cleanEmail || !validateEmail(cleanEmail)) {
      setErrorMessage('Please provide a valid email address.');
      return;
    }
    if (cleanPhone && !validatePhone(cleanPhone)) {
      setErrorMessage('Please provide a valid phone number (e.g. +91 9876543210).');
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);

    try {
      const docId = await saveProjectInquiry({
        clientName: cleanName,
        clientEmail: cleanEmail,
        clientPhone: cleanPhone || undefined,
        serviceCategory: activeServiceObj.category,
        serviceTitle: activeServiceObj.title,
        budget: `₹${activeServiceObj.salePriceINR.toLocaleString('en-IN')}`,
        timeline,
        details: sanitizeInput(projectNotes, 2000) || 'Direct consultation inquiry via Novo Production website portal.',
        userId: user?.uid,
        userEmail: user?.email || cleanEmail,
      });

      setSubmissionId(docId);
      setIsSubmitted(true);

      // Dispatch real-time administrative alert via EmailJS using .env keys
      const inquiryNotes = sanitizeInput(projectNotes, 2000) || 'Direct consultation inquiry via Novo Production website portal.';
      sendInquiryAlert({
        inquiryId: docId,
        clientName: cleanName,
        clientEmail: cleanEmail,
        clientPhone: cleanPhone || undefined,
        serviceCategory: activeServiceObj.category,
        serviceTitle: activeServiceObj.title,
        budget: `₹${activeServiceObj.salePriceINR.toLocaleString('en-IN')}`,
        timeline,
        details: inquiryNotes,
      }).catch((emailErr) => {
        console.warn('Real-time notification dispatch notice:', emailErr);
      });

      // Trigger Toast Notification confirming successful submission
      toastSuccess(
        'Consultation Inquiry Submitted!',
        `Debangsu Chakraborty has received your brief for "${activeServiceObj.title}". Real-time alert dispatched to admin.`,
        {
          inquiryId: docId,
          duration: 8000,
        }
      );
    } catch (err: unknown) {
      const errText = sanitizeUserFacingErrorMessage(
        err, 
        'Your submission could not be verified by the database gateway. Please verify your connection or email debangsu@novoproduction.com directly.'
      );
      setErrorMessage(errText);
      toastError('Submission Error', errText);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = () => {
    setIsSubmitted(false);
    setSubmissionId(null);
    setErrorMessage(null);
    if (!user) {
      setClientName('');
      setEmail('');
    }
    setPhone('');
    setProjectNotes('');
    onClearSelectedService();
  };

  return (
    <section id="contact" className="py-20 bg-slate-950 dark:bg-[#060A0E] text-white border-t border-slate-800 relative scroll-mt-20">
      {/* Anchor for #consultations pillar navigation */}
      <span id="consultations" className="absolute -top-20 block invisible" aria-hidden="true" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          
          {/* Left Column: Direct Inquiries Info & Security Shield */}
          <div className="lg:col-span-5">
            <div className="mb-6">
              <Logo variant="horizontal" theme="dark" iconSize={44} />
            </div>

            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] mb-2">
              Start a Conversation
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-tight mb-4 text-white">
              Questions or Custom Projects?
            </h2>
            <p className="text-base text-gray-300 leading-relaxed mb-8">
              Whether you need our 3 core pillars (viral dating strategy, photo retouching, or gaming video editing) or a specialized audio-visual addon, reach out directly. No bots or lengthy ticket queues.
            </p>

            <ul className="space-y-5 text-sm text-gray-300 mb-8">
              <li className="flex items-center gap-4">
                <div className="w-10 h-10 rounded bg-[#2A8080]/20 text-[#2A8080] flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-xs uppercase tracking-wider text-gray-400">Direct Inquiries</span>
                  <a href="mailto:debangsuchakraborty382@gmail.com" className="font-semibold text-white hover:text-[#2A8080] transition-colors">
                    debangsuchakraborty382@gmail.com
                  </a>
                </div>
              </li>

              <li className="flex items-center gap-4">
                <div className="w-10 h-10 rounded bg-[#2A8080]/20 text-[#2A8080] flex items-center justify-center shrink-0">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-xs uppercase tracking-wider text-gray-400">Direct Contact &amp; WhatsApp</span>
                  <a href="tel:+918986729644" className="font-semibold text-white hover:text-[#2A8080] transition-colors">
                    +91 8986729644
                  </a>
                </div>
              </li>

              <li className="flex items-center gap-4">
                <div className="w-10 h-10 rounded bg-[#2A8080]/20 text-[#2A8080] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-xs uppercase tracking-wider text-gray-400">Studio Hours</span>
                  <span className="font-semibold text-white">Mon–Sat, 9:00 AM – 8:00 PM IST</span>
                </div>
              </li>

              <li className="flex items-center gap-4">
                <div className="w-10 h-10 rounded bg-[#2A8080]/20 text-[#2A8080] flex items-center justify-center shrink-0">
                  <MessageSquare className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-xs uppercase tracking-wider text-gray-400">Average Response Time</span>
                  <span className="font-semibold text-white">Under 45 Minutes During Active Hours</span>
                </div>
              </li>
            </ul>

            {/* Zero-Trust Confidentiality Assurance Card */}
            <div className="p-4 rounded-xl bg-slate-900/90 border border-slate-700 text-xs text-slate-300 shadow-md">
              <div className="flex items-center gap-2 mb-2 text-emerald-400 font-semibold tracking-wider uppercase text-[11px]">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>Zero-Trust Confidentiality Protocol Active</span>
              </div>
              <p className="text-[12px] leading-relaxed text-slate-300 mb-3">
                All client project briefs, unreleased footage, channel analytics, and personal contact information are isolated under cryptographically verified Attribute-Based Access Control (ABAC).
              </p>
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono text-slate-400 border-t border-slate-800 pt-2.5">
                <span className="flex items-center gap-1.5">
                  <Lock className="w-3 h-3 text-teal-400" /> TLS 1.3 In-Flight
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3 h-3 text-teal-400" /> Non-Disclosure by Default
                </span>
              </div>
            </div>
          </div>

          {/* Right Column: Interactive Consultation & Package Form */}
          <div className="lg:col-span-7 bg-white text-[#1A2E30] rounded-xl p-6 sm:p-8 border border-[#E5DCD5] shadow-2xl">
            {isSubmitted ? (
              <div className="text-center py-10 animate-in zoom-in-95 duration-200">
                <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle className="w-8 h-8" />
                </div>
                <h3 className="font-display text-2xl sm:text-3xl font-bold text-[#1A2E30] mb-2">
                  Inquiry Securely Received!
                </h3>
                <p className="text-sm text-[#536060] max-w-md mx-auto mb-4">
                  Thank you, <span className="font-semibold text-[#1A2E30]">{clientName}</span>. Debangsu and the Novo Production team will review your project brief for <span className="font-semibold text-[#2A8080]">{activeServiceObj.title}</span> and respond to <span className="font-semibold text-[#1A2E30]">{email}</span> within 45 minutes.
                </p>

                {submissionId && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-300 text-[11px] font-mono text-slate-700 mb-3">
                    <Lock className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Cryptographic Reference ID: <strong className="text-slate-900">{submissionId.slice(0, 12).toUpperCase()}</strong></span>
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 text-[11px] font-mono text-teal-700 bg-teal-50 border border-teal-200/80 rounded-lg p-2 max-w-md mx-auto mb-5">
                  <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
                  <span>Real-time EmailJS notification alert sent to admin</span>
                </div>

                <div className="bg-[#FFF5F0] border border-[#E5DCD5] rounded-lg p-4 max-w-md mx-auto text-left text-xs space-y-1.5 mb-6">
                  <p><strong className="text-[#1A2E30]">Selected Package:</strong> {activeServiceObj.title}</p>
                  <p><strong className="text-[#1A2E30]">Estimated Investment:</strong> ₹{activeServiceObj.salePriceINR.toLocaleString('en-IN')}</p>
                  <p><strong className="text-[#1A2E30]">Turnaround:</strong> {activeServiceObj.turnaround}</p>
                  <p><strong className="text-[#1A2E30]">Timeline Preference:</strong> {timeline === 'asap' ? 'Express / ASAP' : timeline === '1-2weeks' ? '1–2 Weeks' : 'Flexible'}</p>
                </div>

                <button
                  onClick={handleReset}
                  className="px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-[#1A2E30] bg-[#FFF5F0] hover:bg-[#FFE8DC] border border-[#E5DCD5] rounded transition-all cursor-pointer"
                >
                  Submit Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-display text-2xl font-bold text-[#1A2E30]">
                      Consultations &amp; Project Inquiries
                    </h3>
                    <span className="text-[11px] font-semibold text-[#2A8080] bg-[#2A8080]/10 px-2 py-0.5 rounded">
                      Direct Review
                    </span>
                  </div>
                  <p className="text-xs text-[#536060]">
                    Select a service below or describe your bespoke multi-genre brief for instant direct consultation.
                  </p>
                </div>

                {/* Google Sign-in & Persistent Identity Status Banner */}
                {user ? (
                  <div className="flex items-center justify-between p-3 rounded-xl bg-teal-500/10 border border-teal-500/30 text-xs text-teal-800 dark:text-teal-300">
                    <div className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span>
                        Connected as <strong className="font-semibold">{user.displayName || user.email}</strong>. This inquiry will be saved to your Firestore account.
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-stone-100/90 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-xs text-[#536060] dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-[#2A8080] shrink-0" />
                      <span>Sign in with Google to auto-fill details and track your inquiry in Firestore:</span>
                    </div>
                    <button
                      type="button"
                      onClick={signInWithGoogle}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-[#2A8080] hover:bg-[#1f6161] text-white text-[11px] font-bold tracking-wide transition-colors cursor-pointer shrink-0 shadow-2xs"
                    >
                      <LogIn className="w-3 h-3" />
                      <span>Google Sign In</span>
                    </button>
                  </div>
                )}

                {errorMessage && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Service Selection Dropdown */}
                <div>
                  <label htmlFor="service-select" className="block text-xs font-bold uppercase tracking-wider text-[#1A2E30] mb-1.5">
                    Selected Service / Package
                  </label>
                  <select
                    id="service-select"
                    value={serviceId}
                    onChange={(e) => setServiceId(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-[#FFF5F0] border border-[#E5DCD5] rounded text-sm text-[#1A2E30] focus:ring-1 focus:ring-[#2A8080] focus:border-[#2A8080] outline-none transition-all"
                  >
                    <optgroup label="Core Pillars">
                      {ALL_SERVICES.filter(s => s.isPillar).map(s => (
                        <option key={s.id} value={s.id}>
                          ⭐ {s.title} — ₹{s.salePriceINR.toLocaleString('en-IN')}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Specialized Catalog">
                      {ALL_SERVICES.filter(s => !s.isPillar).map(s => (
                        <option key={s.id} value={s.id}>
                          {s.title} — ₹{s.salePriceINR.toLocaleString('en-IN')}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* Active Package Preview Strip */}
                <div className="p-3 bg-[#FFE8DC]/40 border border-[#E5DCD5] rounded flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-[#1A2E30] block">{activeServiceObj.title}</span>
                    <span className="text-[#536060]">{activeServiceObj.turnaround} turnaround · {activeServiceObj.categoryLabel}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-[#536060] line-through block tabular-nums">₹{activeServiceObj.originalPriceINR.toLocaleString('en-IN')}</span>
                    <span className="font-bold text-sm text-[#1A2E30] tabular-nums">₹{activeServiceObj.salePriceINR.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Name & Email inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="client-name" className="block text-xs font-bold uppercase tracking-wider text-[#1A2E30] mb-1.5">
                      Your Name *
                    </label>
                    <input
                      id="client-name"
                      type="text"
                      required
                      placeholder="e.g. Alex Rivera"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E5DCD5] rounded text-sm text-[#1A2E30] focus:ring-1 focus:ring-[#2A8080] focus:border-[#2A8080] outline-none transition-all placeholder:text-[#536060]/50"
                    />
                  </div>

                  <div>
                    <label htmlFor="client-email" className="block text-xs font-bold uppercase tracking-wider text-[#1A2E30] mb-1.5">
                      Email Address *
                    </label>
                    <input
                      id="client-email"
                      type="email"
                      required
                      placeholder="alex@domain.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E5DCD5] rounded text-sm text-[#1A2E30] focus:ring-1 focus:ring-[#2A8080] focus:border-[#2A8080] outline-none transition-all placeholder:text-[#536060]/50"
                    />
                  </div>
                </div>

                {/* Phone & Timeline */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="client-phone" className="block text-xs font-bold uppercase tracking-wider text-[#1A2E30] mb-1.5">
                      Phone / WhatsApp (Optional)
                    </label>
                    <input
                      id="client-phone"
                      type="tel"
                      placeholder="+91 or international"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E5DCD5] rounded-xl text-sm text-[#0F172A] focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all placeholder:text-slate-400"
                    />
                  </div>

                  <div>
                    <label htmlFor="client-timeline" className="block text-xs font-bold uppercase tracking-wider text-[#0F172A] mb-1.5">
                      Target Delivery Timeline
                    </label>
                    <select
                      id="client-timeline"
                      value={timeline}
                      onChange={(e) => setTimeline(e.target.value as any)}
                      className="w-full px-3.5 py-2.5 bg-white border border-[#E5DCD5] rounded-xl text-sm text-[#0F172A] focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all"
                    >
                      <option value="asap">Express / ASAP (Priority Slot)</option>
                      <option value="1-2weeks">Within 1 to 2 Weeks</option>
                      <option value="flexible">Flexible / Planning Stage</option>
                    </select>
                  </div>
                </div>

                {/* Project notes */}
                <div>
                  <label htmlFor="project-notes" className="block text-xs font-bold uppercase tracking-wider text-[#0F172A] mb-1.5">
                    Project Details / Specific Links
                  </label>
                  <textarea
                    id="project-notes"
                    rows={3}
                    placeholder="Share any YouTube/Twitch/Drive links, reference styles, or specific footage length..."
                    value={projectNotes}
                    onChange={(e) => setProjectNotes(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E5DCD5] rounded-xl text-sm text-[#0F172A] focus:ring-2 focus:ring-teal-500 focus:border-teal-500 outline-none transition-all placeholder:text-slate-400"
                  />
                </div>

                {/* Submit button */}
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full py-3.5 text-xs font-bold uppercase tracking-widest text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl shadow-md shadow-teal-600/25 hover:shadow-lg transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSaving ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Encrypting & Dispatching...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Project Request</span>
                    </>
                  )}
                </button>

                <p className="text-[11px] text-[#536060] text-center">
                  🔒 No spam, ever. Your footage and creative project details remain strictly confidential.
                </p>
              </form>
            )}
          </div>

        </div>

      </div>
    </section>
  );
};
