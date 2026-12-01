import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { 
  initAuth, 
  googleSignIn, 
  logout, 
  getAccessToken 
} from '../lib/firebase';
import {
  DriveFileItem,
  GmailMessageItem,
  CalendarEventItem,
  GoogleDocItem,
  FirestoreProjectItem,
  listDriveFiles,
  uploadDriveFile,
  deleteDriveFile,
  openGooglePicker,
  listGmailMessages,
  sendGmailEmail,
  listCalendarEvents,
  createCalendarEvent,
  deleteCalendarEvent,
  createGoogleDoc,
  getGoogleDoc,
  saveProjectInquiry,
  getRecentProjectInquiries,
  recordUserSession,
} from '../lib/googleServices';
import { ConfirmActionModal } from './ConfirmActionModal';
import { sanitizeUserFacingErrorMessage } from '../lib/security';
import { 
  FolderGit2, 
  Mail, 
  Calendar as CalendarIcon, 
  FileText, 
  UploadCloud, 
  Send, 
  Trash2, 
  ExternalLink, 
  Plus, 
  RefreshCw, 
  CheckCircle, 
  AlertCircle, 
  LogOut, 
  User as UserIcon, 
  Database,
  Sparkles,
  MousePointerClick,
  ShieldCheck,
  Lock,
  Key
} from 'lucide-react';

interface WorkspaceHubProps {
  onSelectDriveAssetForBooking?: (asset: { id: string; name: string; url: string }) => void;
}

