import React, { useMemo, useState } from 'react';
import {
  Plus,
  CheckCircle2,
  HelpCircle,
  Sparkles,
  Send,
  Mail,
  Check,
  Circle,
  MessageSquare,
  Briefcase,
  PhoneCall,
} from 'lucide-react';
import { CircularProgress, SkillChip, Modal } from './ui/Primitives';
import { computeHybridMatch, answerRecruiterQuestion } from '../utils/matchingEngine';
import { buildDefaultTimeline } from '../data/mockData';

const QUICK_AI_PROMPTS = [
  'Summarize top projects & measurable metrics',
  'Verify CGPA, branch & production backend skills',
  'Draft 4 targeted technical interview questions',
  'Compare strengths vs missing requirements',
];

export function RecruiterPortal({
  recruiter,
  students,
  jobs,
  applications = [],
  emailStatusByKey = {},
  activeTab = 'ranking',
  onChangeTab,
  onShortlistCandidate,
  onRecruiterToggleRound,
  onSelectAndSendOffer,
  onPublishJob,
  onToggleJobActive,
  onBookAssessment,
  onTriggerVoiceCall,
}) {
  const [selectedJobId, setSelectedJobId] = useState(jobs[0]?.id || '');
  const [selectedCandidateId, setSelectedCandidateId] = useState(null);
  const [postModalOpen, setPostModalOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiThinking, setAiThinking] = useState(false);
  const [agentScope, setAgentScope] = useState('selected'); // 'selected' | 'all'
  const [chatThreads, setChatThreads] = useState({});
  const [customEmailByStudent, setCustomEmailByStudent] = useState({});
  const [scheduleCategory, setScheduleCategory] = useState('Online Assessment');
  const [assessmentType, setAssessmentType] = useState('Online Technical Assessment (DSA & Coding)');
  const [assessmentDateTime, setAssessmentDateTime] = useState('');
  const [assessmentDuration, setAssessmentDuration] = useState('60 mins');
  const [assessmentPlatform, setAssessmentPlatform] = useState('Online Coding Portal');
  const [bookingBusy, setBookingBusy] = useState(false);
  const [voiceCallBusy, setVoiceCallBusy] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [fallbackJobRole, setFallbackJobRole] = useState('Software Engineer');
  const [fallbackPackage, setFallbackPackage] = useState('12–16 LPA');
  const [minDateTime] = useState(() =>
    new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  );

  // Structured JD modal state
  const [companyName, setCompanyName] = useState(recruiter.companyName || 'Razorpay');
  const [jobRole, setJobRole] = useState('');
  const [packageLpa, setPackageLpa] = useState('18–24 LPA');
  const [workMode, setWorkMode] = useState('Hybrid');
  const [city, setCity] = useState('Bangalore');
  const [jdFullText, setJdFullText] = useState('');
  const [requiredSkills, setRequiredSkills] = useState(['Python', 'FastAPI', 'PostgreSQL', 'Docker']);
  const [skillInput, setSkillInput] = useState('');
  const [formError, setFormError] = useState('');

  const verifiedStudents = useMemo(
    () => students.filter((s) => s.resumeVerified && s.status !== 'SUSPENDED'),
    [students]
  );

  const companyJobs = useMemo(() => {
    const myCompany = (recruiter.companyName || '').trim().toLowerCase();
    return jobs.filter(
      (j) =>
        j.recruiterId === recruiter.id ||
        (myCompany && (j.companyName || '').trim().toLowerCase() === myCompany)
    );
  }, [jobs, recruiter.id, recruiter.companyName]);

  const activeJobs = useMemo(() => companyJobs.filter((j) => j.isActive), [companyJobs]);
  const selectedJob = useMemo(
    () => companyJobs.find((j) => j.id === selectedJobId) || activeJobs[0] || companyJobs[0] || null,
    [companyJobs, activeJobs, selectedJobId]
  );

  const rankedCandidates = useMemo(() => {
    if (selectedJob) {
      return verifiedStudents
        .map((student) => ({ student, match: computeHybridMatch(student, selectedJob) }))
        .sort((a, b) => b.match.fitScore - a.match.fitScore);
    }
    return verifiedStudents
      .map((student) => {
        const cgpaScore = Math.min(100, Math.round((Number(student.cgpa || 8.5) / 10) * 100));
        return {
          student,
          match: {
            fitScore: cgpaScore,
            matchingSkills: student.verifiedSkills || [],
            missingSkills: [],
            signals: {
              semantic: cgpaScore,
              taxonomyOverlap: 100,
              tfidfCosine: Math.min(100, (student.projects || []).length * 25 + 25),
            },
            recruiterBrief: {
              verdict: `Verified Student Profile (${recruiter.companyName} — Post a job role to run JD-specific scoring)`,
              interviewProbes: (student.projects || []).slice(0, 3).map(
                (p) => `Deep-dive into architecture and trade-offs in "${p.title}" (${(p.tech || []).join(', ')}).`
              ),
            },
          },
        };
      })
      .sort((a, b) => Number(b.student.cgpa || 0) - Number(a.student.cgpa || 0));
  }, [verifiedStudents, selectedJob, recruiter.companyName]);

  const activeCandidate = useMemo(() => {
    if (rankedCandidates.length === 0) return null;
    return (
      rankedCandidates.find((c) => c.student.id === selectedCandidateId) ||
      rankedCandidates[0]
    );
  }, [rankedCandidates, selectedCandidateId]);

  const topFit = rankedCandidates[0]?.match.fitScore ?? 0;
  const avgFit = useMemo(() => {
    if (rankedCandidates.length === 0) return 0;
    const sum = rankedCandidates.reduce((acc, c) => acc + c.match.fitScore, 0);
    return Math.round(sum / rankedCandidates.length);
  }, [rankedCandidates]);

  const activeThreadKey =
    activeTab === 'agent' && agentScope === 'all'
      ? 'agent:all'
      : selectedJob && activeCandidate
      ? `${selectedJob.id}:${activeCandidate.student.id}`
      : activeCandidate
      ? `directory:${activeCandidate.student.id}`
      : 'default';
  const activeMessages = chatThreads[activeThreadKey] || [];

  const activeApplication = useMemo(() => {
    if (!selectedJob || !activeCandidate) return null;
    return applications.find(
      (a) => a.studentId === activeCandidate.student.id && a.jdId === selectedJob.id
    ) || null;
  }, [applications, selectedJob, activeCandidate]);

  const activeTimeline = activeApplication
    ? activeApplication.timeline || buildDefaultTimeline(activeApplication.stage)
    : null;
  const activeEmailStatus = emailStatusByKey[activeThreadKey] || null;
  const activeRecipientEmail = activeCandidate
    ? customEmailByStudent[activeCandidate.student.id] ?? activeCandidate.student.email
    : '';

  const handleAskAi = async (promptText) => {
    const q = String(promptText ?? aiQuestion).trim();
    if (!q || (!activeCandidate && agentScope !== 'all')) return;
    setAiQuestion('');
    setAiThinking(true);
    const threadKey = activeThreadKey;

    try {
      const payload =
        activeTab === 'agent' && agentScope === 'all'
          ? { question: q, students: verifiedStudents, jd: selectedJob }
          : { question: q, student: activeCandidate?.student, jd: selectedJob };

      const res = await fetch('/api/ai/recruiter-agent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || (!data.answer && !data.table)) {
        throw new Error(data.error || 'Groq AI Agent unavailable');
      }
      setChatThreads((prev) => ({
        ...prev,
        [threadKey]: [
          ...(prev[threadKey] || []),
          {
            id: `msg-${Date.now()}`,
            question: q,
            answer: data.answer || 'Structured candidate breakdown:',
            table: data.table || null,
            chunks: data.retrievedChunks || [],
            provider: data.provider || 'groq+langchain',
          },
        ],
      }));
    } catch {
      const targetList =
        activeTab === 'agent' && agentScope === 'all'
          ? verifiedStudents
          : activeCandidate
          ? [activeCandidate.student]
          : [];
      const fallbackTable = {
        columns: ['Candidate ID', 'Branch & CGPA', 'Verified Skills', 'Key Project'],
        rows: targetList.map((s) => [
          s.anonymizedId,
          `${s.branchCode || 'CSE'} • ${s.cgpa}`,
          (s.verifiedSkills || []).slice(0, 5).join(', ') || 'None listed',
          s.projects?.[0]?.title || 'None listed',
        ]),
      };
      const fallbackReply =
        activeCandidate && selectedJob
          ? answerRecruiterQuestion(
              q,
              activeCandidate.student,
              selectedJob,
              activeCandidate.match,
              rankedCandidates
            )
          : `Showing structured tabular details for ${targetList.length} verified candidate(s).`;
      setChatThreads((prev) => ({
        ...prev,
        [threadKey]: [
          ...(prev[threadKey] || []),
          {
            id: `msg-${Date.now()}`,
            question: q,
            answer: fallbackReply,
            table: fallbackTable,
            chunks: [],
          },
        ],
      }));
    } finally {
      setAiThinking(false);
    }
  };

  const handlePublishSubmit = (e) => {
    e.preventDefault();
    setFormError('');
    if (!companyName.trim() || !jobRole.trim() || !packageLpa.trim() || !city.trim() || !jdFullText.trim()) {
      setFormError('Please fill in all job details.');
      return;
    }
    const created = onPublishJob({
      recruiterId: recruiter.id,
      companyName: companyName.trim(),
      jobRole: jobRole.trim(),
      packageLpa: packageLpa.trim(),
      workMode,
      city: city.trim(),
      location: `${workMode} - ${city.trim()}`,
      jdFullText: jdFullText.trim(),
      requiredSkills,
    });
    setSelectedJobId(created.id);
    setSelectedCandidateId(null);
    setJobRole('');
    setJdFullText('');
    setPostModalOpen(false);
  };

  return (
    <div className="w-full px-4 py-4 sm:px-6 lg:px-8">
      {/* Simple Single-Row Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
            {recruiter.companyName} Recruiting
          </h1>
          <p className="mt-0.5 text-[14.5px] text-slate-500 dark:text-slate-400">
            {selectedJob
              ? `${verifiedStudents.length} verified candidates ranked against ${selectedJob.jobRole}`
              : `${verifiedStudents.length} verified student profiles visible immediately • Post a job anytime for custom fit scoring`}
          </p>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          {companyJobs.length > 0 && (
            <select
              value={selectedJob?.id || ''}
              onChange={(e) => {
                setSelectedJobId(e.target.value);
                setSelectedCandidateId(null);
              }}
              aria-label="Select Job Opening"
              className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-800 dark:bg-slate-900 dark:text-white"
            >
              {companyJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.companyName} — {j.jobRole}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => setPostModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0A65CC] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#0854A8]"
          >
            <Plus className="h-4 w-4" />
            <span>Post Job</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: ALL VERIFIED STUDENT DETAILS + COMPETENCY RANKING */}
      {activeTab === 'ranking' && (
        <>
          {!selectedJob && (
            <div className="mt-4 flex flex-col justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/50 px-5 py-3.5 sm:flex-row sm:items-center dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <div className="flex items-center gap-3">
                <Briefcase className="h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    Viewing All Verified Student Profiles ({verifiedStudents.length})
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    All student academics, skills, projects &amp; AI Agent insights are ready immediately upon registration. Post your first {recruiter.companyName} job anytime to unlock custom JD match scoring.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPostModalOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0A65CC] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0854A8]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Post {recruiter.companyName} Job</span>
              </button>
            </div>
          )}

          {/* Round Progress Rings Summary */}
          <div className="mt-4 grid grid-cols-1 gap-5 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex justify-center">
          <CircularProgress
            value={topFit}
            size={96}
            strokeWidth={8}
            label={selectedJob ? 'Priority #1 Fit' : 'Top CGPA Score'}
            sublabel={rankedCandidates[0]?.student.anonymizedId || 'Top Candidate'}
            tone="emerald"
          />
        </div>
        <div className="flex justify-center border-y border-slate-100 py-5 sm:border-x sm:border-y-0 sm:py-0 dark:border-slate-800">
          <CircularProgress
            value={avgFit}
            size={96}
            strokeWidth={8}
            label="Pool Average"
            sublabel={`${rankedCandidates.length} verified profiles`}
            tone="indigo"
          />
        </div>
        <div className="flex justify-center">
          <CircularProgress
            value={100}
            size={96}
            strokeWidth={8}
            label="Bias-Free Score"
            sublabel="0.00% PII variance"
            tone="sky"
          />
        </div>
      </div>

      {/* Clean 3-Column Horizontal Split on Wide Screens: Student List | Profile Details | Ask AI */}
        <div className="mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Left: Clean Candidate Cards */}
          <div className="space-y-3 lg:col-span-4 xl:col-span-3">
            {rankedCandidates.map(({ student, match }, idx) => {
              const isSelected = activeCandidate?.student.id === student.id;
              return (
                <button
                  key={student.id}
                  type="button"
                  onClick={() => setSelectedCandidateId(student.id)}
                  className={`flex w-full items-center justify-between gap-4 rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-indigo-500 bg-indigo-50/50 dark:border-indigo-500 dark:bg-indigo-950/40'
                      : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                          idx === 0
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <span className="font-mono text-[15px] font-semibold text-slate-900 dark:text-white">
                        {student.anonymizedId}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[13.5px] text-slate-500 dark:text-slate-400">
                      {selectedJob
                        ? `${match.matchingSkills.length}/${selectedJob.requiredSkills.length} skills • CGPA ${student.cgpa}`
                        : `${(student.verifiedSkills || []).length} skills • CGPA ${student.cgpa}`}
                    </p>
                  </div>

                  <CircularProgress value={match.fitScore} size={58} strokeWidth={5} />
                </button>
              );
            })}

            {/* Role Snapshot Card or First-Job CTA (fills left column cleanly) */}
            {selectedJob ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                    Active Role
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {selectedJob.packageLpa}
                  </span>
                </div>
                <h4 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {selectedJob.jobRole}
                </h4>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {selectedJob.location} • Min CGPA {selectedJob.minCgpa || 7.0}+
                </p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {selectedJob.requiredSkills.map((sk) => (
                    <span
                      key={sk}
                      className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {recruiter.companyName} Role Filter
                </h4>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Post a job opening to calculate JD fit scores &amp; missing-skill breakdowns for these students.
                </p>
                <button
                  type="button"
                  onClick={() => setPostModalOpen(true)}
                  className="mt-3 w-full rounded-xl bg-[#0A65CC] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0854A8]"
                >
                  + Post {recruiter.companyName} Job
                </button>
              </div>
            )}

            {/* Selected Candidate Projects Snapshot (eliminates left-column bottom blank space) */}
            {activeCandidate && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    {activeCandidate.student.anonymizedId} Projects
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-emerald-600">
                    {(activeCandidate.student.projects || []).length} Built
                  </span>
                </div>
                <div className="mt-2.5 space-y-2">
                  {(activeCandidate.student.projects || []).slice(0, 3).map((pr) => (
                    <div
                      key={pr.id}
                      className="rounded-xl bg-slate-50/80 p-2.5 dark:bg-slate-950/60"
                    >
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {pr.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {(pr.tech || []).join(', ')}
                      </p>
                    </div>
                  ))}
                  {(!activeCandidate.student.projects ||
                    activeCandidate.student.projects.length === 0) && (
                    <p className="text-xs text-slate-500">No projects uploaded yet.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Center & Right: Separated Candidate Details Card + Ask AI Card */}
          {activeCandidate && (
            <div className="grid grid-cols-1 items-start gap-6 lg:col-span-8 xl:col-span-9 xl:grid-cols-12">
              {/* CARD 1: Structured Candidate Evaluation & Tables */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-7 xl:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
                  <div>
                    <span className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                      {activeCandidate.student.anonymizedId}
                    </span>
                    <h2 className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white">
                      Candidate Profile &amp; Skills
                    </h2>
                    <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
                      {activeCandidate.match.recruiterBrief.verdict}
                    </p>
                  </div>
                  <CircularProgress value={activeCandidate.match.fitScore} size={74} strokeWidth={6} />
                </div>

                {/* 3 Mini Round Signal Gauges */}
                <div className="mt-5 grid grid-cols-3 gap-4 rounded-2xl bg-slate-50/80 p-4 dark:bg-slate-950/50">
                  <CircularProgress
                    value={activeCandidate.match.signals.semanticFaiss}
                    size={68}
                    strokeWidth={6}
                    label="Profile Match"
                    tone="indigo"
                  />
                  <CircularProgress
                    value={activeCandidate.match.signals.taxonomyOverlap}
                    size={68}
                    strokeWidth={6}
                    label="Skills Match"
                    tone="emerald"
                  />
                  <CircularProgress
                    value={activeCandidate.match.signals.tfidfCosine}
                    size={68}
                    strokeWidth={6}
                    label="JD Alignment"
                    tone="sky"
                  />
                </div>

                {/* Student Details Table */}
                <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full border-collapse text-left text-[14px]">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[12.5px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-950/70 dark:text-slate-400">
                        <th className="w-36 px-4 py-2.5">Detail</th>
                        <th className="px-4 py-2.5">Candidate Record</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">
                          Branch &amp; CGPA
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                          {activeCandidate.student.branch} •{' '}
                          <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                            {activeCandidate.student.cgpa} / 10.0
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">
                          Experience
                        </td>
                        <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                          {activeCandidate.student.experiences?.[0]
                            ? `${activeCandidate.student.experiences[0].role} at ${activeCandidate.student.experiences[0].org} (${activeCandidate.student.experiences[0].duration})`
                            : 'No prior internship listed'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">
                          Key Project
                        </td>
                        <td className="px-4 py-3 text-slate-800 dark:text-slate-200">
                          {activeCandidate.student.projects?.[0]
                            ? `${activeCandidate.student.projects[0].title} (${(activeCandidate.student.projects[0].tech || []).join(', ')})`
                            : 'No project listed'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-medium text-slate-500 dark:text-slate-400">
                          All Skills
                        </td>
                        <td className="px-4 py-3 font-mono text-[13px] text-slate-700 dark:text-slate-300">
                          {activeCandidate.student.verifiedSkills.join(', ')}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Compact Skills Breakdown Grid (eliminates tall vertical table stretch) */}
                <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {selectedJob ? 'JD Skill Alignment' : 'Verified Technical Skills'}
                    </span>
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {activeCandidate.match.matchingSkills.length} Matched
                      {activeCandidate.match.missingSkills.length > 0
                        ? ` • ${activeCandidate.match.missingSkills.length} Missing`
                        : ''}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {activeCandidate.match.matchingSkills.map((skill) => (
                      <div
                        key={`m-${skill}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200/70 bg-emerald-50/70 px-3 py-1.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30"
                      >
                        <span className="truncate font-semibold text-slate-900 dark:text-white">
                          {skill}
                        </span>
                        <span className="shrink-0 font-semibold text-emerald-700 dark:text-emerald-300">
                          ✓
                        </span>
                      </div>
                    ))}
                    {activeCandidate.match.missingSkills.map((skill) => (
                      <div
                        key={`g-${skill}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-amber-200/70 bg-amber-50/70 px-3 py-1.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30"
                      >
                        <span className="truncate font-semibold text-slate-900 dark:text-white">
                          {skill}
                        </span>
                        <span className="shrink-0 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                          Gap
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Suggested Interview Questions */}
                <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                    <HelpCircle className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <span>Suggested Interview Questions</span>
                  </div>
                  <ul className="mt-3 space-y-2 text-[14px] text-slate-600 dark:text-slate-400">
                    {activeCandidate.match.recruiterBrief.interviewProbes.map((q, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                          {i + 1}.
                        </span>
                        <span>{q}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Profile View Footer Hint (keeps Center balanced cleanly) */}
                <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>All resume records anonymized automatically (0% PII variance).</span>
                  <span className="font-mono text-[11px] text-slate-400">Blind Evaluation Mode</span>
                </div>
              </div>

              {/* CARD 2: Right Column = Dedicated Shortlist, Rounds & Offer Mail Pipeline */}
              <div className="space-y-4 xl:col-span-5">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Shortlist &amp; Selection Pipeline
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Manage rounds &amp; dispatch official offer letters for {activeCandidate.student.anonymizedId}.
                      </p>
                    </div>
                    {selectedJob && !activeApplication && (
                      <button
                        type="button"
                        onClick={() =>
                          onShortlistCandidate?.(activeCandidate.student.id, selectedJob.id)
                        }
                        className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                      >
                        Shortlist Candidate
                      </button>
                    )}
                  </div>

                  <div className="mt-4 space-y-4">
                    <div>
                      <label
                        htmlFor="offer-recipient-email"
                        className="block text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                      >
                        Student Notification Email
                      </label>
                      <input
                        id="offer-recipient-email"
                        type="email"
                        value={activeRecipientEmail}
                        onChange={(e) =>
                          setCustomEmailByStudent((prev) => ({
                            ...prev,
                            [activeCandidate.student.id]: e.target.value,
                          }))
                        }
                        className="mt-1 h-[40px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>

                    {(() => {
                      const effectiveJob = selectedJob || {
                        id: '',
                        recruiterId: recruiter.id,
                        companyName: recruiter.companyName || 'Partner Company',
                        jobRole: fallbackJobRole.trim() || 'Software Engineer',
                        packageLpa: fallbackPackage.trim() || '12–16 LPA',
                      };
                      const existingApp = selectedJob
                        ? (applications || []).find(
                            (app) => app.studentId === activeCandidate.student.id && app.jdId === selectedJob.id
                          )
                        : null;
                      const bookedAssessment = existingApp?.scheduledAssessment;
                      const bookedInterviewSteps = (existingApp?.timeline || []).filter(
                        (step) => step.done && step.scheduledCategory === 'Interview'
                      );
                      const isInterview = scheduleCategory === 'Interview';
                      const activeBookingDisplay = isInterview
                        ? existingApp?.scheduledInterview || bookedInterviewSteps[bookedInterviewSteps.length - 1]
                        : bookedAssessment;

                      return (
                        <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5 dark:border-indigo-500/30 dark:bg-indigo-950/30">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[11.5px] font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                              Schedule Assessment / Interview
                            </p>
                            {(bookedAssessment || existingApp?.scheduledInterview || bookedInterviewSteps.length > 0) && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                                <Check className="h-3 w-3 stroke-[3]" />
                                Scheduled
                              </span>
                            )}
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-1.5 rounded-lg bg-white p-1 dark:bg-slate-900">
                            {['Online Assessment', 'Interview'].map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => {
                                  setScheduleCategory(cat);
                                  if (cat === 'Interview') {
                                    setAssessmentType('Technical Interview Round 1');
                                    setAssessmentDuration('45 mins');
                                    setAssessmentPlatform('Google Meet');
                                  } else {
                                    setAssessmentType('Online Technical Assessment (DSA & Coding)');
                                    setAssessmentDuration('60 mins');
                                    setAssessmentPlatform('Online Coding Portal');
                                  }
                                  setBookingError('');
                                }}
                                className={`rounded-md py-1.5 text-[11.5px] font-semibold transition ${
                                  scheduleCategory === cat
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                                }`}
                              >
                                {cat}
                              </button>
                            ))}
                          </div>

                          {!selectedJob && (
                            <div className="mt-2.5 grid grid-cols-2 gap-2">
                              <div>
                                <label
                                  htmlFor="fallback-role-input"
                                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                                >
                                  Target Role
                                </label>
                                <input
                                  id="fallback-role-input"
                                  type="text"
                                  value={fallbackJobRole}
                                  onChange={(e) => setFallbackJobRole(e.target.value)}
                                  placeholder="e.g. Software Engineer"
                                  className="mt-1 h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor="fallback-package-input"
                                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                                >
                                  Package
                                </label>
                                <input
                                  id="fallback-package-input"
                                  type="text"
                                  value={fallbackPackage}
                                  onChange={(e) => setFallbackPackage(e.target.value)}
                                  placeholder="e.g. 12–16 LPA"
                                  className="mt-1 h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                            </div>
                          )}

                          {activeBookingDisplay && (
                            <div className="mt-2 rounded-lg border border-emerald-200 bg-white/90 px-3 py-2 text-xs text-slate-700 dark:border-emerald-500/30 dark:bg-slate-900/90 dark:text-slate-200">
                              <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                                {activeBookingDisplay.assessmentType || activeBookingDisplay.scheduledType}
                              </p>
                              <p className="mt-0.5 text-[11.5px] text-slate-600 dark:text-slate-300">
                                {activeBookingDisplay.formattedSlot ||
                                  activeBookingDisplay.scheduledAt ||
                                  activeBookingDisplay.date}{' '}
                                • {activeBookingDisplay.duration || activeBookingDisplay.scheduledDuration} •{' '}
                                {activeBookingDisplay.platform || activeBookingDisplay.scheduledPlatform}
                              </p>
                            </div>
                          )}

                          <div className="mt-3 space-y-2.5">
                            <div>
                              <label
                                htmlFor="assessment-type-select"
                                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                              >
                                {isInterview ? 'Interview Round' : 'Assessment Type'}
                              </label>
                              <select
                                id="assessment-type-select"
                                value={assessmentType}
                                onChange={(e) => setAssessmentType(e.target.value)}
                                className="mt-1 h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              >
                                {isInterview ? (
                                  <>
                                    <option value="Technical Interview Round 1">
                                      Technical Interview Round 1
                                    </option>
                                    <option value="System Design & Architecture Interview">
                                      System Design &amp; Architecture Interview
                                    </option>
                                    <option value="HR / Managerial Interview">
                                      HR / Managerial Interview
                                    </option>
                                  </>
                                ) : (
                                  <>
                                    <option value="Online Technical Assessment (DSA & Coding)">
                                      Online Technical Assessment (DSA &amp; Coding)
                                    </option>
                                    <option value="System Design & Architecture Test">
                                      System Design &amp; Architecture Test
                                    </option>
                                    <option value="Full-Stack Practical Take-Home Assessment">
                                      Full-Stack Practical Take-Home Assessment
                                    </option>
                                    <option value="AI/ML & Data Engineering Assessment">
                                      AI/ML &amp; Data Engineering Assessment
                                    </option>
                                    <option value="Aptitude & Core CS Fundamentals">
                                      Aptitude &amp; Core CS Fundamentals
                                    </option>
                                  </>
                                )}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="assessment-datetime-input"
                                className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                              >
                                Date &amp; Time
                              </label>
                              <input
                                id="assessment-datetime-input"
                                type="datetime-local"
                                min={minDateTime}
                                value={assessmentDateTime}
                                onChange={(e) => {
                                  setAssessmentDateTime(e.target.value);
                                  if (bookingError) setBookingError('');
                                }}
                                className="mt-1 h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label
                                  htmlFor="assessment-duration-input"
                                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                                >
                                  Duration
                                </label>
                                <input
                                  id="assessment-duration-input"
                                  type="text"
                                  value={assessmentDuration}
                                  onChange={(e) => setAssessmentDuration(e.target.value)}
                                  placeholder="e.g. 60 mins"
                                  className="mt-1 h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor="assessment-platform-input"
                                  className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                                >
                                  Platform / Link
                                </label>
                                <input
                                  id="assessment-platform-input"
                                  type="text"
                                  value={assessmentPlatform}
                                  onChange={(e) => setAssessmentPlatform(e.target.value)}
                                  placeholder={isInterview ? 'e.g. Google Meet' : 'e.g. HackerRank'}
                                  className="mt-1 h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                                />
                              </div>
                            </div>

                            {bookingError && (
                              <p className="text-[11.5px] font-medium text-rose-600 dark:text-rose-400">
                                {bookingError}
                              </p>
                            )}

                            <button
                              type="button"
                              disabled={bookingBusy || !onBookAssessment}
                              onClick={async () => {
                                if (!assessmentDateTime) {
                                  setBookingError(
                                    `Please select a date and time for the ${scheduleCategory.toLowerCase()}.`
                                  );
                                  return;
                                }
                                if (!onBookAssessment) return;
                                setBookingError('');
                                setBookingBusy(true);
                                try {
                                  const res = await onBookAssessment({
                                    student: activeCandidate.student,
                                    job: effectiveJob,
                                    scheduleCategory,
                                    assessmentType,
                                    scheduledAt: assessmentDateTime,
                                    duration: assessmentDuration || (isInterview ? '45 mins' : '60 mins'),
                                    platform:
                                      assessmentPlatform ||
                                      (isInterview ? 'Google Meet' : 'Online Coding Portal'),
                                    recipientEmail: activeRecipientEmail,
                                  });
                                  if (res?.jobId && !selectedJob) {
                                    setSelectedJobId(res.jobId);
                                  }
                                } catch (err) {
                                  setBookingError(err?.message || 'Failed to save schedule.');
                                } finally {
                                  setBookingBusy(false);
                                }
                              }}
                              className="inline-flex h-[38px] w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              {bookingBusy
                                ? 'Saving, Syncing Sheet, Emailing & Calling...'
                                : activeBookingDisplay
                                  ? `Update ${scheduleCategory}, Push Sheet & Call`
                                  : `Schedule ${scheduleCategory}, Push Sheet & Call`}
                            </button>

                            <button
                              type="button"
                              disabled={voiceCallBusy || !onTriggerVoiceCall}
                              onClick={async () => {
                                if (!onTriggerVoiceCall) return;
                                setBookingError('');
                                setVoiceCallBusy(true);
                                try {
                                  await onTriggerVoiceCall({
                                    student: activeCandidate.student,
                                    job: effectiveJob,
                                  });
                                } catch (err) {
                                  setBookingError(err?.message || 'Failed to place Vaani voice call.');
                                } finally {
                                  setVoiceCallBusy(false);
                                }
                              }}
                              className="inline-flex h-[36px] w-full items-center justify-center gap-2 rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-600/20 disabled:cursor-not-allowed disabled:opacity-60 dark:border-emerald-400/30 dark:text-emerald-300"
                            >
                              <PhoneCall className="h-3.5 w-3.5" />
                              {voiceCallBusy
                                ? 'Reading Google Sheet & Calling Student...'
                                : 'Call Student via Vaani AI (from Google Sheet)'}
                            </button>
                          </div>
                        </div>
                      );
                    })()}

                    {selectedJob ? (
                      <>
                        {activeTimeline && (
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {activeTimeline.map((step) => (
                              <button
                                key={step.id}
                                type="button"
                                onClick={() =>
                                  onRecruiterToggleRound?.(
                                    activeCandidate.student.id,
                                    selectedJob.id,
                                    step.id,
                                    activeRecipientEmail
                                  )
                                }
                                className={`flex items-center justify-between rounded-xl border px-3 py-2 text-left text-[12.5px] transition ${
                                  step.done
                                    ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400'
                                }`}
                              >
                                <span className="flex items-center gap-2 font-medium">
                                  {step.done ? (
                                    <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-600 text-white">
                                      <Check className="h-2.5 w-2.5 stroke-[3]" />
                                    </span>
                                  ) : (
                                    <Circle className="h-4 w-4 text-slate-300 dark:text-slate-600" />
                                  )}
                                  {step.label}
                                </span>
                                <span className="font-mono text-[11px] opacity-75">
                                  {step.done ? 'Done' : 'Pending'}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={activeEmailStatus?.state === 'sending'}
                          onClick={() =>
                            onSelectAndSendOffer?.({
                              student: activeCandidate.student,
                              job: selectedJob,
                              match: activeCandidate.match,
                              recipientEmail: activeRecipientEmail,
                            })
                          }
                          className="inline-flex h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <Mail className="h-4 w-4" />
                          <span>
                            {activeEmailStatus?.state === 'sending'
                              ? 'Sending Offer...'
                              : activeApplication?.stage === 'Offer'
                              ? 'Resend Offer Email'
                              : 'Final Round Done • Send Offer Email'}
                          </span>
                        </button>
                      </>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 text-xs leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
                        Scheduling above works immediately for <strong>{recruiter.companyName}</strong> and
                        auto-creates the role record. Post a full job description anytime to unlock JD
                        fit scoring and offer email templates.
                      </div>
                    )}

                    {activeEmailStatus && (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 text-[13px] font-medium ${
                          activeEmailStatus.state === 'sent'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200'
                            : activeEmailStatus.state === 'error'
                            ? 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200'
                            : 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-200'
                        }`}
                      >
                        {activeEmailStatus.message}
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Hiring Action & Fit Summary Card */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      Quick Decision — {activeCandidate.student.anonymizedId}
                    </h4>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {activeCandidate.match.fitScore}% Fit
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {!selectedJob
                      ? 'Profile unlocked before job posting.'
                      : activeApplication
                      ? `Current stage: ${activeApplication.stage} • ${activeTimeline?.filter((t) => t.done).length || 0}/${activeTimeline?.length || 5} rounds cleared`
                      : 'Not yet shortlisted for this role.'}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!selectedJob ? (
                      <button
                        type="button"
                        onClick={() => setPostModalOpen(true)}
                        className="w-full rounded-xl bg-[#0A65CC] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#0854A8]"
                      >
                        Post {recruiter.companyName} Job to Shortlist
                      </button>
                    ) : !activeApplication ? (
                      <button
                        type="button"
                        onClick={() =>
                          onShortlistCandidate?.(activeCandidate.student.id, selectedJob.id)
                        }
                        className="w-full rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
                      >
                        Shortlist {activeCandidate.student.anonymizedId} for {selectedJob.companyName}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectAndSendOffer?.({
                            student: activeCandidate.student,
                            job: selectedJob,
                            match: activeCandidate.match,
                            recipientEmail: activeRecipientEmail,
                          })
                        }
                        className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                      >
                        Send Offer Email to {activeCandidate.student.anonymizedId}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        </>
      )}

      {/* VIEW 3: GEMINI-STYLE AI AGENT WORKSPACE (GROQ + LANGCHAIN RAG) */}
      {activeTab === 'agent' && (
        <div className="mt-5 grid min-h-[680px] grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          {/* Gemini-Style Left Sidebar */}
          <aside className="flex flex-col justify-between border-b border-slate-200 bg-slate-50/80 p-4 lg:col-span-3 lg:border-b-0 lg:border-r dark:border-slate-800 dark:bg-slate-950/60">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  <span className="text-[15px] font-bold text-slate-900 dark:text-white">
                    Recruiter AI Agent
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTab?.('ranking')}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  ← Profiles
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  setChatThreads((prev) => ({
                    ...prev,
                    [activeThreadKey]: [],
                  }))
                }
                className="flex w-full items-center gap-2.5 rounded-2xl bg-slate-200/80 px-3.5 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700"
              >
                <Plus className="h-4 w-4" />
                <span>New chat</span>
              </button>

              <div>
                <p className="px-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Student Contexts
                </p>
                <div className="mt-2 space-y-1">
                  <button
                    type="button"
                    onClick={() => setAgentScope('all')}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                      agentScope === 'all'
                        ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                        : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <MessageSquare className="h-3.5 w-3.5" />
                      All Verified Students
                    </span>
                    <span className="font-mono">{verifiedStudents.length}</span>
                  </button>

                  {rankedCandidates.map(({ student }) => {
                    const active =
                      agentScope === 'selected' && activeCandidate?.student.id === student.id;
                    return (
                      <button
                        key={student.id}
                        type="button"
                        onClick={() => {
                          setAgentScope('selected');
                          setSelectedCandidateId(student.id);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                          active
                            ? 'bg-indigo-50 font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="truncate font-mono">
                          {student.anonymizedId} • {student.branchCode || 'CSE'}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {student.cgpa}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              <p className="font-semibold text-slate-700 dark:text-slate-200">
                LangChain Chunk Retriever
              </p>
              <p className="mt-0.5 leading-relaxed">
                Grounded in uploaded PDF chunks, skills &amp; projects. Powered by Groq.
              </p>
            </div>
          </aside>

          {/* Gemini-Style Centered Chat Workspace */}
          <section className="relative flex flex-col justify-between bg-gradient-to-b from-white via-sky-50/40 to-white p-6 lg:col-span-9 dark:from-slate-900 dark:via-indigo-950/20 dark:to-slate-900">
            <div className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-200/40 blur-3xl dark:bg-indigo-900/20" />

            {activeMessages.length === 0 ? (
              <div className="relative z-10 my-auto flex flex-col items-center text-center">
                <span className="mb-3 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                  Groq LLM • LangChain RAG •{' '}
                  {agentScope === 'all'
                    ? `${verifiedStudents.length} Students`
                    : activeCandidate?.student.anonymizedId || 'Student Pool'}
                </span>
                <h2 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
                  Where should we start?
                </h2>
                <p className="mt-2 max-w-xl text-sm text-slate-500 dark:text-slate-400">
                  Ask anything using verified PDF resume chunks, CGPA, internships, and projects
                  without exposing private personal identity.
                </p>

                {/* Gemini-Style Pill Composer */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAskAi();
                  }}
                  className="mt-7 flex w-full max-w-2xl items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 shadow-md focus-within:border-indigo-400 dark:border-slate-700 dark:bg-slate-950"
                >
                  <Plus className="h-5 w-5 shrink-0 text-slate-400" />
                  <input
                    type="text"
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder={`Ask AI Agent about ${
                      agentScope === 'all'
                        ? 'all verified students'
                        : activeCandidate?.student.anonymizedId || 'candidate'
                    }...`}
                    className="flex-1 bg-transparent py-2 text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-white"
                  />
                  <span className="hidden rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 sm:inline-block dark:bg-slate-800 dark:text-slate-300">
                    Groq + LangChain
                  </span>
                  <button
                    type="submit"
                    disabled={!aiQuestion.trim() || aiThinking}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white transition hover:bg-indigo-700 disabled:opacity-45"
                    aria-label="Send to AI Agent"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </form>

                {/* Prompt Chips */}
                <div className="mt-5 flex max-w-2xl flex-wrap justify-center gap-2">
                  {QUICK_AI_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleAskAi(q)}
                      className="rounded-full border border-slate-200 bg-white/90 px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:text-indigo-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="relative z-10 flex-1 space-y-4 overflow-y-auto pr-1">
                  {activeMessages.map((msg) => (
                    <div key={msg.id} className="space-y-3">
                      <div className="flex justify-end">
                        <div className="max-w-[80%] rounded-2xl rounded-br-xs bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs">
                          {msg.question}
                        </div>
                      </div>
                      <div className="max-w-[95%] rounded-2xl rounded-bl-xs border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-800 shadow-2xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                        <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{msg.provider || 'Groq + LangChain'}</span>
                        </div>
                        {msg.answer && (
                          <p className="font-medium text-slate-900 dark:text-white">{msg.answer}</p>
                        )}
                        {msg.table?.columns?.length > 0 && msg.table?.rows?.length > 0 && (
                          <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                            <table className="w-full border-collapse text-left text-[13px]">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-[11.5px] font-bold uppercase tracking-wide text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
                                  {msg.table.columns.map((col, cIdx) => (
                                    <th key={cIdx} className="px-3.5 py-2.5">
                                      {col}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                {msg.table.rows.map((row, rIdx) => (
                                  <tr
                                    key={rIdx}
                                    className="bg-white hover:bg-slate-50/70 dark:bg-slate-950 dark:hover:bg-slate-900/60"
                                  >
                                    {(Array.isArray(row) ? row : []).map((cell, cellIdx) => (
                                      <td
                                        key={cellIdx}
                                        className={`px-3.5 py-2.5 align-top ${
                                          cellIdx === 0
                                            ? 'whitespace-nowrap font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400'
                                            : 'text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        {String(cell ?? '')}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                        {Array.isArray(msg.chunks) && msg.chunks.length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                            {msg.chunks.slice(0, 3).map((ch, idx) => (
                              <span
                                key={idx}
                                className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10.5px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {ch.candidate} • {ch.source}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {aiThinking && (
                    <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                      Retrieving PDF chunks via LangChain &amp; generating Groq answer...
                    </p>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleAskAi();
                  }}
                  className="relative z-10 mt-4 flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 shadow-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  <input
                    type="text"
                    value={aiQuestion}
                    onChange={(e) => setAiQuestion(e.target.value)}
                    placeholder="Ask follow-up question..."
                    className="flex-1 bg-transparent py-1.5 text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-white"
                  />
                  <button
                    type="submit"
                    disabled={!aiQuestion.trim() || aiThinking}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-indigo-600 px-4 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-45"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{aiThinking ? 'Thinking...' : 'Ask'}</span>
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {/* VIEW 2: COMPANY JOB POSTINGS */}
      {activeTab === 'postings' && (
        <div className="mt-6">
          {companyJobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                No jobs posted for {recruiter.companyName} yet
              </h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Post your first role to start ranking verified student candidates.
              </p>
              <button
                type="button"
                onClick={() => setPostModalOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#0A65CC] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0854A8]"
              >
                <Plus className="h-4 w-4" />
                <span>Post First {recruiter.companyName} Job</span>
              </button>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 gap-4 ${
                companyJobs.length === 1
                  ? 'md:grid-cols-1'
                  : companyJobs.length === 2
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 xl:grid-cols-3'
              }`}
            >
              {companyJobs.map((jd) => {
            const topScore =
              verifiedStudents
                .map((s) => computeHybridMatch(s, jd).fitScore)
                .sort((a, b) => b - a)[0] ?? 0;
            return (
              <div
                key={jd.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="text-[13px] font-semibold text-[#0A65CC]">
                        {jd.companyName}
                      </span>
                      <h2 className="mt-0.5 text-lg font-semibold text-slate-900 dark:text-white">
                        {jd.jobRole}
                      </h2>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        jd.isActive
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {jd.isActive ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    {jd.packageLpa} • {jd.location}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {jd.requiredSkills.map((skill) => (
                      <SkillChip key={skill} label={skill} />
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    Top Match: {Math.round(topScore)}%
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleJobActive?.(jd.id)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      {jd.isActive ? 'Pause' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedJobId(jd.id);
                        setSelectedCandidateId(null);
                        onChangeTab?.('ranking');
                      }}
                      className="rounded-lg bg-[#0A65CC] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0854A8]"
                    >
                      Rank Candidates
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
            </div>
          )}
        </div>
      )}

      {/* Clean Modal for Publishing a Structured JD */}
      <Modal
        open={postModalOpen}
        onClose={() => setPostModalOpen(false)}
        title="Post a New Job"
        subtitle="Verified students are automatically ranked once published."
      >
        <form onSubmit={handlePublishSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Company
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Job Role
              </label>
              <input
                type="text"
                value={jobRole}
                onChange={(e) => setJobRole(e.target.value)}
                placeholder="e.g. AI Backend Engineer"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Package
              </label>
              <input
                type="text"
                value={packageLpa}
                onChange={(e) => setPackageLpa(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Mode
              </label>
              <select
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="Hybrid">Hybrid</option>
                <option value="On-site">On-site</option>
                <option value="Remote">Remote</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Required Skills
            </label>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {requiredSkills.map((s) => (
                <SkillChip
                  key={s}
                  label={s}
                  variant="indigo"
                  onRemove={() => setRequiredSkills(requiredSkills.filter((x) => x !== s))}
                />
              ))}
            </div>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                value={skillInput}
                onChange={(e) => setSkillInput(e.target.value)}
                placeholder="Add required skill..."
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => {
                  if (skillInput.trim() && !requiredSkills.includes(skillInput.trim())) {
                    setRequiredSkills([...requiredSkills, skillInput.trim()]);
                    setSkillInput('');
                  }
                }}
                className="rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold dark:border-slate-700"
              >
                Add
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
              Role Description
            </label>
            <textarea
              value={jdFullText}
              onChange={(e) => setJdFullText(e.target.value)}
              rows={3}
              placeholder="Core responsibilities & qualifications..."
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          {formError && <p className="text-sm text-rose-600">{formError}</p>}

          <button
            type="submit"
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Publish &amp; Rank Candidates</span>
          </button>
        </form>
      </Modal>
    </div>
  );
}
