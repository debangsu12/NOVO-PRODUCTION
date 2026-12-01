import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Clock,
  Mail,
  Phone,
  Shield,
  UserCheck,
  CheckCircle2,
  LogIn,
  LogOut,
  KeyRound,
  Activity,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  Timer,
  BellRing,
  X,
  FastForward,
  RotateCcw,
  FileText,
  ClipboardList,
  Plus,
  Pencil,
  Trash2,
  Check,
  Link2,
  Download,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { adminApi, type AdminEmployeeProfile } from '../../lib/adminApi';
import { useAdminAuth } from '../AdminAuthContext';
import { auth } from '../../lib/firebase';
import {
  connectFirebaseWorkspace,
  createDailyTask,
  deleteDailyTask,
  subscribeDailyTasks,
  updateDailyTask,
  type DailyTaskItem,
} from '../../lib/firestoreWorkspace';

interface Props {
  employee: AdminEmployeeProfile;
  onRefreshProfile: () => void;
  attendance: any;
  elapsedSeconds: number;
  overtimeSeconds?: number;
  syncedNowMs: number;
  isCheckedIn: boolean;
  isActiveShift: boolean;
  shiftProgressPct: number;
  showSixHourAlert: boolean;
  attendanceBusy: boolean;
  onAttendanceAction: (action: 'check_in' | 'check_out' | 'continue') => Promise<void>;
  isSimulatingSixHours: boolean;
  onSimulateSixHours: () => Promise<void>;
  onResetSimulation: () => void;
  shiftNotes: string;
  onShiftNotesChange: (notes: string) => void;
  alertCountdown?: number;
  onRemindLater?: () => void;
}

const SIX_HOURS_SECONDS = 6 * 3600;
const SYSTEM_ATTENDANCE_NOTES = new Set([
  'Auto check-in on workspace login',
  'Self check-in recorded',
  'Self check-out recorded',
  'Resumed shift check-in',
  'Continued shift past 6 hours',
]);

function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

function formatIsoClock(isoStr?: string | null, fallback?: string): string {
  if (isoStr) {
    const dt = new Date(isoStr);
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }
  }
  return fallback || '—';
}