export const WorkspaceHub: React.FC<WorkspaceHubProps> = ({ onSelectDriveAssetForBooking }) => {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [activeTab, setActiveTab] = useState<'drive' | 'gmail' | 'calendar' | 'docs' | 'database'>('drive');

  // Loading & Error States
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Data States
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [pickedFiles, setPickedFiles] = useState<google.picker.PickerDoc[]>([]);
  const [gmailMessages, setGmailMessages] = useState<GmailMessageItem[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [firestoreProjects, setFirestoreProjects] = useState<FirestoreProjectItem[]>([]);

  // Form States
  const [uploadFileName, setUploadFileName] = useState('Novo-Production-Brief.txt');
  const [uploadFileContent, setUploadFileContent] = useState('Production Guidelines:\n- Target Format: 9:16 Short-Form\n- Pillar: Dating Content Strategy\n- Pacing: 2.5s Micro-cuts\n- Delivery SLA: 24-48 Hours');

  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('Novo Production Project Consultation');
  const [emailBody, setEmailBody] = useState('Hi there,\n\nI am writing to discuss a media production project with Novo Production.');

  const [calSummary, setCalSummary] = useState('Novo Production: Creative Consultation');
  const [calDate, setCalDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(14, 0, 0, 0);
    return tomorrow.toISOString().slice(0, 16);
  });
  const [calDurationMinutes, setCalDurationMinutes] = useState(45);

  const [docTitle, setDocTitle] = useState('Novo Production - Viral Dating Script');
  const [selectedDocDetails, setSelectedDocDetails] = useState<GoogleDocItem | null>(null);

  // User Confirmation Dialog States (MANDATORY for mutating operations)
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel: string;
    isDestructive: boolean;
    details?: { label: string; value: string }[];
    action: () => Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    isDestructive: false,
    action: async () => {},
  });

  // Auth Listener
  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, token) => {
        setUser(authedUser);
        setAccessToken(token);
      },
      () => {
        setUser(null);
        setAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Fetch data when active tab changes and token exists
  useEffect(() => {
    if (!accessToken) return;

    const loadTabData = async () => {
      setLoading(true);
      setStatusMessage(null);
      try {
        if (activeTab === 'drive') {
          const files = await listDriveFiles(accessToken);
          setDriveFiles(files);
        } else if (activeTab === 'gmail') {
          const messages = await listGmailMessages(accessToken);
          setGmailMessages(messages);
        } else if (activeTab === 'calendar') {
          const events = await listCalendarEvents(accessToken);
          setCalendarEvents(events);
        } else if (activeTab === 'database') {
          const projects = await getRecentProjectInquiries();
          setFirestoreProjects(projects);
        }
      } catch (err: unknown) {
        setStatusMessage({ 
          type: 'error', 
          text: sanitizeUserFacingErrorMessage(err, 'Failed to fetch Workspace data. Please check your authorization or connection.') 
        });
      } finally {
        setLoading(false);
      }
    };

    loadTabData();
  }, [activeTab, accessToken]);

  // Sign in handler
  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setStatusMessage(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setAccessToken(result.accessToken);
        await recordUserSession(result.user);
        setStatusMessage({ type: 'success', text: `Welcome, ${result.user.displayName || 'Creator'}! Google Workspace connected securely.` });
      }
    } catch (err: unknown) {
      setStatusMessage({ 
        type: 'error', 
        text: sanitizeUserFacingErrorMessage(err, 'Google Sign-in failed. Please try again.') 
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Sign out handler
  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setAccessToken(null);
    setDriveFiles([]);
    setPickedFiles([]);
    setGmailMessages([]);
    setCalendarEvents([]);
    setFirestoreProjects([]);
    setStatusMessage({ type: 'info', text: 'Signed out securely. In-memory OAuth tokens purged.' });
  };

  // -------------------------------------------------------------
  // Google Picker Launcher
  // -------------------------------------------------------------
  const handleOpenPicker = () => {
    if (!accessToken) return;
    try {
      openGooglePicker({
        accessToken,
        onPick: (docs) => {
          setPickedFiles((prev) => [...docs, ...prev]);
          setStatusMessage({ 
            type: 'success', 
            text: `Selected ${docs.length} asset(s) from Google Drive via Google Picker!` 
          });
        },
        onCancel: () => {
          // cancelled
        },
      });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to open Google Picker.' });
    }
  };

  // -------------------------------------------------------------
  // Drive Upload (with Confirmation)
  // -------------------------------------------------------------
  const triggerUploadDrive = () => {
    if (!accessToken) return;
    if (!uploadFileName.trim()) {
      setStatusMessage({ type: 'error', text: 'Please specify a valid file name.' });
      return;
    }

    setConfirmModal({
      isOpen: true,
      title: 'Upload File to Google Drive?',
      message: 'This will create a new file in your personal Google Drive account with the specified content.',
      confirmLabel: 'Upload File',
      isDestructive: false,
      details: [
        { label: 'File Name', value: uploadFileName },
        { label: 'File Type', value: 'Plain Text (.txt)' },
        { label: 'Content Size', value: `${uploadFileContent.length} characters` },
      ],
      action: async () => {
        setLoading(true);
        try {
          const uploaded = await uploadDriveFile(accessToken, uploadFileName, uploadFileContent, 'text/plain');
          const refreshed = await listDriveFiles(accessToken);
          setDriveFiles(refreshed);
          setStatusMessage({ type: 'success', text: `Successfully uploaded "${uploaded.name}" to Google Drive!` });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to upload file to Google Drive.' });
        } finally {
          setLoading(false);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // -------------------------------------------------------------
  // Drive Delete (with Confirmation)
  // -------------------------------------------------------------
  const triggerDeleteDriveFile = (file: DriveFileItem) => {
    if (!accessToken) return;

    setConfirmModal({
      isOpen: true,
      title: 'Delete File from Google Drive?',
      message: `Are you sure you want to permanently delete "${file.name}" from your Google Drive? This action cannot be undone.`,
      confirmLabel: 'Delete Permanently',
      isDestructive: true,
      details: [
        { label: 'File Name', value: file.name },
        { label: 'File ID', value: file.id },
      ],
      action: async () => {
        setLoading(true);
        try {
          await deleteDriveFile(accessToken, file.id);
          setDriveFiles(prev => prev.filter(f => f.id !== file.id));
          setStatusMessage({ type: 'success', text: `Deleted "${file.name}" from Google Drive.` });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to delete file.' });
        } finally {
          setLoading(false);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // -------------------------------------------------------------
  // Gmail Send (with Confirmation)
  // -------------------------------------------------------------
  const triggerSendEmail = () => {
    if (!accessToken) return;
    if (!emailTo.trim() || !emailTo.includes('@')) {
      setStatusMessage({ type: 'error', text: 'Please provide a valid recipient email address.' });
      return;
    }

    setConfirmModal({
      isOpen: true,
      title: 'Send Email via Gmail?',
      message: 'This will dispatch an email message directly from your authenticated Gmail account.',
      confirmLabel: 'Send Email',
      isDestructive: false,
      details: [
        { label: 'From', value: user?.email || 'You' },
        { label: 'To', value: emailTo },
        { label: 'Subject', value: emailSubject },
      ],
      action: async () => {
        setLoading(true);
        try {
          await sendGmailEmail(accessToken, {
            to: emailTo,
            subject: emailSubject,
            body: emailBody,
          });
          setStatusMessage({ type: 'success', text: `Email sent to ${emailTo} via Gmail!` });
          setEmailTo('');
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to send email via Gmail.' });
        } finally {
          setLoading(false);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // -------------------------------------------------------------
  // Calendar Event Schedule (with Confirmation)
  // -------------------------------------------------------------
  const triggerCreateCalendarEvent = () => {
    if (!accessToken) return;

    const startDate = new Date(calDate);
    const endDate = new Date(startDate.getTime() + calDurationMinutes * 60000);

    setConfirmModal({
      isOpen: true,
      title: 'Schedule Google Calendar Event?',
      message: 'This will add a new production review or consultation session directly into your primary Google Calendar.',
      confirmLabel: 'Schedule Event',
      isDestructive: false,
      details: [
        { label: 'Title', value: calSummary },
        { label: 'Start Time', value: startDate.toLocaleString() },
        { label: 'Duration', value: `${calDurationMinutes} minutes` },
      ],
      action: async () => {
        setLoading(true);
        try {
          const event = await createCalendarEvent(accessToken, {
            summary: calSummary,
            description: 'Novo Production media consultation and project review session.',
            startDateTime: startDate.toISOString(),
            endDateTime: endDate.toISOString(),
          });
          const refreshed = await listCalendarEvents(accessToken);
          setCalendarEvents(refreshed);
          setStatusMessage({ type: 'success', text: `Event "${event.summary}" added to Google Calendar!` });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to create Calendar event.' });
        } finally {
          setLoading(false);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // -------------------------------------------------------------
  // Calendar Delete Event (with Confirmation)
  // -------------------------------------------------------------
  const triggerDeleteEvent = (event: CalendarEventItem) => {
    if (!accessToken) return;

    setConfirmModal({
      isOpen: true,
      title: 'Cancel & Delete Calendar Event?',
      message: `Are you sure you want to remove "${event.summary}" from your Google Calendar?`,
      confirmLabel: 'Remove Event',
      isDestructive: true,
      details: [
        { label: 'Event', value: event.summary },
        { label: 'Event ID', value: event.id },
      ],
      action: async () => {
        setLoading(true);
        try {
          await deleteCalendarEvent(accessToken, event.id);
          setCalendarEvents(prev => prev.filter(e => e.id !== event.id));
          setStatusMessage({ type: 'success', text: `Removed "${event.summary}" from Google Calendar.` });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to delete Calendar event.' });
        } finally {
          setLoading(false);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // -------------------------------------------------------------
  // Google Docs Create (with Confirmation)
  // -------------------------------------------------------------
  const triggerCreateDoc = () => {
    if (!accessToken) return;

    const initialTemplate = `NOVO PRODUCTION CREATIVE BRIEF
=====================================
Title: ${docTitle}
Lead Multimedia Specialist: Debangsu Chakraborty
Client Account: ${user?.email || 'Partner'}
Date Created: ${new Date().toLocaleDateString()}

1. CREATIVE DIRECTION & HOOK:
- First 2.5 seconds: High-tempo audio drop + kinetic visual frame punch.
- Core Retention Target: > 70% retention through second 30.

2. EDITING SPECIFICATIONS:
- Primary Pillar: Dating Concepts / High-Retention Gaming Highlight
- Aspect Ratio: 9:16 Vertical & 16:9 4K
- Color Science: DaVinci Resolve custom skin tone LUT

3. ASSET CHECKLIST:
- Raw Stream VODs / RAW Photos
- Audio Stems & SFX Library
- Voiceover Audio Track

Generated via Novo Production Google Workspace Hub.`;

    setConfirmModal({
      isOpen: true,
      title: 'Create Google Doc in Google Drive?',
      message: 'This will generate a new Google Doc with the formatted Novo Production creative brief template in your account.',
      confirmLabel: 'Create Google Doc',
      isDestructive: false,
      details: [
        { label: 'Document Title', value: docTitle },
        { label: 'Format', value: 'Google Docs' },
      ],
      action: async () => {
        setLoading(true);
        try {
          const doc = await createGoogleDoc(accessToken, docTitle, initialTemplate);
          setSelectedDocDetails(doc);
          setStatusMessage({ type: 'success', text: `Google Doc "${doc.title}" created successfully! ID: ${doc.documentId}` });
        } catch (err: any) {
          setStatusMessage({ type: 'error', text: err.message || 'Failed to create Google Doc.' });
        } finally {
          setLoading(false);
          setConfirmModal(prev => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // -------------------------------------------------------------
  // Firestore Sync: Save Synced Inquiry
  // -------------------------------------------------------------
  const handleSaveFirestoreInquiry = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const inquiryData: FirestoreProjectItem = {
        clientName: user.displayName || 'Verified Creator',
        clientEmail: user.email || 'creator@novoproduction.com',
        serviceCategory: 'video',
        serviceTitle: 'Gaming & Dating Content Sprint',
        budget: '$1,500 - $3,000 / mo',
        details: 'Project synchronized with connected Google Workspace Drive files and Google Docs briefing.',
        linkedDriveFiles: pickedFiles.map(f => ({ name: f.name, url: f.url, id: f.id })),
        googleDocId: selectedDocDetails?.documentId,
      };

      const id = await saveProjectInquiry(inquiryData);
      const updated = await getRecentProjectInquiries();
      setFirestoreProjects(updated);
      setStatusMessage({ type: 'success', text: `Project inquiry #${id.slice(0, 8)} saved to Firestore database!` });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: err.message || 'Failed to save to Firestore.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="workspace" className="py-20 bg-slate-50 dark:bg-[#090D14] border-b border-slate-200 dark:border-slate-800 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-10 gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] mb-2 bg-[#E6F4F1] px-3 py-1 rounded-full border border-[#2A8080]/20">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Google Workspace &amp; Cloud Integration</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#1A2E30] tracking-tight leading-tight">
              Production Workspace Hub
            </h2>
            <p className="text-base sm:text-lg text-[#536060] mt-3 leading-relaxed">
              Connect your Google account with permission to access <strong className="text-[#1A2E30]">Google Drive</strong>, pick footage with <strong className="text-[#1A2E30]">Google Picker</strong>, review inquiries in <strong className="text-[#1A2E30]">Gmail</strong>, schedule review sessions in <strong className="text-[#1A2E30]">Google Calendar</strong>, and generate concept briefs in <strong className="text-[#1A2E30]">Google Docs</strong>.
            </p>
          </div>

          {/* User Auth Card */}
          <div className="shrink-0">
            {!user ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                {/* Official styled Google Sign-In Button */}
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={isLoggingIn}
                  className="gsi-material-button shadow-sm hover:shadow"
                >
                  <div className="gsi-material-button-state"></div>
                  <div className="gsi-material-button-content-wrapper">
                    <div className="gsi-material-button-icon">
                      <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                        <path fill="none" d="M0 0h48v48H0z"></path>
                      </svg>
                    </div>
                    <span className="gsi-material-button-contents">
                      {isLoggingIn ? 'Connecting...' : 'Sign in with Google'}
                    </span>
                  </div>
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 bg-[#FFF5F0] p-2.5 px-4 rounded-xl border border-[#E5DCD5]">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'User'}
                    className="w-9 h-9 rounded-full border border-[#2A8080]"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#2A8080] text-white flex items-center justify-center font-bold text-sm">
                    {user.displayName?.charAt(0) || user.email?.charAt(0) || 'U'}
                  </div>
                )}
                <div className="text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#1A2E30] leading-tight">
                      {user.displayName || 'Connected User'}
                    </span>
                    {user.email === 't74270967@gmail.com' ? (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                        Admin
                      </span>
                    ) : (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900 border border-emerald-300">
                        Verified
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-[#536060] font-mono leading-tight">
                    {user.email}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="ml-2 p-1.5 text-stone-400 hover:text-stone-700 rounded-lg hover:bg-white transition-colors cursor-pointer"
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Status / Alert Banner */}
        {statusMessage && (
          <div
            className={`mb-8 p-4 rounded-xl text-xs sm:text-sm flex items-start gap-3 border animate-in fade-in duration-200 ${
              statusMessage.type === 'success'
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : statusMessage.type === 'error'
                ? 'bg-red-50 text-red-800 border-red-200'
                : 'bg-stone-50 text-stone-700 border-stone-200'
            }`}
          >
            {statusMessage.type === 'success' ? (
              <CheckCircle className="w-5 h-5 shrink-0 text-emerald-600" />
            ) : statusMessage.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            ) : (
              <Sparkles className="w-5 h-5 shrink-0 text-stone-500" />
            )}
            <div className="flex-1 leading-relaxed">{statusMessage.text}</div>
            <button
              onClick={() => setStatusMessage(null)}
              className="text-stone-400 hover:text-stone-700 text-xs font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main Workspace Interface */}
        {!user ? (
          /* Logged-Out Prompt */
          <div className="bg-[#FFF5F0] rounded-2xl p-8 sm:p-12 text-center border border-[#E5DCD5] max-w-3xl mx-auto shadow-sm">
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center mx-auto mb-4 border border-[#E5DCD5] shadow-xs text-[#2A8080]">
              <FolderGit2 className="w-8 h-8" />
            </div>
            <h3 className="font-display text-2xl font-bold text-[#1A2E30] mb-2">
              Connect Your Google Workspace
            </h3>
            <p className="text-xs sm:text-sm text-[#536060] max-w-md mx-auto mb-6 leading-relaxed">
              Sign in with your Google account to grant permission to browse files, select footage with Google Picker, check incoming inquiries in Gmail, and organize production schedules in Google Calendar.
            </p>

            <button
              type="button"
              onClick={handleSignIn}
              disabled={isLoggingIn}
              className="gsi-material-button shadow-sm hover:shadow"
            >
              <div className="gsi-material-button-state"></div>
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" style={{ display: 'block' }}>
                    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>
                    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>
                    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>
                    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>
                    <path fill="none" d="M0 0h48v48H0z"></path>
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? 'Connecting...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          </div>
        ) : (
          /* Logged-In Multi-Tool Hub */
          <div className="bg-white rounded-2xl border border-[#E5DCD5] shadow-sm overflow-hidden">
            
            {/* Tool Tabs Navigation */}
            <div className="flex border-b border-[#E5DCD5] bg-stone-50 overflow-x-auto scrollbar-none">
              <button
                type="button"
                onClick={() => setActiveTab('drive')}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'drive'
                    ? 'border-[#2A8080] text-[#2A8080] bg-white'
                    : 'border-transparent text-[#536060] hover:text-[#1A2E30]'
                }`}
              >
                <FolderGit2 className="w-4 h-4" />
                <span>Google Drive &amp; Picker</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('gmail')}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'gmail'
                    ? 'border-[#2A8080] text-[#2A8080] bg-white'
                    : 'border-transparent text-[#536060] hover:text-[#1A2E30]'
                }`}
              >
                <Mail className="w-4 h-4" />
                <span>Gmail Inquiries</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('calendar')}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'calendar'
                    ? 'border-[#2A8080] text-[#2A8080] bg-white'
                    : 'border-transparent text-[#536060] hover:text-[#1A2E30]'
                }`}
              >
                <CalendarIcon className="w-4 h-4" />
                <span>Google Calendar</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('docs')}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'docs'
                    ? 'border-[#2A8080] text-[#2A8080] bg-white'
                    : 'border-transparent text-[#536060] hover:text-[#1A2E30]'
                }`}
              >
                <FileText className="w-4 h-4" />
                <span>Google Docs Outlines</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('database')}
                className={`flex items-center gap-2 px-5 py-3.5 text-xs font-bold uppercase tracking-wider transition-colors shrink-0 cursor-pointer border-b-2 ${
                  activeTab === 'database'
                    ? 'border-[#2A8080] text-[#2A8080] bg-white'
                    : 'border-transparent text-[#536060] hover:text-[#1A2E30]'
                }`}
              >
                <Database className="w-4 h-4" />
                <span>Firestore Database Sync</span>
              </button>
            </div>

            {/* TAB CONTENT */}
            <div className="p-6 sm:p-8">
              
              {/* ------------------------------------------------------------- */}
              {/* TAB 1: GOOGLE DRIVE & GOOGLE PICKER */}
              {/* ------------------------------------------------------------- */}
              {activeTab === 'drive' && (
                <div className="space-y-8">
                  {/* Google Picker Callout */}
                  <div className="bg-gradient-to-r from-[#2A8080]/10 via-[#FFF5F0] to-[#C04020]/10 p-6 rounded-2xl border border-[#2A8080]/20 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-[#2A8080] mb-1">
                        <MousePointerClick className="w-3.5 h-3.5" />
                        <span>Google Picker API Integration</span>
                      </div>
                      <h4 className="font-display text-xl font-bold text-[#1A2E30]">
                        Pick Raw Footage, VODs, &amp; RAW Stills Directly from Drive
                      </h4>
                      <p className="text-xs text-[#536060] mt-1 max-w-xl">
                        Open the native Google Picker UI widget to select video clips, gaming highlights, and photo assets without leaving the page.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenPicker}
                      className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-white bg-[#2A8080] hover:bg-[#1f6161] rounded-lg shadow-sm hover:shadow transition-all inline-flex items-center gap-2 cursor-pointer shrink-0"
                    >
                      <MousePointerClick className="w-4 h-4" />
                      <span>Launch Google Picker</span>
                    </button>
                  </div>

                  {/* Picked Files Preview List */}
                  {pickedFiles.length > 0 && (
                    <div className="p-4 bg-stone-50 rounded-xl border border-stone-200">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-[#1A2E30]">
                          Assets Selected via Google Picker ({pickedFiles.length})
                        </span>
                        <button
                          onClick={() => setPickedFiles([])}
                          className="text-[11px] text-stone-500 hover:text-stone-800"
                        >
                          Clear Selection
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {pickedFiles.map((doc, idx) => (
                          <div key={idx} className="p-3 bg-white rounded-lg border border-stone-200 text-xs flex items-center justify-between gap-2 shadow-2xs">
                            <div className="truncate min-w-0">
                              <span className="font-semibold text-[#1A2E30] block truncate">{doc.name}</span>
                              <span className="text-[10px] text-stone-500 block truncate">{doc.mimeType}</span>
                            </div>
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 text-[#2A8080] hover:text-[#1f6161]"
                              title="Open in Drive"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Drive File Browser & Upload Grid */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                    {/* Left: Drive Files List */}
                    <div className="lg:col-span-7">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="font-display text-lg font-bold text-[#1A2E30]">
                          Recent Drive Files ({driveFiles.length})
                        </h4>
                        <button
                          onClick={async () => {
                            if (!accessToken) return;
                            setLoading(true);
                            const files = await listDriveFiles(accessToken);
                            setDriveFiles(files);
                            setLoading(false);
                          }}
                          className="text-xs text-[#2A8080] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                          <span>Refresh</span>
                        </button>
                      </div>

                      {loading && driveFiles.length === 0 ? (
                        <div className="p-8 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-stone-200">
                          Loading files from Google Drive...
                        </div>
                      ) : driveFiles.length === 0 ? (
                        <div className="p-8 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-stone-200">
                          No recent Drive files found. Upload a production brief on the right or launch Google Picker!
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                          {driveFiles.map((file) => (
                            <div
                              key={file.id}
                              className="p-3 bg-stone-50 hover:bg-stone-100 rounded-lg border border-stone-200 text-xs flex items-center justify-between gap-3 transition-colors"
                            >
                              <div className="min-w-0 flex-1 truncate">
                                <span className="font-bold text-[#1A2E30] block truncate">{file.name}</span>
                                <span className="text-[11px] text-[#536060] font-mono block">
                                  {file.mimeType.replace('application/', '').replace('vnd.google-apps.', '')}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {file.webViewLink && (
                                  <a
                                    href={file.webViewLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1.5 text-[#2A8080] hover:text-[#1f6161] hover:bg-white rounded transition-colors"
                                    title="Open file in Drive"
                                  >
                                    <ExternalLink className="w-4 h-4" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => triggerDeleteDriveFile(file)}
                                  className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-white rounded transition-colors cursor-pointer"
                                  title="Delete from Drive"
                                  aria-label={`Delete ${file.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Right: Upload Project Brief / Asset to Drive */}
                    <div className="lg:col-span-5 bg-[#FFF5F0] p-5 sm:p-6 rounded-xl border border-[#E5DCD5]">
                      <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider text-[#C04020]">
                        <UploadCloud className="w-4 h-4" />
                        <span>Upload Project File to Drive</span>
                      </div>

                      <div className="space-y-3 text-xs">
                        <div>
                          <label className="block font-semibold text-[#1A2E30] mb-1">Target File Name</label>
                          <input
                            type="text"
                            value={uploadFileName}
                            onChange={(e) => setUploadFileName(e.target.value)}
                            className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                            placeholder="e.g. project-brief.txt"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-[#1A2E30] mb-1">File Body / Production Notes</label>
                          <textarea
                            rows={5}
                            value={uploadFileContent}
                            onChange={(e) => setUploadFileContent(e.target.value)}
                            className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080] font-mono text-[11px]"
                            placeholder="Type production specifications..."
                          />
                        </div>

                        <button
                          type="button"
                          onClick={triggerUploadDrive}
                          disabled={loading}
                          className="w-full py-2.5 px-4 text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] rounded-lg transition-all shadow-xs cursor-pointer inline-flex items-center justify-center gap-2"
                        >
                          <UploadCloud className="w-4 h-4" />
                          <span>Upload To Google Drive</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* TAB 2: GMAIL COMMUNICATION */}
              {/* ------------------------------------------------------------- */}
              {activeTab === 'gmail' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Left: Inbox messages */}
                  <div className="lg:col-span-7">
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="font-display text-lg font-bold text-[#1A2E30]">
                        Recent Gmail Inbox Threads ({gmailMessages.length})
                      </h4>
                      <button
                        onClick={async () => {
                          if (!accessToken) return;
                          setLoading(true);
                          const msgs = await listGmailMessages(accessToken);
                          setGmailMessages(msgs);
                          setLoading(false);
                        }}
                        className="text-xs text-[#2A8080] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {loading && gmailMessages.length === 0 ? (
                      <div className="p-8 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-stone-200">
                        Loading messages from Gmail...
                      </div>
                    ) : gmailMessages.length === 0 ? (
                      <div className="p-8 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-stone-200">
                        No recent messages in Inbox. Compose a consultation inquiry on the right!
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                        {gmailMessages.map((msg) => (
                          <div
                            key={msg.id}
                            className="p-3.5 bg-stone-50 hover:bg-stone-100 rounded-lg border border-stone-200 text-xs transition-colors"
                          >
                            <div className="flex items-baseline justify-between gap-2 mb-1">
                              <span className="font-bold text-[#1A2E30] truncate">{msg.subject}</span>
                              <span className="text-[10px] text-stone-400 shrink-0 font-mono">{msg.date?.slice(0, 16)}</span>
                            </div>
                            <span className="text-[11px] text-[#2A8080] block truncate mb-1">
                              From: {msg.from}
                            </span>
                            <p className="text-[#536060] line-clamp-2 leading-relaxed">
                              {msg.snippet}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right: Compose & Send Email */}
                  <div className="lg:col-span-5 bg-[#FFF5F0] p-5 sm:p-6 rounded-xl border border-[#E5DCD5]">
                    <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider text-[#2A8080]">
                      <Send className="w-4 h-4" />
                      <span>Send Consultation Message via Gmail</span>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#1A2E30] mb-1">Recipient Email (To:)</label>
                        <input
                          type="email"
                          value={emailTo}
                          onChange={(e) => setEmailTo(e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                          placeholder="creator@brand.com"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#1A2E30] mb-1">Subject</label>
                        <input
                          type="text"
                          value={emailSubject}
                          onChange={(e) => setEmailSubject(e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#1A2E30] mb-1">Message Content</label>
                        <textarea
                          rows={4}
                          value={emailBody}
                          onChange={(e) => setEmailBody(e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={triggerSendEmail}
                        disabled={loading}
                        className="w-full py-2.5 px-4 text-xs font-bold uppercase tracking-wider text-white bg-[#2A8080] hover:bg-[#1f6161] rounded-lg transition-all shadow-xs cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <Send className="w-4 h-4" />
                        <span>Send Email via Gmail</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* TAB 3: GOOGLE CALENDAR PRODUCTION TIMELINE */}
              {/* ------------------------------------------------------------- */}
              {activeTab === 'calendar' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Left: Calendar Events */}
                  <div className="lg:col-span-7">
                    <div className="flex items-center justify-between mb-4">
                      <h4 className="font-display text-lg font-bold text-[#1A2E30]">
                        Upcoming Calendar Events ({calendarEvents.length})
                      </h4>
                      <button
                        onClick={async () => {
                          if (!accessToken) return;
                          setLoading(true);
                          const events = await listCalendarEvents(accessToken);
                          setCalendarEvents(events);
                          setLoading(false);
                        }}
                        className="text-xs text-[#2A8080] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span>Refresh</span>
                      </button>
                    </div>

                    {loading && calendarEvents.length === 0 ? (
                      <div className="p-8 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-stone-200">
                        Loading events from Google Calendar...
                      </div>
                    ) : calendarEvents.length === 0 ? (
                      <div className="p-8 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-stone-200">
                        No upcoming calendar events scheduled. Book a review session on the right!
                      </div>
                    ) : (
                      <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                        {calendarEvents.map((event) => (
                          <div
                            key={event.id}
                            className="p-3.5 bg-stone-50 hover:bg-stone-100 rounded-lg border border-stone-200 text-xs flex items-center justify-between gap-3 transition-colors"
                          >
                            <div className="min-w-0 flex-1 truncate">
                              <span className="font-bold text-[#1A2E30] block truncate">{event.summary}</span>
                              <span className="text-[11px] text-[#2A8080] font-mono block">
                                {event.start.dateTime 
                                  ? new Date(event.start.dateTime).toLocaleString()
                                  : event.start.date}
                              </span>
                              {event.description && (
                                <p className="text-[#536060] line-clamp-1 mt-0.5">{event.description}</p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {event.htmlLink && (
                                <a
                                  href={event.htmlLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1.5 text-[#2A8080] hover:text-[#1f6161] hover:bg-white rounded transition-colors"
                                  title="Open in Google Calendar"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => triggerDeleteEvent(event)}
                                className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-white rounded transition-colors cursor-pointer"
                                title="Cancel event"
                                aria-label={`Cancel ${event.summary}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Right: Schedule Event Form */}
                  <div className="lg:col-span-5 bg-[#FFF5F0] p-5 sm:p-6 rounded-xl border border-[#E5DCD5]">
                    <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider text-[#2A8080]">
                      <CalendarIcon className="w-4 h-4" />
                      <span>Schedule Calendar Session</span>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div>
                        <label className="block font-semibold text-[#1A2E30] mb-1">Session Title</label>
                        <input
                          type="text"
                          value={calSummary}
                          onChange={(e) => setCalSummary(e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#1A2E30] mb-1">Start Date &amp; Time</label>
                        <input
                          type="datetime-local"
                          value={calDate}
                          onChange={(e) => setCalDate(e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-[#1A2E30] mb-1">Duration (Minutes)</label>
                        <select
                          value={calDurationMinutes}
                          onChange={(e) => setCalDurationMinutes(Number(e.target.value))}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                        >
                          <option value={30}>30 Minutes (Sprint Sync)</option>
                          <option value={45}>45 Minutes (Full Review)</option>
                          <option value={60}>60 Minutes (Deep Strategy)</option>
                        </select>
                      </div>

                      <button
                        type="button"
                        onClick={triggerCreateCalendarEvent}
                        disabled={loading}
                        className="w-full py-2.5 px-4 text-xs font-bold uppercase tracking-wider text-white bg-[#2A8080] hover:bg-[#1f6161] rounded-lg transition-all shadow-xs cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <CalendarIcon className="w-4 h-4" />
                        <span>Schedule on Google Calendar</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* TAB 4: GOOGLE DOCS OUTLINES */}
              {/* ------------------------------------------------------------- */}
              {activeTab === 'docs' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  {/* Left: Google Docs Generator */}
                  <div className="lg:col-span-6 bg-[#FFF5F0] p-6 rounded-xl border border-[#E5DCD5]">
                    <div className="flex items-center gap-2 mb-3 text-xs font-bold uppercase tracking-wider text-[#C04020]">
                      <FileText className="w-4 h-4" />
                      <span>Create Creative Brief in Google Docs</span>
                    </div>

                    <div className="space-y-4 text-xs">
                      <div>
                        <label className="block font-semibold text-[#1A2E30] mb-1">Document Title</label>
                        <input
                          type="text"
                          value={docTitle}
                          onChange={(e) => setDocTitle(e.target.value)}
                          className="w-full px-3 py-2 bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080]"
                          placeholder="e.g. Viral Dating Hook Script"
                        />
                      </div>

                      <p className="text-[11px] text-[#536060] leading-relaxed">
                        Creates an official formatted Google Doc in your Google Drive with production specs, 2.5-second pacing milestones, and retention targets.
                      </p>

                      <button
                        type="button"
                        onClick={triggerCreateDoc}
                        disabled={loading}
                        className="w-full py-3 px-4 text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] rounded-lg transition-all shadow-xs cursor-pointer inline-flex items-center justify-center gap-2"
                      >
                        <Plus className="w-4 h-4" />
                        <span>Create Google Doc</span>
                      </button>
                    </div>
                  </div>

                  {/* Right: Created Document Inspector */}
                  <div className="lg:col-span-6">
                    <h4 className="font-display text-lg font-bold text-[#1A2E30] mb-3">
                      Document Inspector
                    </h4>

                    {selectedDocDetails ? (
                      <div className="p-5 bg-stone-50 rounded-xl border border-stone-200 text-xs space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-sm text-[#1A2E30]">{selectedDocDetails.title}</span>
                          <a
                            href={`https://docs.google.com/document/d/${selectedDocDetails.documentId}/edit`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#2A8080] rounded hover:bg-[#1f6161] inline-flex items-center gap-1.5"
                          >
                            <span>Open in Docs</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                        <div className="text-stone-500 font-mono text-[11px]">
                          Document ID: {selectedDocDetails.documentId}
                        </div>
                        {selectedDocDetails.bodyText && (
                          <div className="mt-3 p-3 bg-white rounded border border-stone-200 max-h-48 overflow-y-auto font-mono text-[11px] whitespace-pre-wrap text-stone-700">
                            {selectedDocDetails.bodyText}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-8 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-stone-200">
                        Create a document on the left to inspect its live Google Docs ID and preview content.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ------------------------------------------------------------- */}
              {/* TAB 5: FIRESTORE PERSISTENT DATABASE SYNC (ZERO-TRUST SECURITY) */}
              {/* ------------------------------------------------------------- */}
              {activeTab === 'database' && (
                <div className="space-y-6">
                  {/* Zero-Trust Security Scope Notification Banner */}
                  <div className="p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs bg-slate-900 text-white border-slate-700">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        {user?.email === 't74270967@gmail.com' ? (
                          <span>
                            <strong className="text-amber-300">Verified Administrator Access:</strong> Granted full query oversight across client sync pipelines under Zero-Trust ABAC.
                          </span>
                        ) : (
                          <span>
                            <strong className="text-emerald-300">Isolated Client Vault Active:</strong> ABAC security rules ensure only records bound to your UID (<span className="font-mono text-teal-300">{user?.uid.slice(0, 8)}...</span>) are accessible.
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 hidden sm:inline">
                      ABAC Gate: Enforced
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-stone-50 p-4 rounded-xl border border-stone-200">
                    <div>
                      <h4 className="font-display text-lg font-bold text-[#1A2E30]">
                        Firestore Persistent Storage
                      </h4>
                      <p className="text-xs text-[#536060]">
                        Project database records with linked Google Drive files, Google Docs, and calendar slots.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveFirestoreInquiry}
                      disabled={loading}
                      className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-white bg-[#2A8080] hover:bg-[#1f6161] rounded-lg transition-all shadow-xs cursor-pointer inline-flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Sync Current Workspace Project</span>
                    </button>
                  </div>

                  {/* Project Inquiries List */}
                  {firestoreProjects.length === 0 ? (
                    <div className="p-8 text-center text-xs text-stone-500 bg-stone-50 rounded-xl border border-stone-200">
                      No synced projects in database yet. Click "Sync Current Workspace Project" above to create a record!
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {firestoreProjects.map((item, idx) => (
                        <div key={idx} className="p-4 bg-white rounded-xl border border-stone-200 text-xs shadow-2xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sm text-[#1A2E30]">{item.serviceTitle}</span>
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold text-[10px]">
                              Active Sprint
                            </span>
                          </div>
                          <div className="text-stone-500">
                            Client: <strong className="text-[#1A2E30]">{item.clientName}</strong> ({item.clientEmail})
                          </div>
                          <div className="text-stone-500">
                            Budget: <span className="font-mono font-semibold text-[#C04020]">{item.budget}</span>
                          </div>
                          {item.linkedDriveFiles && item.linkedDriveFiles.length > 0 && (
                            <div className="pt-2 border-t border-stone-100">
                              <span className="text-[11px] font-bold text-[#2A8080] block mb-1">
                                Linked Drive Assets ({item.linkedDriveFiles.length}):
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {item.linkedDriveFiles.map((df, fidx) => (
                                  <a
                                    key={fidx}
                                    href={df.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-2 py-1 bg-stone-100 hover:bg-stone-200 rounded text-[10px] text-stone-700 inline-flex items-center gap-1"
                                  >
                                    <span>{df.name}</span>
                                    <ExternalLink className="w-3 h-3 text-[#2A8080]" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Comprehensive Security & Confidentiality Architecture Panel */}
                  <div className="mt-8 p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 border border-slate-800 text-white shadow-lg">
                    <div className="flex items-center gap-2 mb-4">
                      <Lock className="w-5 h-5 text-teal-400" />
                      <h5 className="font-display font-bold text-base text-white">
                        Novo Production Enterprise Security Architecture
                      </h5>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-teal-300">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Zero-Trust ABAC Rules</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          Cloud database writes and reads enforce mathematical attribute validation. No unauthenticated third-party or bot can read, query, or overwrite confidential briefs.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-teal-300">
                          <Key className="w-4 h-4" />
                          <span>In-Memory Token Cache</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          OAuth 2.0 access credentials remain strictly in volatile memory. Tokens are never exposed to browser localStorage or sessionStorage, neutralizing extension-based XSS attacks.
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-bold text-teal-300">
                          <Lock className="w-4 h-4" />
                          <span>Input Sanitization & TLS 1.3</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          All submitted client briefs, titles, and parameters are sanitized against script tags and buffer overflows, transmitted over encrypted TLS 1.3 channels.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            </div>
          </div>
        )}

      </div>

      {/* MANDATORY Confirmation Modal for Destructive/Mutating Operations */}
      <ConfirmActionModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmLabel={confirmModal.confirmLabel}
        isDestructive={confirmModal.isDestructive}
        details={confirmModal.details}
        isLoading={loading}
        onConfirm={confirmModal.action}
        onCancel={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
      />
    </section>
  );
};
