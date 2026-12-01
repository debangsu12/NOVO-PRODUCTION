import React, { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Edit3,
  KeyRound,
  Eye,
  ShieldAlert,
  CheckCircle2,
  X,
  Clock,
  Layers,
  Plus,
  Users,
  Phone,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canManage: boolean;
  canManageRoles: boolean;
}

const GRADE_BADGE_COLORS: Record<string, string> = {
  A: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-400/50',
  B: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-400/50',
  C: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-400/50',
  D: 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/40',
};

const PAGE_SIZE = 20;

export function EmployeesModule({ canManage, canManageRoles }: Props) {
  const [subTab, setSubTab] = useState<'directory' | 'designations'>('directory');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);
  const [employees, setEmployees] = useState<any[]>([]);
  const [canViewSalary, setCanViewSalary] = useState(false);
  const [roles, setRoles] = useState<any[]>([]);
  const [designations, setDesignations] = useState<any[]>([]);
  const [grades, setGrades] = useState<any[]>([]);
  const [modalMode, setModalMode] = useState<'new' | any | null>(null);
  const [showNewDesigModal, setShowNewDesigModal] = useState(false);
  const [detailData, setDetailData] = useState<any | null>(null);
  const [resetPwEmp, setResetPwEmp] = useState<any | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetError, setResetError] = useState('');
  const [attEmp, setAttEmp] = useState<any | null>(null);
  const [attError, setAttError] = useState('');
  const [attForm, setAttForm] = useState({
    attendanceDate: new Date().toISOString().slice(0, 10),
    status: 'present',
    checkIn: '09:15',
    checkOut: '18:00',
    notes: '',
  });
  const [confirmSuspendId, setConfirmSuspendId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');

  const [form, setForm] = useState({
    employeeCode: '',
    fullName: '',
    email: '',
    designation: '',
    grade: 'D',
    designationCode: '',
    department: '',
    contactNumber: '',
    dateOfJoining: new Date().toISOString().slice(0, 10),
    reportingManagerId: '',
    workResponsibilities: '',
    salaryAmount: '60000',
    password: '',
    roleIds: [] as string[],
  });

  const [newDesigForm, setNewDesigForm] = useState({
    grade: 'E',
    gradeTitle: 'Specialists & Coordinators',
    designationName: '',
    firstDigits: '14',
    secondDigits: '055',
    defaultRoleSlug: 'admin',
  });

  const load = async () => {
    setError('');
    try {
      const [empRes, roleRes, desigRes] = await Promise.all([
        adminApi.getEmployees(),
        adminApi.getRoles(),
        adminApi.getDesignations(),
      ]);
      setEmployees(empRes.employees || []);
      setCanViewSalary(empRes.canViewSalary);
      setRoles(roleRes.roles || []);
      setDesignations(desigRes.designations || []);
      setGrades(desigRes.grades || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load employees directory.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filteredEmployees = useMemo(() => {
    if (gradeFilter === 'ALL') return employees;
    return employees.filter((e) => (e.grade || 'D') === gradeFilter);
  }, [employees, gradeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE));
  const pagedEmployees = filteredEmployees.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const designationsByGrade = useMemo(() => {
    const grouped = new Map<string, { grade: string; gradeTitle: string; firstDigits: string; items: any[] }>();
    for (const d of designations) {
      if (!grouped.has(d.grade)) {
        grouped.set(d.grade, {
          grade: d.grade,
          gradeTitle: d.gradeTitle,
          firstDigits: d.firstDigits,
          items: [],
        });
      }
      grouped.get(d.grade)!.items.push(d);
    }
    return Array.from(grouped.values());
  }, [designations]);

  const handleSelectCatalogDesignation = async (designationName: string, isNewEmployee: boolean) => {
    const match = designations.find((d) => d.designationName === designationName);
    if (!match) {
      setForm((prev) => ({ ...prev, designation: designationName }));
      return;
    }

    const matchedRole = roles.find((r) => r.slug === match.defaultRoleSlug);
    let nextCode = form.employeeCode;
    if (isNewEmployee) {
      try {
        const res = await adminApi.getNextEmployeeCode(match.firstDigits, match.secondDigits);
        nextCode = res.employeeCode;
      } catch {
        // keep current code
      }
    }

    setForm((prev) => ({
      ...prev,
      designation: match.designationName,
      grade: match.grade,
      designationCode: match.designationCode,
      employeeCode: isNewEmployee ? nextCode : prev.employeeCode,
      roleIds: isNewEmployee && matchedRole ? [matchedRole.id] : prev.roleIds,
    }));
  };

  const openNew = async () => {
    setError('');
    setModalError('');
    try {
      const defaultDesig = designations[0] || null;
      const next = await adminApi.getNextEmployeeCode(
        defaultDesig?.firstDigits || '13',
        defaultDesig?.secondDigits || '028'
      );
      const defaultRole = roles.find((r) => r.slug === defaultDesig?.defaultRoleSlug) || roles[2];
      setForm({
        employeeCode: next.employeeCode,
        fullName: '',
        email: '',
        designation: defaultDesig?.designationName || 'Department Manager',
        grade: defaultDesig?.grade || 'D',
        designationCode: defaultDesig?.designationCode || '13-028',
        department: '',
        contactNumber: '',
        dateOfJoining: new Date().toISOString().slice(0, 10),
        reportingManagerId: employees[0]?.id || '',
        workResponsibilities: '',
        salaryAmount: '60000',
        password: '',
        roleIds: defaultRole ? [defaultRole.id] : [],
      });
      setModalMode('new');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate next employee code.');
    }
  };

  const openEdit = (emp: any) => {
    setError('');
    setModalError('');
    setForm({
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      email: emp.email,
      designation: emp.designation,
      grade: emp.grade || 'D',
      designationCode: emp.designationCode || '',
      department: emp.department,
      contactNumber: emp.contactNumber || '',
      dateOfJoining: emp.dateOfJoining,
      reportingManagerId: emp.reportingManagerId || '',
      workResponsibilities: emp.workResponsibilities || '',
      salaryAmount: String(emp.salaryAmount || 0),
      password: '',
      roleIds: (emp.roles || []).map((r: any) => r.id),
    });
    setModalMode(emp);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    if (modalMode === 'new' && form.password.length < 8) {
      setModalError('Initial password must be at least 8 characters long.');
      return;
    }
    try {
      if (modalMode === 'new') {
        await adminApi.createEmployee({ ...form, salaryAmount: Number(form.salaryAmount) });
      } else {
        await adminApi.updateEmployee(modalMode.id, { ...form, salaryAmount: Number(form.salaryAmount) });
      }
      setModalMode(null);
      load();
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save employee.');
    }
  };

  const handleCreateDesignation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.createDesignation(newDesigForm);
      setShowNewDesigModal(false);
      setNewDesigForm({
        grade: 'E',
        gradeTitle: 'Specialists & Coordinators',
        designationName: '',
        firstDigits: '14',
        secondDigits: String(designations.length + 1).padStart(3, '0'),
        defaultRoleSlug: 'admin',
      });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add designation.');
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    setError('');
    try {
      await adminApi.changeEmployeeStatus(id, status);
      setConfirmSuspendId(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const openInspector = async (id: string) => {
    setError('');
    try {
      const res = await adminApi.getEmployeeDetails(id);
      setDetailData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load employee audit trail.');
    }
  };

  const toggleRole = (rid: string) => {
    setForm((prev) => ({
      ...prev,
      roleIds: prev.roleIds.includes(rid) ? prev.roleIds.filter((x) => x !== rid) : [...prev.roleIds, rid],
    }));
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            Employee Sheet, Grades & HR Governance
          </h2>
          <p className="text-xs text-slate-500">
            Manage Employee Codes, Official Grade A–D+ Designations ({designations.length} roles), RBAC, attendance, and salary access.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setSubTab('directory')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                subTab === 'directory'
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Employee Sheet ({employees.length})
            </button>
            <button
              type="button"
              onClick={() => setSubTab('designations')}
              className={`px-3 py-1.5 rounded-lg inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                subTab === 'designations'
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> Grade Matrix ({designations.length})
            </button>
          </div>

          {canManage && subTab === 'directory' && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-md cursor-pointer"
            >
              <UserPlus className="w-4 h-4" /> Onboard New Employee
            </button>
          )}
          {canManage && subTab === 'designations' && (
            <button
              type="button"
              onClick={() => {
                setError('');
                setShowNewDesigModal(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add New Grade / Designation
            </button>
          )}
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

      {subTab === 'directory' ? (
        <>
          {/* Grade Filter Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => { setGradeFilter('ALL'); setPage(1); }}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                gradeFilter === 'ALL'
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
              }`}
            >
              All Grades ({employees.length})
            </button>
            {grades.map((g) => {
              const count = employees.filter((e) => (e.grade || 'D') === g.grade).length;
              return (
                <button
                  key={g.grade}
                  type="button"
                  onClick={() => { setGradeFilter(g.grade); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    gradeFilter === g.grade
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800'
                  }`}
                >
                  Grade {g.grade} ({count})
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Sr.</th>
                    <th className="py-3 px-4">EMP.CODE & Name</th>
                    <th className="py-3 px-4">Grade</th>
                    <th className="py-3 px-4">Designation & Dept</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Assigned Role(s)</th>
                    <th className="py-3 px-4">Status</th>
                    {canViewSalary && <th className="py-3 px-4">Salary (Restricted)</th>}
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {pagedEmployees.map((e, idx) => (
                    <tr key={e.id}>
                      <td className="py-3 px-4 font-mono font-bold text-slate-500">{(page - 1) * PAGE_SIZE + idx + 1}</td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <img
                          src={e.avatarUrl}
                          alt={e.fullName}
                          className="w-9 h-9 rounded-full object-cover border border-teal-500/40 shrink-0"
                        />
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{e.fullName}</div>
                          <div className="font-mono text-[11px] text-teal-600 font-bold">{e.employeeCode}</div>
                          <div className="text-[10px] text-slate-400">{e.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border font-mono font-extrabold text-sm ${
                          GRADE_BADGE_COLORS[e.grade] || GRADE_BADGE_COLORS.D
                        }`}
                      >
                        {e.grade || 'D'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-slate-100">{e.designation}</div>
                      <div className="text-[11px] text-slate-500">
                        {e.department}
                        {e.designationCode ? ` · Code ${e.designationCode}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {e.contactNumber ? (
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3 h-3 text-teal-500" /> {e.contactNumber}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {(e.roles || []).map((r: any) => (
                        <span
                          key={r.id}
                          className="inline-block mr-1 mb-1 px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-semibold text-[10px]"
                        >
                          {r.name}
                        </span>
                      ))}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded font-bold uppercase text-[10px] ${
                          e.employmentStatus === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {e.employmentStatus}
                      </span>
                    </td>
                    {canViewSalary && (
                      <td className="py-3 px-4 font-mono font-bold text-amber-600">
                        ₹{Number(e.salaryAmount || 0).toLocaleString('en-IN')}/mo
                      </td>
                    )}
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openInspector(e.id)}
                        title="Inspect Attendance, Logins & Activity"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-teal-600 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canManage && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(e)}
                            title="Edit Profile & Roles"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => { setAttError(''); setAttEmp(e); }}
                            title="Record Attendance"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 cursor-pointer"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetError('');
                              setResetPwEmp(e);
                              setNewPassword('');
                            }}
                            title="Reset Password"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-amber-600 cursor-pointer"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </button>
                          {e.employmentStatus === 'active' ? (
                            confirmSuspendId === e.id ? (
                              <span className="inline-flex items-center gap-1 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleStatusChange(e.id, 'suspended')}
                                  className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmSuspendId(null)}
                                  className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmSuspendId(e.id)}
                                title="Suspend Employee (Preserves History)"
                                className="p-1.5 rounded-lg hover:bg-red-50 text-red-500 cursor-pointer"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                              </button>
                            )
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleStatusChange(e.id, 'active')}
                              title="Reactivate Employee"
                              className="p-1.5 rounded-lg hover:bg-emerald-50 text-emerald-600 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            {filteredEmployees.length > PAGE_SIZE && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filteredEmployees.length)} of {filteredEmployees.length} employees</span>
                <div className="flex gap-2">
                  <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Prev</button>
                  <span className="font-mono self-center">{page} / {totalPages}</span>
                  <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Next</button>
                </div>
              </div>
            )}
          </div>
        </>
      ) : (
        /* Grade & Designation Matrix View (Grades A, B, C, D + Future Grades E+) */
        <div className="space-y-5">
          {designationsByGrade.map((group) => (
            <div
              key={group.grade}
              className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span
                    className={`px-2.5 py-1 rounded-lg border font-mono font-extrabold text-xs ${
                      GRADE_BADGE_COLORS[group.grade] || GRADE_BADGE_COLORS.D
                    }`}
                  >
                    Grade {group.grade}
                  </span>
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{group.gradeTitle}</h3>
                </div>
                <div className="text-xs font-mono text-slate-500">
                  First 2 Digits: <span className="font-bold text-teal-600">{group.firstDigits}</span> · {group.items.length} designations
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-[11px] text-slate-500 uppercase border-b border-slate-100 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-5">Designation</th>
                      <th className="py-2.5 px-4">First 2 Digits</th>
                      <th className="py-2.5 px-4">Second 2 Digits</th>
                      <th className="py-2.5 px-4">Default RBAC Role</th>
                      <th className="py-2.5 px-4">Assigned Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {group.items.map((item) => {
                      const assignedCount = employees.filter(
                        (e) => e.designation.toLowerCase() === item.designationName.toLowerCase()
                      ).length;
                      return (
                        <tr key={item.id}>
                          <td className="py-2.5 px-5 font-semibold text-slate-900 dark:text-slate-100">
                            {item.designationName}
                          </td>
                          <td className="py-2.5 px-4 font-mono">{item.firstDigits}</td>
                          <td className="py-2.5 px-4 font-mono font-bold text-teal-600">{item.secondDigits}</td>
                          <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">{item.defaultRoleSlug}</td>
                          <td className="py-2.5 px-4 font-mono font-bold">
                            {assignedCount > 0 ? (
                              <span className="text-teal-600">{assignedCount} active</span>
                            ) : (
                              <span className="text-slate-400">Open</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Employee Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs max-h-[90vh] overflow-y-auto"
          >
            <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold">
                {modalMode === 'new'
                  ? 'Onboard Administrative Employee'
                  : `Edit ${modalMode.fullName} (${modalMode.employeeCode})`}
              </h3>
              <button type="button" onClick={() => setModalMode(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {modalError && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-500 font-semibold">{modalError}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Official Designation (Auto-sets Grade & Code)</label>
                <select
                  value={form.designation}
                  onChange={(e) => handleSelectCatalogDesignation(e.target.value, modalMode === 'new')}
                  className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-900 font-semibold"
                >
                  {!designations.some((d) => d.designationName === form.designation) && form.designation && (
                    <option value={form.designation}>{form.designation} (Custom)</option>
                  )}
                  {designationsByGrade.map((g) => (
                    <optgroup key={g.grade} label={`Grade ${g.grade} — ${g.gradeTitle}`}>
                      {g.items.map((d) => (
                        <option key={d.id} value={d.designationName}>
                          [{d.firstDigits}-{d.secondDigits}] {d.designationName}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Grade</label>
                  <input
                    required
                    value={form.grade}
                    onChange={(e) => setForm({ ...form, grade: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Desig. Code</label>
                  <input
                    value={form.designationCode}
                    onChange={(e) => setForm({ ...form, designationCode: e.target.value })}
                    placeholder="10-01"
                    className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Employee Code</label>
                <input
                  required
                  disabled={modalMode !== 'new'}
                  value={form.employeeCode}
                  onChange={(e) => setForm({ ...form, employeeCode: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Full Name</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Work Email</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Contact Number</label>
                <input
                  value={form.contactNumber}
                  onChange={(e) => setForm({ ...form, contactNumber: e.target.value })}
                  placeholder="+91 9000 000000"
                  className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Department</label>
                <input
                  required
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  placeholder="e.g. Executive & Studio Operations"
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Reporting Manager</label>
                <select
                  value={form.reportingManagerId}
                  onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-900"
                >
                  <option value="">None (Executive Board)</option>
                  {employees.map((mgr) => (
                    <option key={mgr.id} value={mgr.id}>
                      {mgr.fullName} ({mgr.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              {canViewSalary && (
                <div>
                  <label className="block font-semibold mb-1">Monthly Salary (INR)</label>
                  <input
                    type="number"
                    value={form.salaryAmount}
                    onChange={(e) => setForm({ ...form, salaryAmount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono"
                  />
                </div>
              )}
              {modalMode === 'new' && (
                <div>
                  <label className="block font-semibold mb-1">Initial Password (min 8 chars)</label>
                  <input
                    required
                    type="password"
                    minLength={8}
                    placeholder="Minimum 8 characters"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Assigned Work Responsibilities</label>
                <textarea
                  rows={2}
                  value={form.workResponsibilities}
                  onChange={(e) => setForm({ ...form, workResponsibilities: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-transparent"
                />
              </div>
              {(canManage || canManageRoles) && (
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1.5">Assign RBAC Roles</label>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {roles.map((r) => (
                      <label
                        key={r.id}
                        className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={form.roleIds.includes(r.id)}
                          onChange={() => toggleRole(r.id)}
                        />
                        <span className="font-semibold">{r.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalMode(null)} className="px-4 py-2 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">
                Save Employee
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Future Grade / Designation Modal */}
      {showNewDesigModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateDesignation}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs"
          >
            <div className="flex justify-between items-center pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold">Add New Grade / Designation</h3>
              <button type="button" onClick={() => setShowNewDesigModal(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Grade Letter</label>
                <input
                  required
                  value={newDesigForm.grade}
                  onChange={(e) => setNewDesigForm({ ...newDesigForm, grade: e.target.value.toUpperCase() })}
                  placeholder="E"
                  className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono font-bold uppercase"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">First 2 Digits</label>
                <input
                  required
                  value={newDesigForm.firstDigits}
                  onChange={(e) => setNewDesigForm({ ...newDesigForm, firstDigits: e.target.value })}
                  placeholder="14"
                  className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Grade Title</label>
              <input
                required
                value={newDesigForm.gradeTitle}
                onChange={(e) => setNewDesigForm({ ...newDesigForm, gradeTitle: e.target.value })}
                placeholder="Specialists & Coordinators"
                className="w-full px-3 py-2 rounded-lg border bg-transparent"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Designation Name</label>
              <input
                required
                value={newDesigForm.designationName}
                onChange={(e) => setNewDesigForm({ ...newDesigForm, designationName: e.target.value })}
                placeholder="e.g. Senior Motion Specialist"
                className="w-full px-3 py-2 rounded-lg border bg-transparent"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Second 2/3 Digits</label>
                <input
                  required
                  value={newDesigForm.secondDigits}
                  onChange={(e) => setNewDesigForm({ ...newDesigForm, secondDigits: e.target.value })}
                  placeholder="055"
                  className="w-full px-3 py-2 rounded-lg border bg-transparent font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Default RBAC Role</label>
                <select
                  value={newDesigForm.defaultRoleSlug}
                  onChange={(e) => setNewDesigForm({ ...newDesigForm, defaultRoleSlug: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-900"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.slug}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowNewDesigModal(false)} className="px-3 py-2 rounded-lg border cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">
                Save Designation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Attendance Modal */}
      {attEmp && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setAttError('');
              try {
                await adminApi.recordAttendance(attEmp.id, attForm);
                setAttEmp(null);
                load();
              } catch (err) {
                setAttError(err instanceof Error ? err.message : 'Unable to save attendance.');
              }
            }}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold">Record Attendance: {attEmp.fullName}</h3>
            {attError && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-500 font-semibold">{attError}</div>}
            <input
              type="date"
              value={attForm.attendanceDate}
              onChange={(e) => setAttForm({ ...attForm, attendanceDate: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
            <select
              value={attForm.status}
              onChange={(e) => setAttForm({ ...attForm, status: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="on_leave">On Leave</option>
              <option value="absent">Absent</option>
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Check In (09:15)"
                value={attForm.checkIn}
                onChange={(e) => setAttForm({ ...attForm, checkIn: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <input
                placeholder="Check Out (18:00)"
                value={attForm.checkOut}
                onChange={(e) => setAttForm({ ...attForm, checkOut: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAttEmp(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">
                Save Attendance
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetPwEmp && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setResetError('');
              if (newPassword.length < 8) {
                setResetError('New password must be at least 8 characters long.');
                return;
              }
              try {
                await adminApi.resetEmployeePassword(resetPwEmp.id, newPassword);
                setResetPwEmp(null);
                setNewPassword('');
              } catch (err) {
                setResetError(err instanceof Error ? err.message : 'Unable to reset password.');
              }
            }}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs"
          >
            <h3 className="text-base font-bold">Reset Password for {resetPwEmp.employeeCode}</h3>
            {resetError && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-500 font-semibold">{resetError}</div>}
            <input
              required
              minLength={8}
              type="password"
              placeholder="Minimum 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetPwEmp(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-amber-600 text-white font-bold cursor-pointer">
                Update Password
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Employee Attendance / Logins / Activity Drawer */}
      {detailData && (
        <div className="fixed inset-0 z-50 bg-black/60 flex justify-end">
          <div className="w-full max-w-xl bg-white dark:bg-[#0F172A] h-full overflow-y-auto p-6 space-y-5 border-l">
            <div className="flex justify-between items-center pb-3 border-b">
              <div>
                <h3 className="text-base font-bold">
                  {detailData.employee.full_name} ({detailData.employee.employee_code}) · Grade {detailData.employee.grade || 'D'}
                </h3>
                <p className="text-xs text-slate-500">
                  {detailData.employee.designation} · {detailData.employee.department}
                </p>
              </div>
              <button type="button" onClick={() => setDetailData(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <h4 className="font-bold uppercase text-slate-500">Attendance Logs</h4>
              {detailData.attendance.map((a: any) => (
                <div key={a.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 flex justify-between">
                  <span className="font-mono font-bold">{a.attendance_date}</span>
                  <span>
                    {a.status} ({a.check_in} - {a.check_out || 'active'})
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-xs">
              <h4 className="font-bold uppercase text-slate-500">Login History</h4>
              {detailData.loginHistory.map((l: any) => (
                <div key={l.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 flex justify-between">
                  <span className={l.status === 'success' ? 'text-emerald-600 font-bold' : 'text-red-500 font-bold'}>
                    {l.status}
                  </span>
                  <span className="font-mono text-slate-500">{String(l.created_at).slice(0, 19)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-2 text-xs">
              <h4 className="font-bold uppercase text-slate-500">Activity Audit Trail</h4>
              {detailData.activityHistory.map((act: any) => (
                <div key={act.id} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 flex justify-between">
                  <span className="font-mono font-bold text-teal-600">{act.action}</span>
                  <span className="font-mono text-slate-500">{String(act.created_at).slice(0, 19)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