export function WorkspaceProfileModule({
  employee,
  onRefreshProfile,
  attendance,
  elapsedSeconds,
  overtimeSeconds,
  syncedNowMs,
  isCheckedIn,
  isActiveShift,
  shiftProgressPct,
  showSixHourAlert,
  attendanceBusy,
  onAttendanceAction,
  isSimulatingSixHours,
  onSimulateSixHours,
  onResetSimulation,
  shiftNotes,
  onShiftNotesChange,
  alertCountdown,
  onRemindLater,
}: Props) {
  const { recentActivity, recentLogins, updateMfaLocal } = useAdminAuth();
  const activeOvertimeSeconds = overtimeSeconds ?? Math.max(0, elapsedSeconds - SIX_HOURS_SECONDS);
  const todayDateStr = String(attendance?.attendance_date || new Date(syncedNowMs).toISOString().slice(0, 10));

  const handleExportCsv = () => {
    const rows = [
      ['Novo Production Admin Shift Report'],
      ['Generated At', new Date().toISOString()],
      ['Employee Name', employee.fullName],
      ['Employee Code', employee.employeeCode],
      ['Department', employee.department],
      ['Designation', employee.designation],
      ['Shift Date', todayDateStr],
      ['Total Time Spent', formatDurationHMS(elapsedSeconds)],
      ['Overtime Duration', formatDurationHMS(activeOvertimeSeconds)],
      ['Shift Status', isActiveShift ? (Number(attendance?.shift_extended) === 1 ? 'Extended Shift' : 'Live Shift') : (isCheckedIn ? 'Checked Out' : 'Not Started')],
      ['Shift Notes', `"${(attendance?.notes || shiftNotes || 'None').replace(/"/g, '""')}"`],
      [],
      ['Daily Tasks Summary', `${dailyTasks.filter((t) => t.completed).length} / ${dailyTasks.length} Completed`],
      ['Task ID', 'Task Title', 'Completion Status', 'Task Notes'],
      ...dailyTasks.map((t) => [
        t.id,
        `"${t.title.replace(/"/g, '""')}"`,
        t.completed ? 'Completed' : 'Pending',
        `"${(t.notes || '').replace(/"/g, '""')}"`,
      ]),
    ];
    const csvContent = rows.map((e) => e.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Shift_Report_${employee.employeeCode.replace(/\s+/g, '_')}_${todayDateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportPdf = async () => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("Novo Production - Daily Shift Attendance Report", 14, 20);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Generated At: ${new Date().toLocaleString()}`, 14, 28);
    doc.text(`Employee Name: ${employee.fullName} (${employee.employeeCode})`, 14, 35);
    doc.text(`Department: ${employee.department} | Grade: ${employee.grade}`, 14, 42);
    doc.text(`Shift Date: ${todayDateStr}`, 14, 49);
    doc.text(`Total Time Spent: ${formatDurationHMS(elapsedSeconds)}`, 14, 56);
    doc.text(`Overtime Duration: ${formatDurationHMS(activeOvertimeSeconds)}`, 14, 63);
    doc.text(`Shift Status: ${isActiveShift ? (Number(attendance?.shift_extended) === 1 ? 'Extended Shift' : 'Live Shift') : (isCheckedIn ? 'Checked Out' : 'Not Started')}`, 14, 70);

    let y = 78;
    const rawShiftNote = String(attendance?.notes || shiftNotes || '').trim();
    const noteText = rawShiftNote && !SYSTEM_ATTENDANCE_NOTES.has(rawShiftNote) ? rawShiftNote : 'None recorded';
    const noteLines = doc.splitTextToSize(`Shift Notes: ${noteText}`, 180) as string[];
    doc.text(noteLines, 14, y);
    y += noteLines.length * 5.5 + 4;

    doc.setFont("helvetica", "bold");
    doc.text("Daily Tasks Summary:", 14, y);
    y += 7;
    doc.setFont("helvetica", "normal");
    if (dailyTasks.length === 0) {
      doc.text("No daily tasks recorded for this date.", 14, y);
    } else {
      dailyTasks.forEach((t, index) => {
        const titleLines = doc.splitTextToSize(`${index + 1}. [${t.completed ? 'COMPLETED' : 'PENDING'}] ${t.title}`, 180) as string[];
        if (y + titleLines.length * 5.5 > 275) {
          doc.addPage();
          y = 20;
        }
        doc.text(titleLines, 14, y);
        y += titleLines.length * 5.5 + 1;
        if (t.notes) {
          const taskNoteLines = doc.splitTextToSize(`Notes: ${t.notes}`, 174) as string[];
          if (y + taskNoteLines.length * 5.5 > 275) {
            doc.addPage();
            y = 20;
          }
          doc.text(taskNoteLines, 18, y);
          y += taskNoteLines.length * 5.5 + 2;
        } else {
          y += 2;
        }
      });
    }

    doc.save(`Shift_Report_${employee.employeeCode.replace(/\s+/g, '_')}_${todayDateStr}.pdf`);
  };
  const [mfaPreview, setMfaPreview] = useState<{ secret: string; code: string } | null>(null);
  const [mfaError, setMfaError] = useState('');
  const [busy, setBusy] = useState(false);

  // Change Password Modal & Security Section State
  const [isChangePwModalOpen, setIsChangePwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  // Firestore Daily Tasks state
  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => auth.currentUser);
  const [authReady, setAuthReady] = useState(false);
  const [dailyTasks, setDailyTasks] = useState<DailyTaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [tasksError, setTasksError] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskNotes, setNewTaskNotes] = useState('');
  const [taskBusy, setTaskBusy] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [editTaskTitle, setEditTaskTitle] = useState('');
  const [editTaskNotes, setEditTaskNotes] = useState('');

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser?.uid) {
      setDailyTasks([]);
      setTasksLoading(false);
      return;
    }

    setTasksLoading(true);
    setTasksError('');
    const unsubscribe = subscribeDailyTasks({
      userId: firebaseUser.uid,
      employeeId: employee.id,
      taskDate: todayDateStr,
      onData: (items) => {
        setDailyTasks(items);
        setTasksLoading(false);
      },
      onError: (err) => {
        setTasksError(err.message || 'Unable to load daily tasks from Firestore.');
        setTasksLoading(false);
      },
    });
    return () => unsubscribe();
  }, [authReady, firebaseUser?.uid, employee.id, todayDateStr]);

  const handleConnectFirebase = async () => {
    setTasksError('');
    setTaskBusy(true);
    try {
      await connectFirebaseWorkspace();
    } catch (err) {
      setTasksError(err instanceof Error ? err.message : 'Unable to connect Google / Firebase session.');
    } finally {
      setTaskBusy(false);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    setTasksError('');
    setTaskBusy(true);
    try {
      await createDailyTask({
        employeeId: employee.id,
        employeeCode: employee.employeeCode,
        taskDate: todayDateStr,
        title: newTaskTitle,
        notes: newTaskNotes,
      });
      setNewTaskTitle('');
      setNewTaskNotes('');
    } catch (err) {
      setTasksError(err instanceof Error ? err.message : 'Failed to create daily task.');
    } finally {
      setTaskBusy(false);
    }
  };

  const handleToggleTaskComplete = async (task: DailyTaskItem) => {
    setTasksError('');
    setTaskBusy(true);
    try {
      await updateDailyTask(task.id, { completed: !task.completed });
    } catch (err) {
      setTasksError(err instanceof Error ? err.message : 'Failed to update task status.');
    } finally {
      setTaskBusy(false);
    }
  };

  const startEditingTask = (task: DailyTaskItem) => {
    setEditingTaskId(task.id);
    setEditTaskTitle(task.title);
    setEditTaskNotes(task.notes || '');
  };

  const cancelEditingTask = () => {
    setEditingTaskId(null);
    setEditTaskTitle('');
    setEditTaskNotes('');
  };

  const handleSaveTaskEdit = async (taskId: string) => {
    if (!editTaskTitle.trim()) return;
    setTasksError('');
    setTaskBusy(true);
    try {
      await updateDailyTask(taskId, { title: editTaskTitle, notes: editTaskNotes });
      cancelEditingTask();
    } catch (err) {
      setTasksError(err instanceof Error ? err.message : 'Failed to save task changes.');
    } finally {
      setTaskBusy(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    setTasksError('');
    setTaskBusy(true);
    try {
      await deleteDailyTask(taskId);
    } catch (err) {
      setTasksError(err instanceof Error ? err.message : 'Failed to delete task.');
    } finally {
      setTaskBusy(false);
    }
  };

  const handleAttendance = async (action: 'check_in' | 'check_out' | 'continue') => {
    await onAttendanceAction(action);
  };

  const handleToggleMfa = async () => {
    setBusy(true);
    setMfaError('');
    try {
      const res = await adminApi.toggleMfa(!employee.mfaEnabled);
      if (res.mfaEnabled && res.mfaSecret && res.currentSampleCode) {
        setMfaPreview({ secret: res.mfaSecret, code: res.currentSampleCode });
      } else {
        setMfaPreview(null);
      }
      updateMfaLocal(res.mfaEnabled);
      onRefreshProfile();
    } catch (err) {
      setMfaError(err instanceof Error ? err.message : 'Unable to toggle MFA setting.');
    } finally {
      setBusy(false);
    }
  };

  const openChangePasswordModal = () => {
    setPwError('');
    setPwSuccess('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPwFields(false);
    setIsChangePwModalOpen(true);
  };

  const closeChangePasswordModal = () => {
    if (pwBusy) return;
    setIsChangePwModalOpen(false);
    setPwError('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');
    if (!currentPassword) {
      setPwError('Current Password is required for verification.');
      return;
    }
    if (newPassword.length < 8) {
      setPwError('New Password must be at least 8 characters long.');
      return;
    }
    if (newPassword === currentPassword) {
      setPwError('New Password must be different from your Current Password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New Password and Confirm Password do not match.');
      return;
    }
    setPwBusy(true);
    try {
      const res = await adminApi.changeOwnPassword(currentPassword, newPassword);
      setPwSuccess(res.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setIsChangePwModalOpen(false);
      onRefreshProfile();
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setPwBusy(false);
    }
  };

  const isActionBusy = busy || attendanceBusy;

  return (
    <div className="space-y-6">
      {/* Identity Banner Card */}
      <div className="rounded-2xl bg-[#0F172A] text-white p-6 md:p-8 border border-slate-800 shadow-lg flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <img
            src={employee.avatarUrl}
            alt={employee.fullName}
            className="w-20 h-20 rounded-2xl border-2 border-teal-400 object-cover shrink-0 shadow-lg"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-extrabold tracking-tight">{employee.fullName}</h2>
              <span className="px-2.5 py-0.5 rounded-md bg-teal-500/20 border border-teal-400/40 text-teal-300 font-mono text-xs font-bold">
                {employee.employeeCode}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono text-xs font-extrabold">
                GRADE {employee.grade}
              </span>
              <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-xs font-semibold uppercase">
                {employee.employmentStatus}
              </span>
            </div>
            <p className="text-teal-300 font-semibold text-sm mt-1">
              {employee.designation}
              {employee.designationCode ? (
                <span className="ml-2 text-xs font-mono text-slate-400">({employee.designationCode})</span>
              ) : null}
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300 mt-2.5">
              <span className="inline-flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-amber-400" />
                {employee.department}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-teal-400" />
                {employee.email}
              </span>
              {employee.contactNumber && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-teal-400" />
                  {employee.contactNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Attendance Action Box (Real-Time Live Metric) */}
        <div className="bg-slate-900/90 border border-slate-700/80 rounded-xl p-4 min-w-[280px] space-y-2.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white">
              <Clock className="w-3.5 h-3.5 text-teal-400" />
              Today's Attendance
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold uppercase font-mono ${
                isActiveShift
                  ? Number(attendance?.shift_extended) === 1
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : isCheckedIn
                    ? 'bg-slate-700 text-slate-300'
                    : 'bg-slate-800 text-slate-400'
              }`}
            >
              {isActiveShift && <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />}
              {isActiveShift
                ? Number(attendance?.shift_extended) === 1
                  ? 'Extended'
                  : 'Live Shift'
                : isCheckedIn
                  ? 'Checked Out'
                  : 'Not Started'}
            </span>
          </div>

          {/* Live Duration Display */}
          <div className="p-2.5 rounded-lg bg-[#0B1120] border border-slate-800 flex items-center justify-between gap-3">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1">
                <Timer className="w-3 h-3 text-teal-400" />
                Time Spent Today
              </div>
              <div className="text-lg font-mono font-extrabold text-white tracking-tight mt-0.5">
                {formatDurationHMS(elapsedSeconds)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400">6h Shift Goal</div>
              <div className={`text-xs font-mono font-bold ${elapsedSeconds >= SIX_HOURS_SECONDS ? 'text-amber-400' : 'text-teal-400'}`}>
                {shiftProgressPct}%
              </div>
            </div>
          </div>

          <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                elapsedSeconds >= SIX_HOURS_SECONDS ? 'bg-amber-500' : 'bg-teal-500'
              }`}
              style={{ width: `${shiftProgressPct}%` }}
            />
          </div>

          <div className="text-xs text-slate-300 space-y-1">
            <div className="flex justify-between">
              <span className="text-slate-400">Check-In:</span>
              <span className="font-mono font-bold text-teal-300">
                {isCheckedIn ? formatIsoClock(attendance?.check_in_at, attendance?.check_in) : 'Not recorded'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Check-Out:</span>
              <span className="font-mono font-bold text-amber-300">
                {attendance?.check_out_at || attendance?.check_out
                  ? formatIsoClock(attendance?.check_out_at, attendance?.check_out)
                  : isActiveShift
                    ? 'Active shift'
                    : '—'}
              </span>
            </div>
            <div className="flex justify-between text-[10px] text-slate-500 font-mono pt-0.5">
              <span>Live Clock ({new Date(syncedNowMs).toLocaleDateString()}):</span>
              <span>{new Date(syncedNowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
            </div>
          </div>

          {/* Shift Notes (Appended to Attendance Record on Leave / Check Out) */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
            <label
              htmlFor="workspace-shift-notes"
              className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-teal-400" />
              Shift Notes
            </label>
            <textarea
              id="workspace-shift-notes"
              value={shiftNotes}
              onChange={(e) => onShiftNotesChange(e.target.value)}
              maxLength={2000}
              rows={2}
              placeholder="Append end-of-shift report or highlights (saved when clicking Leave)..."
              className="w-full px-2.5 py-2 rounded-lg bg-[#0B1120] border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 outline-none focus:border-teal-500 resize-y"
            />
            {typeof attendance?.notes === 'string' &&
              attendance.notes.trim() &&
              !SYSTEM_ATTENDANCE_NOTES.has(attendance.notes.trim()) && (
                <div className="p-2 rounded-lg bg-slate-800/70 border border-slate-700/70 text-[11px] text-slate-300 space-y-0.5">
                  <div className="text-[10px] font-mono uppercase text-teal-400 font-bold">Saved Shift Notes</div>
                  <div className="whitespace-pre-wrap break-words">{attendance.notes}</div>
                </div>
              )}
          </div>

          <div className="flex gap-2 pt-0.5">
            <button
              type="button"
              disabled={isActionBusy || isActiveShift}
              onClick={() => handleAttendance('check_in')}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <LogIn className="w-3.5 h-3.5" /> {isCheckedIn && !isActiveShift ? 'Resume' : 'Check In'}
            </button>
            <button
              type="button"
              disabled={isActionBusy || !isActiveShift}
              onClick={() => handleAttendance('check_out')}
              className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-45 disabled:cursor-not-allowed text-xs font-bold text-white flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" /> Check Out
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-slate-800/80">
            <button
              type="button"
              disabled={isActionBusy}
              onClick={() => onSimulateSixHours()}
              className="flex-1 py-1.5 px-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 disabled:opacity-45 text-[11px] font-bold text-amber-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <FastForward className="w-3.5 h-3.5" />
              Try 6h Shift Alert
            </button>
            {isSimulatingSixHours && (
              <button
                type="button"
                disabled={isActionBusy}
                onClick={onResetSimulation}
                title="Reset preview back to real shift duration"
                className="py-1.5 px-2.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-[11px] font-bold text-slate-300 flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            )}
          </div>

          {/* Export Attendance Report (CSV / PDF) */}
          <div className="pt-2 border-t border-slate-800/80 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="py-1.5 px-2 rounded-lg bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-[11px] font-bold text-teal-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Export Daily Attendance & Tasks as CSV"
            >
              <Download className="w-3 h-3" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="py-1.5 px-2 rounded-lg bg-teal-500/10 hover:bg-teal-500/20 border border-teal-500/30 text-[11px] font-bold text-teal-300 flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Export Daily Attendance & Tasks as PDF"
            >
              <FileText className="w-3 h-3" />
              Export PDF
            </button>
          </div>
        </div>
      </div>

      {/* Contextual 6+ Hour Shift Completion Notification Banner */}
      {showSixHourAlert && (
        <div
          role="status"
          className="rounded-2xl bg-amber-500/10 dark:bg-amber-950/50 border border-amber-500/50 p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5 text-amber-600 dark:text-amber-400 animate-bounce" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  6+ Hours Shift Completed · {formatDurationHMS(elapsedSeconds)}
                </span>
                {alertCountdown !== undefined && (
                  <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold">
                    Auto-dismiss in {alertCountdown}s
                  </span>
                )}
              </div>
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                Your shift is end, you may leave
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Choose <strong>Leave</strong> to clock out now, <strong>Continue</strong> to extend your shift, or <strong>Remind in 15m</strong>.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onRemindLater && (
              <button
                type="button"
                onClick={onRemindLater}
                className="px-3 py-2 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer transition-colors"
                title="Snooze alert for 15 minutes"
              >
                <Clock className="w-3.5 h-3.5" />
                Remind in 15m
              </button>
            )}
            <button
              type="button"
              disabled={isActionBusy}
              onClick={() => handleAttendance('check_out')}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              Leave
            </button>
            <button
              type="button"
              disabled={isActionBusy}
              onClick={() => handleAttendance('continue')}
              className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              Continue
            </button>
          </div>
        </div>
      )}

      {/* Responsibilities + Reporting + MFA & Change Password Security */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Assigned Work Responsibilities
            </h3>
            <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-slate-900/70 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
              {employee.workResponsibilities || 'Standard departmental operations and workspace duties.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Reporting Manager</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-teal-600" />
                {employee.reportingManagerName || 'Executive Board'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Date of Joining</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-amber-500" />
                {employee.dateOfJoining}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] font-semibold text-slate-500 uppercase">Assigned Roles</div>
              <div className="text-sm font-bold text-teal-700 dark:text-teal-400 mt-1">
                {employee.roles.map((r) => r.name).join(', ')}
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2.5">
              Authorized System Permissions ({employee.isSuperAdmin ? 'Unrestricted Super Admin' : employee.permissions.length})
            </h3>
            <div className="flex flex-wrap gap-2">
              {employee.permissions.map((perm) => (
                <span
                  key={perm}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-mono bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800/60"
                >
                  <CheckCircle2 className="w-3 h-3 text-teal-600" />
                  {perm}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* MFA + Change Password Security Section */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-teal-600" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Workspace Security & MFA</h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Enable 6-digit Time-Based OTP Multi-Factor Authentication on your Employee Code login for heightened security.
          </p>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200">Two-Factor (TOTP MFA)</div>
              <div className="text-[11px] text-slate-500">{employee.mfaEnabled ? 'Active on login' : 'Currently disabled'}</div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleMfa}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                employee.mfaEnabled
                  ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-950/60 dark:text-red-300'
                  : 'bg-teal-600 text-white hover:bg-teal-700'
              }`}
            >
              {employee.mfaEnabled ? 'Disable MFA' : 'Enable MFA'}
            </button>
          </div>

          {mfaError && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400">
              {mfaError}
            </div>
          )}

          {mfaPreview && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 text-xs space-y-1">
              <div className="font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" /> MFA Secret Activated
              </div>
              <div className="font-mono text-[11px] break-all text-slate-700 dark:text-slate-300">
                Secret: {mfaPreview.secret}
              </div>
              <div className="font-mono font-bold text-sm text-teal-700 dark:text-teal-300">
                Current 6-Digit Code: {mfaPreview.code}
              </div>
            </div>
          )}

          {/* Dedicated Change Password Security Section */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-teal-600" />
                  Change Password
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  Rotate your personal credentials securely. Current password verification is required before updating the database.
                </p>
              </div>
            </div>

            {pwSuccess && (
              <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{pwSuccess}</span>
              </div>
            )}

            <button
              type="button"
              onClick={openChangePasswordModal}
              className="w-full py-2 px-3 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              Change Password
            </button>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Recent Logins</h4>
            <div className="space-y-1.5 max-h-40 overflow-y-auto">
              {recentLogins.map((l) => (
                <div key={l.id} className="text-[11px] flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                  <span className={l.status === 'success' ? 'text-emerald-600 font-bold' : 'text-red-500 font-bold'}>
                    {String(l.status).toUpperCase()}
                  </span>
                  <span className="font-mono text-slate-500">{String(l.created_at).slice(0, 16)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Change Password Modal */}
      {isChangePwModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="change-password-modal-title"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-500/10 border border-teal-500/30 flex items-center justify-center">
                  <Lock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                </div>
                <div>
                  <h3 id="change-password-modal-title" className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Change Password
                  </h3>
                  <p className="text-[11px] text-slate-500 font-mono">
                    {employee.employeeCode} · {employee.fullName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeChangePasswordModal}
                disabled={pwBusy}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleChangeOwnPassword} className="p-6 space-y-4">
              {pwError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{pwError}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="admin-current-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Current Password
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowPwFields((s) => !s)}
                    className="text-[11px] font-semibold text-teal-600 dark:text-teal-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    {showPwFields ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showPwFields ? 'Hide Passwords' : 'Show Passwords'}
                  </button>
                </div>
                <input
                  id="admin-current-password"
                  type={showPwFields ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                  autoComplete="current-password"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label htmlFor="admin-new-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  New Password
                </label>
                <input
                  id="admin-new-password"
                  type={showPwFields ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
                />
              </div>

              <div>
                <label htmlFor="admin-confirm-password" className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="admin-confirm-password"
                  type={showPwFields ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={closeChangePasswordModal}
                  disabled={pwBusy}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={pwBusy || !currentPassword || !newPassword || !confirmPassword}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  {pwBusy ? 'Updating Password...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Daily Tasks Section (Firestore Scoped by Employee ID & Current Date) */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-teal-600" />
              Daily Tasks
            </h3>
            <p className="text-xs text-slate-500 font-mono mt-0.5">
              Employee: {employee.employeeCode} ({employee.id}) · Date: {todayDateStr}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {firebaseUser && (
              <span className="px-2.5 py-1 rounded-lg bg-teal-500/10 border border-teal-500/30 text-teal-700 dark:text-teal-300 text-[11px] font-mono font-bold">
                {dailyTasks.filter((t) => t.completed).length} / {dailyTasks.length} Completed
              </span>
            )}
            {firebaseUser ? (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold">
                Firestore Synced
              </span>
            ) : (
              <button
                type="button"
                disabled={taskBusy}
                onClick={handleConnectFirebase}
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" />
                Connect Firestore Sync
              </button>
            )}
          </div>
        </div>

        {tasksError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="break-all">{tasksError}</span>
          </div>
        )}

        {!firebaseUser ? (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Sign in with Google to sync and persist your personal daily tasks and shift attendance records securely in Cloud Firestore.
            </p>
            <button
              type="button"
              disabled={taskBusy}
              onClick={handleConnectFirebase}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold shrink-0 cursor-pointer transition-colors"
            >
              Sign In to Load Daily Tasks
            </button>
          </div>
        ) : (
          <>
            <form onSubmit={handleCreateTask} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <input
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Add a daily task objective..."
                maxLength={160}
                required
                className="md:col-span-5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
              <input
                type="text"
                value={newTaskNotes}
                onChange={(e) => setNewTaskNotes(e.target.value)}
                placeholder="Optional task details or blocker note..."
                maxLength={500}
                className="md:col-span-5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 text-xs text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={taskBusy || !newTaskTitle.trim()}
                className="md:col-span-2 py-2.5 px-3.5 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Task
              </button>
            </form>

            {tasksLoading ? (
              <div className="text-xs text-slate-500 font-mono py-2">Loading daily tasks from Firestore...</div>
            ) : dailyTasks.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                No daily tasks added yet for {todayDateStr}. Create your first task above.
              </div>
            ) : (
              <div className="space-y-2">
                {dailyTasks.map((task) => {
                  const isEditing = editingTaskId === task.id;
                  return (
                    <div
                      key={task.id}
                      className={`p-3.5 rounded-xl border transition-colors ${
                        task.completed
                          ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                          : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <input
                              type="text"
                              value={editTaskTitle}
                              onChange={(e) => setEditTaskTitle(e.target.value)}
                              maxLength={160}
                              placeholder="Task title"
                              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-teal-500"
                            />
                            <input
                              type="text"
                              value={editTaskNotes}
                              onChange={(e) => setEditTaskNotes(e.target.value)}
                              maxLength={500}
                              placeholder="Task notes"
                              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs outline-none focus:border-teal-500"
                            />
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              disabled={taskBusy}
                              onClick={cancelEditingTask}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              disabled={taskBusy || !editTaskTitle.trim()}
                              onClick={() => handleSaveTaskEdit(task.id)}
                              className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <button
                              type="button"
                              disabled={taskBusy}
                              onClick={() => handleToggleTaskComplete(task)}
                              aria-label={task.completed ? 'Mark task incomplete' : 'Mark task complete'}
                              className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                task.completed
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'border-slate-300 dark:border-slate-600 hover:border-teal-500'
                              }`}
                            >
                              {task.completed && <Check className="w-3.5 h-3.5" />}
                            </button>
                            <div className="min-w-0">
                              <div
                                className={`text-sm font-semibold break-words ${
                                  task.completed
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-900 dark:text-white'
                                }`}
                              >
                                {task.title}
                              </div>
                              {task.notes && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 break-words">
                                  {task.notes}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={taskBusy}
                              onClick={() => startEditingTask(task)}
                              aria-label="Edit task"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-teal-600 hover:bg-teal-500/10 cursor-pointer transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={taskBusy}
                              onClick={() => handleDeleteTask(task.id)}
                              aria-label="Delete task"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-500/10 cursor-pointer transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* Personal Activity History */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
          <Activity className="w-4 h-4 text-teal-600" />
          My Recent Administrative Activity
        </h3>
        {recentActivity.length === 0 ? (
          <p className="text-xs text-slate-500">No administrative actions recorded yet in this workspace.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 uppercase">
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Module</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {recentActivity.map((act) => (
                  <tr key={act.id}>
                    <td className="py-2.5 pr-4 font-mono text-slate-500">{String(act.created_at).slice(0, 19)}</td>
                    <td className="py-2.5 pr-4 font-semibold text-teal-700 dark:text-teal-400">{act.module}</td>
                    <td className="py-2.5 pr-4 font-mono font-bold text-slate-800 dark:text-slate-200">{act.action}</td>
                    <td className="py-2.5 text-slate-500 font-mono">{act.target_type} {act.target_id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
