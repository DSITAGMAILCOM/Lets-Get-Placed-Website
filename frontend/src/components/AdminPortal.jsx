import React, { useMemo, useState } from 'react';
import { Trash2, Ban, Search } from 'lucide-react';
import { CircularProgress, StatusPill } from './ui/Primitives';

function formatTimestamp(ts) {
  if (!ts) return 'No login yet';
  return ts.replace('T', ' ').slice(0, 16);
}

export function AdminPortal({
  admin,
  admins,
  students,
  recruiters,
  jobs,
  activeTab = 'attendance',
  onToggleUserStatus,
  onToggleJobActive,
  onDeleteJob,
}) {
  const view = activeTab;
  const [directoryTab, setDirectoryTab] = useState('students'); // 'students' | 'recruiters' | 'jobs'
  const [search, setSearch] = useState('');

  const attendanceSplit = useMemo(() => {
    const all = [
      ...students.map((s) => ({
        ...s,
        engaged: Boolean(s.lastLoginAt && s.resumeVerified),
        detail: s.resumeVerified ? 'Resume Verified' : s.lastLoginAt ? 'Resume Pending' : 'No Login',
      })),
      ...recruiters.map((r) => {
        const count = jobs.filter((j) => j.recruiterId === r.id).length;
        return {
          ...r,
          engaged: Boolean(r.lastLoginAt && count > 0),
          detail: count > 0 ? `${count} JD(s) Active` : r.lastLoginAt ? 'No JD Posted' : 'No Login',
        };
      }),
    ];
    return {
      attended: all.filter((u) => u.engaged),
      notAttended: all.filter((u) => !u.engaged),
      total: all.length,
    };
  }, [students, recruiters, jobs]);

  const attendancePct = attendanceSplit.total
    ? Math.round((attendanceSplit.attended.length / attendanceSplit.total) * 100)
    : 0;
  const resumeVerifiedPct = students.length
    ? Math.round((students.filter((s) => s.resumeVerified).length / students.length) * 100)
    : 0;
  const adminCapPct = Math.round((admins.length / 2) * 100);

  const q = search.trim().toLowerCase();

  return (
    <div className="w-full px-4 py-4 sm:px-6 lg:px-8">
      {/* Compact Full-Width Admin Context Strip */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-2xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-slate-900 dark:text-white">
            Platform Governance &amp; Attendance
          </h1>
          <p className="mt-0.5 text-[14px] text-slate-500 dark:text-slate-400">
            {admin.name} • {admins.length}/2 Admin Cap Enforced
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            {students.length} Students
          </span>
          <span className="rounded-lg bg-indigo-50 px-3 py-1.5 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            {recruiters.length} Companies
          </span>
          <span className="rounded-lg bg-amber-50 px-3 py-1.5 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            {admins.length}/2 Admins
          </span>
        </div>
      </div>

      {/* VIEW 1: ATTENDANCE & CIRCULAR GAUGES */}
      {view === 'attendance' && (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-3 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex justify-center">
              <CircularProgress
                value={attendancePct}
                size={104}
                strokeWidth={8}
                label="Attendance Rate"
                sublabel={`${attendanceSplit.attended.length} of ${attendanceSplit.total} active`}
                tone="emerald"
              />
            </div>
            <div className="flex justify-center border-y border-slate-100 py-5 sm:border-x sm:border-y-0 sm:py-0 dark:border-slate-800">
              <CircularProgress
                value={resumeVerifiedPct}
                size={104}
                strokeWidth={8}
                label="Resumes Verified"
                sublabel={`${students.filter((s) => s.resumeVerified).length} of ${students.length} students`}
                tone="indigo"
              />
            </div>
            <div className="flex justify-center">
              <CircularProgress
                value={adminCapPct}
                size={104}
                strokeWidth={8}
                label="Admin Slots (2/2)"
                sublabel="3rd Admin blocked"
                tone="amber"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Who Has Come */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between pb-4">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  Attended &amp; Engaged
                </h2>
                <span className="font-mono text-sm font-semibold text-emerald-600">
                  {attendanceSplit.attended.length}
                </span>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {attendanceSplit.attended.map((u) => (
                  <div key={u.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-[15px] font-medium text-slate-900 dark:text-white">
                        {u.name}
                      </p>
                      <p className="text-[13px] text-slate-500 dark:text-slate-400">
                        {u.role} • {u.detail}
                      </p>
                    </div>
                    <span className="font-mono text-[12.5px] text-slate-500">
                      {formatTimestamp(u.lastLoginAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Right Column: Not Attended + Neon Table Distribution (balances column height) */}
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between pb-4">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Not Attended / Pending
                  </h2>
                  <span className="font-mono text-sm font-semibold text-amber-600">
                    {attendanceSplit.notAttended.length}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attendanceSplit.notAttended.map((u) => (
                    <div key={u.id} className="flex items-center justify-between py-3">
                      <div>
                        <p className="text-[15px] font-medium text-slate-900 dark:text-white">
                          {u.name}
                        </p>
                        <p className="text-[13px] text-amber-700 dark:text-amber-400">
                          {u.role} • {u.detail}
                        </p>
                      </div>
                      <span className="font-mono text-[12.5px] text-slate-500">
                        {formatTimestamp(u.lastLoginAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Neon Separate Role Tables Breakdown
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Isolated PostgreSQL tables for students, companies, and administrators.
                </p>
                <div className="mt-4 grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="font-mono text-lg font-bold text-emerald-600">{students.length}</p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      students
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="font-mono text-lg font-bold text-indigo-600">{recruiters.length}</p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      companies
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-center dark:border-slate-800 dark:bg-slate-950/60">
                    <p className="font-mono text-lg font-bold text-amber-600">{admins.length}/2</p>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      admins
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: DIRECTORY & MODERATION */}
      {view === 'directory' && (
        <div className="mt-8 space-y-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {[
                { id: 'students', label: `Students (${students.length})` },
                { id: 'recruiters', label: `Companies (${recruiters.length})` },
                { id: 'jobs', label: `Jobs (${jobs.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDirectoryTab(t.id)}
                  className={`rounded-full px-3.5 py-1.5 text-[13.5px] font-medium transition ${
                    directoryTab === t.id
                      ? 'bg-slate-900 text-white dark:bg-indigo-600'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search..."
                className="w-full rounded-full border border-slate-200 bg-white py-2 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {directoryTab === 'students' &&
              students
                .filter(
                  (s) =>
                    !q ||
                    s.name.toLowerCase().includes(q) ||
                    s.email.toLowerCase().includes(q)
                )
                .map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[15.5px] font-bold text-slate-900 dark:text-white">
                          {s.name}
                        </p>
                        <StatusPill status={s.status} />
                      </div>
                      <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                        {s.email}
                        {s.phone ? ` • ${s.phone}` : ''}
                      </p>
                      <p className="mt-1.5 text-[12.5px] font-medium text-slate-600 dark:text-slate-300">
                        CGPA {s.cgpa || '8.50'} • {s.branchCode || 'CSE'} • {s.verifiedSkills.length} skills
                      </p>
                    </div>
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                      <span className="font-mono text-xs text-slate-400">{s.anonymizedId}</span>
                      <button
                        type="button"
                        onClick={() => onToggleUserStatus('STUDENT', s.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {s.status === 'SUSPENDED' ? 'Reinstate' : 'Suspend'}
                      </button>
                    </div>
                  </div>
                ))}

            {directoryTab === 'recruiters' &&
              recruiters
                .filter(
                  (r) =>
                    !q ||
                    r.name.toLowerCase().includes(q) ||
                    (r.companyName || '').toLowerCase().includes(q)
                )
                .map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[15.5px] font-bold text-slate-900 dark:text-white">
                          {r.companyName}
                        </p>
                        <StatusPill status={r.status} />
                      </div>
                      <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-300">
                        Contact: {r.name}
                      </p>
                      <p className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
                        {r.email}
                      </p>
                    </div>
                    <div className="flex items-center justify-end border-t border-slate-100 pt-3 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => onToggleUserStatus('RECRUITER', r.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {r.status === 'SUSPENDED' ? 'Reinstate' : 'Suspend'}
                      </button>
                    </div>
                  </div>
                ))}

            {directoryTab === 'jobs' &&
              jobs
                .filter(
                  (j) =>
                    !q ||
                    j.jobRole.toLowerCase().includes(q) ||
                    j.companyName.toLowerCase().includes(q)
                )
                .map((jd) => (
                  <div
                    key={jd.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-[#E7F0FA] px-2.5 py-0.5 text-xs font-semibold text-[#0A65CC] dark:bg-indigo-950/60 dark:text-indigo-300">
                          {jd.companyName}
                        </span>
                        <StatusPill status={jd.isActive ? 'ACTIVE' : 'PAUSED'} />
                      </div>
                      <p className="mt-2 text-[15.5px] font-bold text-slate-900 dark:text-white">
                        {jd.jobRole}
                      </p>
                      <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
                        {jd.packageLpa} • {jd.location}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <span className="text-xs text-slate-400">
                        {jd.requiredSkills.length} skills
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleJobActive(jd.id)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          {jd.isActive ? 'Pause' : 'Approve'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteJob(jd.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/60 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
          </div>
        </div>
      )}
    </div>
  );
}
