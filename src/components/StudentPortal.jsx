import React, { useMemo, useState } from 'react';
import {
  Search,
  MapPin,
  IndianRupee,
  Upload,
  Plus,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Mail,
  Check,
  Circle,
  Award,
  Sparkles,
  GitBranch,
  ExternalLink,
  Printer,
  ShieldCheck,
  Wand2,
  Calendar,
  HelpCircle,
  MessageSquare,
} from 'lucide-react';
import { CircularProgress, SkillChip, Modal, CompanyLogo } from './ui/Primitives';
import { extractIndianMobileDigits, normalizeIndianPhone } from '../utils/phone';
import {
  computeHybridMatch,
  checkEligibility,
  buildDeterministicDiagnostics,
  generateFallbackBulletRewrites,
  selectTopProjectsForJD,
  redactPII,
  detectLocalAiPlagiarism,
  splitTextByPlagiarism,
  stripPlagiarizedSegments,
  replacePlagiarizedSegment,
  formatResumeLineByLine,
} from '../utils/matchingEngine';
import { buildDefaultTimeline } from '../data/mockData';

const STATUS_GROUPS = [
  {
    id: 'Waitlist',
    label: 'Waitlist',
    dot: 'bg-amber-500',
    activeClass: 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200',
    matches: (stage) => stage === 'Wishlist' || stage === 'Applied',
    defaultStage: 'Applied',
  },
  {
    id: 'Approved',
    label: 'Approved',
    dot: 'bg-emerald-500',
    activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200',
    matches: (stage) => stage === 'Interview' || stage === 'Offer',
    defaultStage: 'Interview',
  },
  {
    id: 'Rejected',
    label: 'Rejected',
    dot: 'bg-rose-500',
    activeClass: 'border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-950/50 dark:text-rose-200',
    matches: (stage) => stage === 'Rejected',
    defaultStage: 'Rejected',
  },
];

export function StudentPortal({
  student,
  jobs,
  applications,
  activeTab = 'companies',
  onChangeTab,
  onUpdateStudent,
  onMoveApplicationStage,
  onUpsertApplication,
  onScheduleInterview,
  onUpdateApplicationNotes,
  onToggleTimelineStep,
  onAcceptOffer,
}) {
  const view = activeTab;
  const setView = (next) => onChangeTab?.(next);

  // Tab 1: Company & JD Selector + Auto-Eligibility
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState('all'); // 'all' | 'eligible' | 'bestfit'

  // Target Company/JD shared across Analyzer & Prep tabs
  const activeJobs = useMemo(() => jobs.filter((j) => j.isActive), [jobs]);
  const [targetJobId, setTargetJobId] = useState(activeJobs[0]?.id || jobs[0]?.id || '');
  const targetJob = useMemo(
    () => activeJobs.find((j) => j.id === targetJobId) || activeJobs[0] || jobs[0],
    [activeJobs, jobs, targetJobId]
  );

  // Tab 2: Master Profile Left Panel & 1-Page ATS Tailor Preview
  const [leftPanelMode, setLeftPanelMode] = useState('profile'); // 'profile' | 'tailored'
  const [newSkill, setNewSkill] = useState('');
  const [uploadNotice, setUploadNotice] = useState('');
  const [uploadError, setUploadError] = useState('');

  // Groq AI Diagnostics & Bullet Rewriter state
  const [groqDiagnosticsByJob, setGroqDiagnosticsByJob] = useState({});
  const [aiLoading, setAiLoading] = useState(false);
  const [aiProviderNotice, setAiProviderNotice] = useState('');
  const [rewritesByFlagId, setRewritesByFlagId] = useState({});
  const [rewritingFlagId, setRewritingFlagId] = useState(null);

  // AI-Plagiarism detection state (per student)
  const [plagiarismByStudentId, setPlagiarismByStudentId] = useState({});
  const [plagiarismScanning, setPlagiarismScanning] = useState(false);
  const [plagiarismRewritesByKey, setPlagiarismRewritesByKey] = useState({});
  const [rewritingPlagiarismKey, setRewritingPlagiarismKey] = useState(null);

  // GitHub Link Auditor state
  const [githubAuditResults, setGithubAuditResults] = useState([]);
  const [auditingGithub, setAuditingGithub] = useState(false);

  // Tab 4: Applications Status, Notes & Offer Letter Modal
  const [statusFilter, setStatusFilter] = useState('Approved');
  const [selectedAppId, setSelectedAppId] = useState(null);
  const [offerMailAppId, setOfferMailAppId] = useState(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [interviewRound, setInterviewRound] = useState('Technical Round 1');
  const [interviewDate, setInterviewDate] = useState('2026-12-09T14:00');

  // Computed company matches + eligibility
  const enrichedCompanies = useMemo(() => {
    return activeJobs
      .map((jd) => ({
        jd,
        match: computeHybridMatch(student, jd),
        eligibility: checkEligibility(student, jd),
      }))
      .sort((a, b) => b.match.fitScore - a.match.fitScore);
  }, [activeJobs, student]);

  const filteredCompanies = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedCompanies.filter(({ jd, eligibility }) => {
      if (companyFilter === 'eligible' && !eligibility.eligible) return false;
      if (!q) return true;
      return (
        jd.companyName.toLowerCase().includes(q) ||
        jd.jobRole.toLowerCase().includes(q) ||
        jd.requiredSkills.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [enrichedCompanies, companyFilter, searchQuery]);

  // Diagnostics for selected targetJob (Groq live result if run, else instant deterministic diagnostics)
  const fallbackDiagnostics = useMemo(
    () => (targetJob ? buildDeterministicDiagnostics(student, targetJob) : null),
    [student, targetJob]
  );
  const activeDiagnostics =
    (targetJob && groqDiagnosticsByJob[targetJob.id]) || fallbackDiagnostics;

  const tailoredTopProjects = useMemo(
    () => (targetJob ? selectTopProjectsForJD(student, targetJob, 3) : student.projects || []),
    [student, targetJob]
  );

  const uploadedResumeText = useMemo(() => {
    if (student.rawResumeText && student.rawResumeText.trim()) {
      return student.rawResumeText;
    }
    const lines = [
      student.name,
      [student.email, student.phone, student.githubUrl].filter(Boolean).join(' | '),
      student.branch ? `Education: ${student.branch} - CGPA ${student.cgpa}` : '',
      ...(student.experiences || []).map((ex) => `Experience: ${ex.role} at ${ex.org} - ${ex.highlights}`),
      ...(student.projects || []).map((pr) => `Project: ${pr.title} - ${pr.description}`),
    ];
    return lines.filter(Boolean).join('\n');
  }, [student]);

  const resumeLines = useMemo(
    () => formatResumeLineByLine(uploadedResumeText, student.name),
    [uploadedResumeText, student.name]
  );

  const resumeSummaryText = useMemo(() => {
    const startIdx = resumeLines.findIndex((ln) => /^(SUMMARY|OBJECTIVE)$/i.test(ln));
    if (startIdx === -1) return '';
    const summaryLines = [];
    for (let i = startIdx + 1; i < resumeLines.length; i += 1) {
      if (
        /^(EDUCATION|EXPERIENCE|WORK EXPERIENCE|INTERNSHIPS|PROJECTS|TECHNICAL SKILLS|SKILLS|ACHIEVEMENTS|CERTIFICATIONS|PUBLICATIONS|RELEVANT COURSEWORK:?)$/i.test(
          resumeLines[i]
        )
      ) {
        break;
      }
      summaryLines.push(resumeLines[i]);
    }
    return summaryLines.join(' ');
  }, [resumeLines]);

  const combinedScanText = useMemo(
    () =>
      [
        uploadedResumeText,
        ...(student.experiences || []).map((ex) => ex.highlights || ''),
        ...(student.projects || []).map((pr) => pr.description || ''),
      ]
        .filter(Boolean)
        .join('\n'),
    [uploadedResumeText, student.experiences, student.projects]
  );

  const activePlagiarismSegments = useMemo(() => {
    const serverSegs = plagiarismByStudentId[student.id];
    const localSegs = detectLocalAiPlagiarism(combinedScanText);
    const merged = [...(Array.isArray(serverSegs) ? serverSegs : []), ...localSegs];
    const lowerSource = combinedScanText.toLowerCase();
    const seen = new Set();
    return merged.filter((seg) => {
      const txt = String(seg?.text || '').trim();
      if (!txt) return false;
      const key = txt.toLowerCase();
      if (seen.has(key) || !lowerSource.includes(key)) return false;
      seen.add(key);
      return true;
    });
  }, [plagiarismByStudentId, student.id, combinedScanText]);

  const handleDetectPlagiarism = async (textOverride, chunksOverride) => {
    const targetText = String(textOverride ?? combinedScanText ?? '').trim();
    if (!targetText) return;
    setPlagiarismScanning(true);
    try {
      const res = await fetch('/api/ai/detect-plagiarism', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: targetText,
          chunks: chunksOverride ?? student.resumeChunks ?? [],
        }),
      });
      const data = await res.json();
      if (res.ok && data?.ok && Array.isArray(data.flaggedSegments)) {
        setPlagiarismByStudentId((prev) => ({
          ...prev,
          [student.id]: data.flaggedSegments,
        }));
      }
    } catch {
      // Keep local plagiarism baseline active
    } finally {
      setPlagiarismScanning(false);
    }
  };

  const handleRemovePlagiarizedSections = () => {
    if (activePlagiarismSegments.length === 0) return;
    const cleanedRaw = stripPlagiarizedSegments(uploadedResumeText, activePlagiarismSegments);
    const cleanedExperiences = (student.experiences || []).map((exp) => ({
      ...exp,
      highlights: stripPlagiarizedSegments(exp.highlights || '', activePlagiarismSegments),
    }));
    const cleanedProjects = (student.projects || []).map((prj) => ({
      ...prj,
      description: stripPlagiarizedSegments(prj.description || '', activePlagiarismSegments),
    }));
    onUpdateStudent(student.id, {
      rawResumeText: cleanedRaw,
      experiences: cleanedExperiences,
      projects: cleanedProjects,
    });
    setPlagiarismByStudentId((prev) => ({ ...prev, [student.id]: [] }));
  };

  const handleRewritePlagiarizedLine = async (segKey, lineText) => {
    if (!targetJob || !lineText) return;
    setRewritingPlagiarismKey(segKey);
    try {
      const res = await fetch('/api/ai/rewrite-bullet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bullet: lineText, jd: targetJob }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.rewrites) && data.rewrites.length > 0) {
        setPlagiarismRewritesByKey((prev) => ({ ...prev, [segKey]: data.rewrites }));
      } else {
        setPlagiarismRewritesByKey((prev) => ({
          ...prev,
          [segKey]: generateFallbackBulletRewrites(lineText, targetJob),
        }));
      }
    } catch {
      setPlagiarismRewritesByKey((prev) => ({
        ...prev,
        [segKey]: generateFallbackBulletRewrites(lineText, targetJob),
      }));
    } finally {
      setRewritingPlagiarismKey(null);
    }
  };

  const handleApplyPlagiarismRewrite = (targetLine, flaggedText, rewrittenText, segKey) => {
    const updatedRaw =
      uploadedResumeText.toLowerCase().includes(targetLine.toLowerCase())
        ? replacePlagiarizedSegment(uploadedResumeText, targetLine, rewrittenText)
        : replacePlagiarizedSegment(uploadedResumeText, flaggedText, rewrittenText);

    const updatedExperiences = (student.experiences || []).map((exp) => {
      if ((exp.highlights || '').toLowerCase().includes(flaggedText.toLowerCase())) {
        return {
          ...exp,
          highlights: replacePlagiarizedSegment(exp.highlights, flaggedText, rewrittenText),
        };
      }
      return exp;
    });
    const updatedProjects = (student.projects || []).map((prj) => {
      if ((prj.description || '').toLowerCase().includes(flaggedText.toLowerCase())) {
        return {
          ...prj,
          description: replacePlagiarizedSegment(prj.description, flaggedText, rewrittenText),
        };
      }
      return prj;
    });

    onUpdateStudent(student.id, {
      rawResumeText: updatedRaw,
      experiences: updatedExperiences,
      projects: updatedProjects,
    });
    setPlagiarismByStudentId((prev) => ({
      ...prev,
      [student.id]: (prev[student.id] || []).filter(
        (s) => s.text.toLowerCase() !== flaggedText.toLowerCase()
      ),
    }));
    setPlagiarismRewritesByKey((prev) => {
      const copy = { ...prev };
      delete copy[segKey];
      return copy;
    });
  };

  const renderHighlightedInline = (text) => {
    const pieces = splitTextByPlagiarism(text, activePlagiarismSegments);
    return pieces.map((part, pIdx) =>
      part.flagged ? (
        <mark
          key={pIdx}
          title={part.reason}
          className="rounded bg-red-200/85 px-1 font-medium text-red-900 underline decoration-red-600 decoration-2"
        >
          {part.text}
        </mark>
      ) : (
        <React.Fragment key={pIdx}>{part.text}</React.Fragment>
      )
    );
  };

  const hasPlagiarismIn = (text) =>
    splitTextByPlagiarism(text, activePlagiarismSegments).some((p) => p.flagged);

  const renderFormattedResumeSheet = (scrollable = false) => (
    <div
      className={`print-resume-sheet rounded-xl border border-slate-300 bg-white text-slate-900 shadow-xs ${
        scrollable ? 'mt-3 max-h-[34rem] overflow-y-auto p-6' : 'mt-5 p-7'
      }`}
    >
      <div className="border-b border-slate-300 pb-3 text-center">
        <h3 className="text-xl font-bold tracking-tight">{student.name}</h3>
        <p className="mt-1 text-xs text-slate-600">
          {[student.email, student.phone, student.githubUrl, student.portfolioUrl]
            .filter(Boolean)
            .join(' • ')}
        </p>
      </div>

      {resumeSummaryText && (
        <div className="mt-4">
          <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
            Summary
          </h4>
          <p
            className={`mt-1.5 text-xs leading-relaxed text-slate-700 ${
              hasPlagiarismIn(resumeSummaryText)
                ? 'border-l-4 border-red-600 bg-red-50/70 py-1 pl-2.5'
                : ''
            }`}
          >
            {renderHighlightedInline(resumeSummaryText)}
          </p>
        </div>
      )}

      <div className="mt-4">
        <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
          Education
        </h4>
        {(student.education || []).map((ed) => (
          <div key={ed.id} className="mt-1.5 flex justify-between gap-3 text-xs">
            <span>
              <strong>{ed.degree}</strong> — {ed.institution}
            </span>
            <span className="shrink-0 font-mono">
              {ed.period} | CGPA {student.cgpa}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
          Technical Skills (Tailored for {targetJob?.companyName || 'Target Company'})
        </h4>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-700">
          {student.verifiedSkills.join(' • ')}
        </p>
      </div>

      <div className="mt-4">
        <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
          Experience
        </h4>
        {(student.experiences || []).map((ex) => (
          <div key={ex.id} className="mt-2">
            <div className="flex justify-between gap-3 text-xs font-semibold">
              <span>
                {ex.role} — {ex.org}
              </span>
              <span className="shrink-0 font-mono text-slate-500">{ex.duration}</span>
            </div>
            <p
              className={`mt-0.5 text-xs leading-relaxed text-slate-700 ${
                hasPlagiarismIn(ex.highlights || '')
                  ? 'border-l-4 border-red-600 bg-red-50/70 py-1 pl-2.5'
                  : ''
              }`}
            >
              • {renderHighlightedInline(ex.highlights || '')}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4">
        <h4 className="border-b border-slate-200 pb-1 text-xs font-bold uppercase tracking-wider text-slate-800">
          Top Selected Projects (Auto-Picked for {targetJob?.jobRole || 'Role'})
        </h4>
        {tailoredTopProjects.map((pr) => (
          <div key={pr.id} className="mt-2">
            <div className="flex justify-between gap-3 text-xs font-semibold">
              <span>{pr.title}</span>
              <span className="shrink-0 font-mono text-[11px] text-slate-500">
                {(pr.tech || []).join(', ')}
              </span>
            </div>
            <p
              className={`mt-0.5 text-xs leading-relaxed text-slate-700 ${
                hasPlagiarismIn(pr.description || '')
                  ? 'border-l-4 border-red-600 bg-red-50/70 py-1 pl-2.5'
                  : ''
              }`}
            >
              • {renderHighlightedInline(pr.description || '')}
            </p>
          </div>
        ))}
      </div>
    </div>
  );

  // Applications helpers
  const studentApps = useMemo(
    () => applications.filter((a) => a.studentId === student.id),
    [applications, student.id]
  );
  const activeStatusGroup =
    STATUS_GROUPS.find((g) => g.id === statusFilter) || STATUS_GROUPS[0];
  const filteredStatusApps = useMemo(
    () => studentApps.filter((a) => activeStatusGroup.matches(a.stage)),
    [studentApps, activeStatusGroup]
  );
  const offerApps = useMemo(
    () =>
      studentApps.filter((a) => {
        const tl = a.timeline || buildDefaultTimeline(a.stage);
        return a.stage === 'Offer' || (tl.length > 0 && tl.every((st) => st.done));
      }),
    [studentApps]
  );

  const selectedApp = studentApps.find((a) => a.id === selectedAppId);
  const selectedAppJob = selectedApp ? jobs.find((j) => j.id === selectedApp.jdId) : null;
  const offerMailApp = studentApps.find((a) => a.id === offerMailAppId);
  const offerMailJob = offerMailApp ? jobs.find((j) => j.id === offerMailApp.jdId) : null;

  // Actions: Resume Upload
  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    setUploadError('');
    setUploadNotice('');
    if (!file) return;
    const valid =
      file.type === 'application/pdf' ||
      file.name.toLowerCase().endsWith('.pdf');
    if (!valid) {
      setUploadError('Only PDF resume files (.pdf) are accepted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError('Resume PDF must be under 5 MB.');
      return;
    }

    const hasExistingChunks = Array.isArray(student.resumeChunks) && student.resumeChunks.length > 0;
    const hasExistingResume = Boolean(student.resumePdfName || hasExistingChunks || student.resumeVerified);
    if (hasExistingResume && !window.confirm(`Replace your existing resume with "${file.name}" and re-chunk it?`)) {
      e.target.value = '';
      return;
    }

    setUploadNotice(`Chunking & extracting PDF "${file.name}"...`);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/ai/parse-resume', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: file.name,
            fileBase64: reader.result,
            isFirstLogin: !hasExistingChunks,
            existingChunksCount: hasExistingChunks ? student.resumeChunks.length : 0,
            explicitReprocess: hasExistingResume,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok || !data.parsed) {
          throw new Error(data.error || 'Could not parse PDF resume');
        }
        const p = data.parsed;
        const chunks = Array.isArray(data.chunks) ? data.chunks : [];
        const embeddings = Array.isArray(data.embeddings) ? data.embeddings : [];
        const pii = redactPII(p.rawText || '', student.name);
        onUpdateStudent(student.id, {
          rawResumeText: p.rawText || student.rawResumeText,
          redactedSummary: pii.redactedText.slice(0, 320),
          resumePdfName: file.name,
          resumePdfBase64: typeof reader.result === 'string' ? reader.result : '',
          resumeChunks: chunks,
          chunkEmbeddings: embeddings,
          cgpa: p.cgpa || student.cgpa,
          branchCode: p.branchCode || student.branchCode,
          batch: p.batch || student.batch,
          githubUrl: p.githubUrl || student.githubUrl,
          portfolioUrl: p.portfolioUrl || student.portfolioUrl,
          verifiedSkills: Array.isArray(p.skills) && p.skills.length > 0 ? p.skills : student.verifiedSkills,
          education: Array.isArray(p.education) && p.education.length > 0 ? p.education : student.education,
          experiences: Array.isArray(p.experiences) && p.experiences.length > 0 ? p.experiences : student.experiences,
          projects: Array.isArray(p.projects) && p.projects.length > 0 ? p.projects : student.projects,
          resumeVerified: true,
          requiresInitialResume: false,
          indexedInFaiss: true,
          status: 'ACTIVE',
        });
        if (Array.isArray(data.aiPlagiarism?.flaggedSegments)) {
          setPlagiarismByStudentId((prev) => ({
            ...prev,
            [student.id]: data.aiPlagiarism.flaggedSegments,
          }));
        }
        setUploadNotice(
          `Saved "${file.name}" (${chunks.length} PDF chunks, ${embeddings.length} vectors) & updated Master Profile.`
        );
      } catch (err) {
        setUploadError(err.message || 'PDF parsing failed. Please upload a text-based PDF.');
        setUploadNotice('');
      }
    };
    reader.onerror = () => {
      setUploadError('Failed to read the uploaded file.');
      setUploadNotice('');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Action: Run Groq AI Diagnostics
  const handleRunGroqDiagnostics = async () => {
    if (!targetJob) return;
    setAiLoading(true);
    setAiProviderNotice('');
    try {
      const [res] = await Promise.all([
        fetch('/api/ai/student-diagnostics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ student, jd: targetJob }),
        }),
        handleDetectPlagiarism(),
      ]);
      const data = await res.json();
      if (!res.ok || !data.ok || !data.diagnostics) {
        throw new Error(data.error || 'Groq API unavailable');
      }
      setGroqDiagnosticsByJob((prev) => ({ ...prev, [targetJob.id]: data.diagnostics }));
      setAiProviderNotice(`Live Groq AI diagnostics completed for ${targetJob.companyName}.`);
    } catch {
      setAiProviderNotice(
        `Instant local diagnostics active for ${targetJob.companyName} (Groq fallback).`
      );
    } finally {
      setAiLoading(false);
    }
  };

  // Action: Rewrite Flagged Bullet via Groq AI (No Hallucinations)
  const handleRewriteBullet = async (flag) => {
    if (!targetJob) return;
    setRewritingFlagId(flag.id);
    try {
      const res = await fetch('/api/ai/rewrite-bullet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bullet: flag.sourceText, jd: targetJob }),
      });
      const data = await res.json();
      if (res.ok && data.ok && Array.isArray(data.rewrites) && data.rewrites.length > 0) {
        setRewritesByFlagId((prev) => ({ ...prev, [flag.id]: data.rewrites }));
      } else {
        setRewritesByFlagId((prev) => ({
          ...prev,
          [flag.id]: generateFallbackBulletRewrites(flag.sourceText, targetJob),
        }));
      }
    } catch {
      setRewritesByFlagId((prev) => ({
        ...prev,
        [flag.id]: generateFallbackBulletRewrites(flag.sourceText, targetJob),
      }));
    } finally {
      setRewritingFlagId(null);
    }
  };

  const handleApplyBulletRewrite = (flag, rewrittenText) => {
    if (flag.section === 'Experience') {
      const nextExp = (student.experiences || []).map((e) =>
        e.id === flag.targetId ? { ...e, highlights: rewrittenText } : e
      );
      onUpdateStudent(student.id, { experiences: nextExp });
    } else if (flag.section === 'Project') {
      const nextPrj = (student.projects || []).map((p) =>
        p.id === flag.targetId ? { ...p, description: rewrittenText } : p
      );
      onUpdateStudent(student.id, { projects: nextPrj });
    }
    setRewritesByFlagId((prev) => {
      const copy = { ...prev };
      delete copy[flag.id];
      return copy;
    });
  };

  // Action: GitHub Link Auditor
  const handleAuditGithub = async () => {
    const urls = [student.githubUrl].filter(Boolean);
    if (urls.length === 0) return;
    setAuditingGithub(true);
    try {
      const res = await fetch('/api/audit-github', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ urls }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setGithubAuditResults(data.results || []);
      }
    } catch {
      setGithubAuditResults([
        {
          url: urls[0],
          status: 'unchecked',
          repoExists: false,
          hasReadme: false,
          note: 'Could not reach GitHub auditor service.',
        },
      ]);
    } finally {
      setAuditingGithub(false);
    }
  };

  // Prompt for mandatory PDF upload ONLY during initial first registration
  const needsFirstResumeUpload =
    Boolean(student.requiresInitialResume) &&
    !student.resumeVerified &&
    (!student.resumeChunks || student.resumeChunks.length === 0);

  if (needsFirstResumeUpload) {
    return (
      <div className="flex min-h-[70vh] w-full items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
        <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            First-Time Student Setup
          </span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome, {student.name} — Upload Your Resume to Unlock the Portal
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Before exploring company eligibility, AI resume tailoring, or applying to jobs, upload
            your <strong>.pdf</strong> or <strong>.docx</strong> resume. We will preserve the
            original content, chunk it into vectors, compute embeddings, and auto-fill your Master
            Profile details (CGPA, projects, internships, and skills).
          </p>

          <label className="mt-6 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-8 text-center transition hover:border-emerald-500 hover:bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/20">
            <Upload className="h-8 w-8 text-emerald-600" />
            <span className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
              Click to Upload Resume PDF (.pdf only)
            </span>
            <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Max 5 MB • Automatically chunks, embeds &amp; stores PDF on first login
            </span>
            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>

          {uploadError && (
            <p className="mt-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm font-medium text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              {uploadError}
            </p>
          )}
          {uploadNotice && (
            <p className="mt-4 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
              {uploadNotice}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full px-4 py-4 sm:px-6 lg:px-8">
      {/* Compact Full-Width Student Context Strip */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-2xs xl:flex-row xl:items-center dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900 dark:text-white">
            Hi, {student.name}
          </h1>
          <span className="hidden h-4 w-px bg-slate-200 sm:inline-block dark:bg-slate-700" />
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              CGPA <strong className="font-mono text-slate-900 dark:text-white">{student.cgpa}</strong>
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {student.branchCode || 'CSE'} • Batch {student.batch || '2027'}
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {student.backlogs ?? 0} Active Backlogs
            </span>
            <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {(student.projects || []).length} Master Projects
            </span>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              {student.verifiedSkills.length} Skills
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {view !== 'analyzer' ? (
            <button
              type="button"
              onClick={() => setView('analyzer')}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              <Sparkles className="h-4 w-4" />
              <span>Analyze &amp; Tailor Resume</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setView('prep')}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Calendar className="h-4 w-4 text-emerald-600" />
              <span>View 1-Week Prep Plan →</span>
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: COMPANIES & AUTO-ELIGIBILITY                                   */}
      {/* ===================================================================== */}
      {view === 'companies' && (
        <div className="mt-4 space-y-4">
          {/* Unified Header + Search + Filter Toolbar (Zero Wasted Space) */}
          <div className="grid grid-cols-1 items-center gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 xl:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
            <div className="xl:col-span-4">
              <h2 className="text-[17px] font-bold text-slate-900 dark:text-white">
                Registered Companies &amp; Eligibility
              </h2>
              <p className="text-[13px] text-slate-500 dark:text-slate-400">
                Auto-checked against your CGPA, branch, batch &amp; backlogs.
              </p>
            </div>

            <div className="relative xl:col-span-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search company, role, or skill..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-3 text-[13.5px] text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-start gap-2 xl:col-span-4 xl:justify-end">
              {[
                { id: 'all', label: `All (${enrichedCompanies.length})` },
                {
                  id: 'eligible',
                  label: `Eligible (${enrichedCompanies.filter((c) => c.eligibility.eligible).length})`,
                },
                { id: 'bestfit', label: 'Best Fit Ranked' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setCompanyFilter(btn.id)}
                  className={`rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition ${
                    companyFilter === btn.id
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-4 ${
              filteredCompanies.length === 1
                ? 'md:grid-cols-2'
                : filteredCompanies.length === 2 || filteredCompanies.length === 4
                ? 'md:grid-cols-2'
                : 'md:grid-cols-2 xl:grid-cols-3'
            }`}
          >
            {filteredCompanies.map(({ jd, match, eligibility }, idx) => {
              const existingApp = studentApps.find((a) => a.jdId === jd.id);
              return (
                <div
                  key={jd.id}
                  className="flex h-full flex-col justify-between gap-3.5 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <CompanyLogo companyName={jd.companyName} size={38} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {companyFilter === 'bestfit' && (
                              <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-emerald-600">
                                #{idx + 1} Best Fit
                              </span>
                            )}
                            <span className="rounded-md bg-[#E7F0FA] px-2.5 py-0.5 text-[12px] font-semibold text-[#0A65CC] dark:bg-indigo-950/60 dark:text-indigo-300">
                              {jd.companyName}
                            </span>
                            {eligibility.eligible ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Eligible
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11.5px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                                <AlertTriangle className="h-3 w-3" />
                                Ineligible
                              </span>
                            )}
                          </div>

                          <h3 className="mt-1.5 text-[16.5px] font-bold leading-snug text-slate-900 dark:text-white">
                            {jd.jobRole}
                          </h3>

                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                              <IndianRupee className="h-3.5 w-3.5" />
                              {jd.packageLpa}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" />
                              {jd.location}
                            </span>
                            <span className="font-mono text-[12px]">
                              Cutoff {jd.minCgpa || 7.0}+
                            </span>
                          </div>
                        </div>
                      </div>

                      <CircularProgress value={match.fitScore} size={62} strokeWidth={6} />
                    </div>

                    {/* Required Skills Match Snapshot (fills card cleanly) */}
                    <div className="flex flex-wrap gap-1.5">
                      {jd.requiredSkills.map((skill) => {
                        const matched = match.matchingSkills.some(
                          (m) => m.toLowerCase() === skill.toLowerCase()
                        );
                        return (
                          <span
                            key={skill}
                            className={`rounded-lg px-2 py-0.5 text-[11.5px] font-medium ${
                              matched
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {matched ? '✓ ' : ''}
                            {skill}
                          </span>
                        );
                      })}
                    </div>

                    {!eligibility.eligible && (
                      <p className="rounded-lg bg-rose-50 px-3 py-1.5 text-[12.5px] font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                        {eligibility.reasons.join(' • ')}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <span className="text-[12.5px] font-medium text-slate-500 dark:text-slate-400">
                      {match.matchingSkills.length}/{jd.requiredSkills.length} must-have matched
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetJobId(jd.id);
                          setView('analyzer');
                        }}
                        className="rounded-xl bg-[#0A65CC] px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-[#0854A8]"
                      >
                        Analyze &amp; Tailor →
                      </button>

                      {!existingApp ? (
                        <button
                          type="button"
                          disabled={!eligibility.eligible}
                          onClick={() => onUpsertApplication(student.id, jd.id, 'Applied')}
                          className="rounded-xl border border-slate-200 px-3 py-1.5 text-[13px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700 dark:text-slate-200"
                        >
                          Apply
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setView('applications')}
                          className="rounded-xl bg-slate-100 px-3 py-1.5 text-[13px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          Track
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Fill orphan grid slot so desktop 2-col / 3-col never ends with an empty blank cell */}
            {(filteredCompanies.length === 1 || filteredCompanies.length % 3 === 2) && (
              <div className="flex h-full flex-col justify-between gap-4 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/40 p-5 dark:border-emerald-800/70 dark:bg-emerald-950/20">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    Readiness Overview
                  </span>
                  <h3 className="mt-2.5 text-[16.5px] font-bold text-slate-900 dark:text-white">
                    Unlock Higher Fit Scores Across All Roles
                  </h3>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-slate-600 dark:text-slate-300">
                    You currently qualify for{' '}
                    <strong>
                      {enrichedCompanies.filter((c) => c.eligibility.eligible).length} of{' '}
                      {enrichedCompanies.length}
                    </strong>{' '}
                    active hiring drives. Tailor your 1-page ATS resume or run Groq AI bullet rewrites
                    to boost shortlisting odds.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setView('analyzer')}
                    className="rounded-xl bg-emerald-600 px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-emerald-700"
                  >
                    Open Resume &amp; AI Tailor →
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('prep')}
                    className="rounded-xl border border-emerald-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-emerald-800 hover:bg-emerald-50 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300"
                  >
                    View 1-Week Prep
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SPLIT-SCREEN RESUME ANALYZER & 1-PAGE TAILOR WORKSPACE         */}
      {/* ===================================================================== */}
      {view === 'analyzer' && targetJob && activeDiagnostics && (
        <div className="mt-6 space-y-5">
          {/* Top Company Selector & Groq Action Bar */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 lg:flex-row lg:items-center dark:border-slate-800 dark:bg-slate-900">
            <div className="flex-1">
              <label
                htmlFor="analyzer-jd-select"
                className="block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
              >
                Tailoring Resume Against Target Company &amp; Role
              </label>
              <select
                id="analyzer-jd-select"
                value={targetJob.id}
                onChange={(e) => setTargetJobId(e.target.value)}
                className="mt-1.5 w-full max-w-xl rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-[15px] font-semibold text-slate-900 outline-none focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {activeJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.companyName} — {j.jobRole} ({j.packageLpa})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleRunGroqDiagnostics}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <Sparkles className="h-4 w-4" />
                <span>{aiLoading ? 'Analyzing with Groq...' : 'Run Groq AI Analysis'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setLeftPanelMode('tailored');
                  setTimeout(() => window.print(), 150);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                <Printer className="h-4 w-4" />
                <span>Export 1-Page ATS PDF</span>
              </button>
            </div>
          </div>

          {aiProviderNotice && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200">
              {aiProviderNotice}
            </div>
          )}

          {/* SPLIT-SCREEN WORKSPACE: LEFT = MASTER PROFILE / 1-PAGE TAILOR | RIGHT = DIAGNOSTICS */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
            {/* LEFT PANEL: MASTER PROFILE & 1-PAGE ATS TAILOR */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 xl:col-span-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {leftPanelMode === 'profile'
                      ? 'Master Profile & Projects'
                      : `Tailored 1-Page ATS Resume (${targetJob.companyName})`}
                  </h2>
                  <p className="text-[13px] text-slate-500 dark:text-slate-400">
                    {leftPanelMode === 'profile'
                      ? 'Store all projects & edits here. AI selects the top ones per company.'
                      : 'Single-column ATS format selecting your top 3 matching projects.'}
                  </p>
                </div>

                <div className="inline-flex rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-slate-800 dark:bg-slate-950">
                  <button
                    type="button"
                    onClick={() => setLeftPanelMode('profile')}
                    className={`rounded-full px-3.5 py-1 text-[13px] font-semibold transition ${
                      leftPanelMode === 'profile'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Master Profile
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftPanelMode('tailored')}
                    className={`rounded-full px-3.5 py-1 text-[13px] font-semibold transition ${
                      leftPanelMode === 'tailored'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    1-Page Preview
                  </button>
                </div>
              </div>

              {/* ATS Score Positioned Leftmost Below Header */}
              <div className="mt-4 flex items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                <CircularProgress
                  value={activeDiagnostics.subScores?.atsClarity ?? activeDiagnostics.overallScore}
                  size={66}
                  strokeWidth={6}
                  tone="auto"
                />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    ATS Score
                  </p>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    {targetJob.companyName} — {targetJob.jobRole}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {student.resumeChunks?.length || 0} chunks preserved • ATS clarity &amp; readiness
                  </p>
                </div>
              </div>

              {leftPanelMode === 'profile' ? (
                <div className="mt-5 space-y-5">
                  {/* PDF Resume Upload & Replacement */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-950/60">
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        {student.resumePdfName
                          ? `Stored PDF: ${student.resumePdfName}`
                          : 'Import PDF Resume (.pdf only)'}
                      </p>
                      <p className="text-xs text-slate-500">
                        Retains original PDF &amp; re-chunks into Master Profile JSON on replacement.
                      </p>
                    </div>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-emerald-600">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{student.resumePdfName ? 'Replace PDF' : 'Upload PDF'}</span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {uploadError && (
                    <p className="text-sm font-medium text-rose-600">{uploadError}</p>
                  )}
                  {uploadNotice && (
                    <p className="text-sm font-medium text-emerald-700">{uploadNotice}</p>
                  )}

                  {/* Uploaded Resume Preview on Left with Red-Line AI Plagiarism Highlighting & Chunking Status */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-slate-800">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          Uploaded Resume &amp; AI-Plagiarism View
                        </p>
                        <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                          Chunking preserved ({student.resumeChunks?.length || 0} chunks) •{' '}
                          <span className={activePlagiarismSegments.length > 0 ? 'font-semibold text-red-600 dark:text-red-400' : ''}>
                            {activePlagiarismSegments.length} AI-plagiarized section(s)
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={plagiarismScanning}
                          onClick={() => handleDetectPlagiarism()}
                          className="rounded-lg border border-red-600/40 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60 dark:border-red-500/40 dark:bg-slate-900 dark:text-red-300"
                        >
                          {plagiarismScanning ? 'Scanning...' : 'Scan Plagiarism'}
                        </button>
                        {activePlagiarismSegments.length > 0 && (
                          <button
                            type="button"
                            onClick={handleRemovePlagiarizedSections}
                            className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-red-700"
                          >
                            Remove Flagged
                          </button>
                        )}
                      </div>
                    </div>

                    {renderFormattedResumeSheet(true)}
                  </div>

                  {/* Personal & Academic Eligibility Fields */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-500">CGPA</label>
                      <input
                        type="text"
                        value={student.cgpa}
                        onChange={(e) => onUpdateStudent(student.id, { cgpa: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500">Branch</label>
                      <input
                        type="text"
                        value={student.branchCode || 'CSE'}
                        onChange={(e) =>
                          onUpdateStudent(student.id, { branchCode: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500">Batch</label>
                      <input
                        type="text"
                        value={student.batch || '2027'}
                        onChange={(e) => onUpdateStudent(student.id, { batch: e.target.value })}
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500">Backlogs</label>
                      <input
                        type="number"
                        min={0}
                        value={student.backlogs ?? 0}
                        onChange={(e) =>
                          onUpdateStudent(student.id, { backlogs: Number(e.target.value) || 0 })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* GitHub & Portfolio URL */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-500">
                        GitHub Repo URL (Audited)
                      </label>
                      <input
                        type="url"
                        value={student.githubUrl || ''}
                        onChange={(e) =>
                          onUpdateStudent(student.id, { githubUrl: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-500">
                        Portfolio URL
                      </label>
                      <input
                        type="url"
                        value={student.portfolioUrl || ''}
                        onChange={(e) =>
                          onUpdateStudent(student.id, { portfolioUrl: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>

                  {/* Indian Mobile Phone */}
                  <div>
                    <label
                      htmlFor="student-profile-phone"
                      className="block text-xs font-medium text-slate-500"
                    >
                      Phone Number (India)
                    </label>
                    <input
                      id="student-profile-phone"
                      type="tel"
                      inputMode="numeric"
                      value={student.phone || ''}
                      placeholder="+91 98765 43210"
                      onChange={(e) =>
                        onUpdateStudent(student.id, { phone: e.target.value })
                      }
                      onBlur={(e) => {
                        if (extractIndianMobileDigits(e.target.value)) {
                          onUpdateStudent(student.id, {
                            phone: normalizeIndianPhone(e.target.value),
                          });
                        }
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>

                  {/* Skills Editor */}
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Master Skills ({student.verifiedSkills.length})
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {student.verifiedSkills.map((skill) => (
                        <SkillChip
                          key={skill}
                          label={skill}
                          variant="indigo"
                          onRemove={() =>
                            onUpdateStudent(student.id, {
                              verifiedSkills: student.verifiedSkills.filter((s) => s !== skill),
                            })
                          }
                        />
                      ))}
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <input
                        type="text"
                        value={newSkill}
                        onChange={(e) => setNewSkill(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && newSkill.trim()) {
                            e.preventDefault();
                            if (!student.verifiedSkills.includes(newSkill.trim())) {
                              onUpdateStudent(student.id, {
                                verifiedSkills: [...student.verifiedSkills, newSkill.trim()],
                              });
                            }
                            setNewSkill('');
                          }
                        }}
                        placeholder="Add skill (e.g. PyTorch, GraphQL)..."
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (newSkill.trim() && !student.verifiedSkills.includes(newSkill.trim())) {
                            onUpdateStudent(student.id, {
                              verifiedSkills: [...student.verifiedSkills, newSkill.trim()],
                            });
                            setNewSkill('');
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold dark:border-slate-700"
                      >
                        <Plus className="h-4 w-4" /> Add
                      </button>
                    </div>
                  </div>

                  {/* Internships / Experience Bullets */}
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                      Experience &amp; Internships
                    </p>
                    <div className="mt-2 space-y-2.5">
                      {(student.experiences || []).map((exp, idx) => (
                        <div
                          key={exp.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                        >
                          <div className="flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-white">
                            <span>
                              {exp.role} • {exp.org}
                            </span>
                            <span className="font-mono text-xs text-slate-500">{exp.duration}</span>
                          </div>
                          <textarea
                            value={exp.highlights}
                            onChange={(e) => {
                              const next = [...student.experiences];
                              next[idx] = { ...exp, highlights: e.target.value };
                              onUpdateStudent(student.id, { experiences: next });
                            }}
                            rows={2}
                            className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2 text-[13.5px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* All Projects (>1 page allowed in Master Profile) */}
                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                        All Master Projects ({(student.projects || []).length})
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateStudent(student.id, {
                            projects: [
                              ...(student.projects || []),
                              {
                                id: `prj-${Date.now()}`,
                                title: 'New Project',
                                tech: ['Python'],
                                description: 'Worked on API features for users.',
                              },
                            ],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Project
                      </button>
                    </div>
                    <div className="mt-2 space-y-2.5">
                      {(student.projects || []).map((prj, idx) => (
                        <div
                          key={prj.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <input
                              value={prj.title}
                              onChange={(e) => {
                                const next = [...student.projects];
                                next[idx] = { ...prj, title: e.target.value };
                                onUpdateStudent(student.id, { projects: next });
                              }}
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateStudent(student.id, {
                                  projects: student.projects.filter((p) => p.id !== prj.id),
                                })
                              }
                              className="p-1 text-slate-400 hover:text-rose-600"
                              aria-label="Delete project"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <textarea
                            value={prj.description}
                            onChange={(e) => {
                              const next = [...student.projects];
                              next[idx] = { ...prj, description: e.target.value };
                              onUpdateStudent(student.id, { projects: next });
                            }}
                            rows={2}
                            className="mt-2 w-full rounded-lg border border-slate-200 bg-white p-2 text-[13.5px] text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* 1-PAGE ATS-FRIENDLY SINGLE-COLUMN PRINTABLE RESUME PREVIEW */
                renderFormattedResumeSheet(false)
              )}
            </div>

            {/* RIGHT PANEL: COMPANY DIAGNOSTICS, RED FLAGS & GROQ BULLET REWRITER */}
            <div className="space-y-4 xl:col-span-7">
              {/* Row 1: 4 Weighted Sub-Scores + Missing Keywords side-by-side */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 md:col-span-7 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5 dark:border-slate-800">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600">
                        Company-Specific Diagnostics
                      </span>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {targetJob.companyName} — {targetJob.jobRole}
                      </h3>
                    </div>
                    <CircularProgress
                      value={activeDiagnostics.overallScore}
                      size={66}
                      strokeWidth={6}
                      tone="emerald"
                    />
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <CircularProgress
                      value={activeDiagnostics.subScores.hardSkills}
                      size={58}
                      strokeWidth={5}
                      label="Hard Skills"
                      tone="indigo"
                    />
                    <CircularProgress
                      value={activeDiagnostics.subScores.projectRelevance}
                      size={58}
                      strokeWidth={5}
                      label="Projects"
                      tone="emerald"
                    />
                    <CircularProgress
                      value={activeDiagnostics.subScores.experienceAlignment}
                      size={58}
                      strokeWidth={5}
                      label="Experience"
                      tone="sky"
                    />
                    <CircularProgress
                      value={activeDiagnostics.subScores.atsClarity}
                      size={58}
                      strokeWidth={5}
                      label="ATS Clarity"
                      tone="amber"
                    />
                  </div>
                </div>

                {/* Missing Keywords: Must-Have vs Nice-to-Have */}
                <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 md:col-span-5 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Missing Keywords
                    </h3>
                    <div className="mt-3 space-y-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-600">
                          Must-Have (Core JD)
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {activeDiagnostics.missingKeywords.mustHave.length === 0 ? (
                            <span className="text-xs font-medium text-emerald-700">
                              All Must-Have skills present!
                            </span>
                          ) : (
                            activeDiagnostics.missingKeywords.mustHave.map((k) => (
                              <SkillChip key={k} label={k} variant="missing" />
                            ))
                          )}
                        </div>
                      </div>
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Nice-to-Have (Bonus)
                        </p>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {activeDiagnostics.missingKeywords.niceToHave.length === 0 ? (
                            <span className="text-xs text-slate-500">None missing</span>
                          ) : (
                            activeDiagnostics.missingKeywords.niceToHave.map((k) => (
                              <SkillChip key={k} label={k} variant="neutral" />
                            ))
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* AI-Plagiarized Sections Rewrite Option on Right Side */}
              {activePlagiarismSegments.length > 0 && (
                <div className="rounded-2xl border border-red-200 bg-white p-5 dark:border-red-900/50 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Rewrite AI-Plagiarized Sections
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Rewrite the red-highlighted phrases from your left resume into concise, authentic impact lines.
                      </p>
                    </div>
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                      {activePlagiarismSegments.length} Highlighted
                    </span>
                  </div>

                  <div className="mt-3.5 space-y-3">
                    {activePlagiarismSegments.map((seg, segIdx) => {
                      const segKey = `${student.id}:plag:${segIdx}:${seg.text.toLowerCase()}`;
                      const matchedLine =
                        resumeLines.find((ln) => ln.toLowerCase().includes(seg.text.toLowerCase())) ||
                        seg.text;
                      const options = plagiarismRewritesByKey[segKey];

                      return (
                        <div
                          key={segKey}
                          className="rounded-xl border border-red-200 bg-red-50/40 p-3.5 dark:border-red-900/50 dark:bg-red-950/20"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex-1 border-l-4 border-red-600 pl-3">
                              <p className="text-xs font-semibold text-red-700 dark:text-red-300">
                                Flagged AI Phrasing: &ldquo;{seg.text}&rdquo;
                              </p>
                              <p className="mt-1 font-mono text-xs text-slate-700 dark:text-slate-300">
                                {matchedLine}
                              </p>
                            </div>
                            <button
                              type="button"
                              disabled={rewritingPlagiarismKey === segKey}
                              onClick={() => handleRewritePlagiarizedLine(segKey, matchedLine)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
                            >
                              <Wand2 className="h-3.5 w-3.5" />
                              <span>
                                {rewritingPlagiarismKey === segKey ? 'Rewriting...' : 'Rewrite Plagiarized Text'}
                              </span>
                            </button>
                          </div>

                          {options && (
                            <div className="mt-3 space-y-2 border-t border-red-200/70 pt-3 dark:border-red-900/50">
                              {options.map((rw, rIdx) => (
                                <div
                                  key={rIdx}
                                  className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-900"
                                >
                                  <div>
                                    <span className="text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                                      {rw.angle}
                                    </span>
                                    <p className="text-[13px] text-slate-800 dark:text-slate-200">
                                      {rw.text}
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleApplyPlagiarismRewrite(matchedLine, seg.text, rw.text, segKey)
                                    }
                                    className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                  >
                                    Apply Rewrite
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Mistake & Red-Flag Detector + Anti-Hallucination Bullet Rewriter */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Mistake Detector &amp; Groq Bullet Rewriter
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Flags weak verbs, unquantified impact &amp; ATS clutter. Never invents fake metrics.
                    </p>
                  </div>
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                    {activeDiagnostics.redFlags.length} Flag(s)
                  </span>
                </div>

                <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {activeDiagnostics.redFlags.map((flag) => {
                    const rewrites = rewritesByFlagId[flag.id];
                    return (
                      <div
                        key={flag.id}
                        className={`rounded-xl border border-amber-200/80 bg-amber-50/40 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20 ${
                          rewrites ? 'md:col-span-2' : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex-1">
                            <span className="rounded bg-amber-100 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                              {flag.section} • {flag.category.replace('_', ' ')}
                            </span>
                            <p className="mt-1.5 text-sm font-medium text-slate-900 dark:text-white">
                              {flag.issue}
                            </p>
                            <p className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-400">
                              &ldquo;{flag.sourceText}&rdquo;
                            </p>
                          </div>

                          {flag.category !== 'formatting' && (
                            <button
                              type="button"
                              disabled={rewritingFlagId === flag.id}
                              onClick={() => handleRewriteBullet(flag)}
                              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-emerald-600"
                            >
                              <Wand2 className="h-3.5 w-3.5" />
                              <span>
                                {rewritingFlagId === flag.id ? 'Rewriting...' : 'Rewrite with AI'}
                              </span>
                            </button>
                          )}
                        </div>

                        {rewrites && (
                          <div className="mt-3 space-y-2 border-t border-amber-200/70 pt-3 dark:border-amber-900/50">
                            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                              Choose a stronger metric-oriented rewrite (replace [X%] with your real figures):
                            </p>
                            {rewrites.map((rw, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center dark:border-slate-700 dark:bg-slate-900"
                              >
                                <div>
                                  <span className="text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                                    {rw.angle}
                                  </span>
                                  <p className="text-[13px] text-slate-800 dark:text-slate-200">
                                    {rw.text}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleApplyBulletRewrite(flag, rw.text)}
                                  className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  Apply
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* GitHub Link Auditor */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <GitBranch className="h-5 w-5 text-slate-700 dark:text-slate-200" />
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        GitHub Link &amp; README Auditor
                      </h3>
                      <p className="text-xs text-slate-500">
                        Checks that repo URLs resolve and contain a valid README.md.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={auditingGithub}
                    onClick={handleAuditGithub}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    {auditingGithub ? 'Auditing...' : 'Verify GitHub Link'}
                  </button>
                </div>

                {githubAuditResults.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {githubAuditResults.map((res) => (
                      <div
                        key={res.url}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950"
                      >
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-xs text-[#0A65CC] hover:underline"
                        >
                          <span>{res.url}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                            res.status === 'verified'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {res.note}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Bottom-Right Balanced Row: Target JD Selection + Quick Prep Preview (Zero Blank Space) */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {/* Card A: Target JD & Auto-Selected Projects */}
                <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Target JD &amp; 1-Page Project Selection
                      </h3>
                      <span className="rounded-md bg-[#E7F0FA] px-2 py-0.5 text-[11px] font-semibold text-[#0A65CC] dark:bg-indigo-950/60 dark:text-indigo-300">
                        {targetJob.packageLpa}
                      </span>
                    </div>
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {targetJob.jdFullText}
                    </p>

                    <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-800">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Auto-Picked for 1-Page ATS PDF ({tailoredTopProjects.length}/3)
                      </p>
                      {tailoredTopProjects.length === 0 ? (
                        <p className="mt-1 text-xs text-slate-500">
                          Add projects in your Master Profile on the left so AI can rank and select the top 3 for {targetJob.companyName}.
                        </p>
                      ) : (
                        <ul className="mt-1.5 space-y-1">
                          {tailoredTopProjects.map((pr, idx) => (
                            <li
                              key={pr.id}
                              className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300"
                            >
                              <span className="truncate font-medium">
                                {idx + 1}. {pr.title}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] text-emerald-600">
                                {(pr.tech || []).slice(0, 2).join(', ')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setLeftPanelMode('tailored')}
                    className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    Preview 1-Page Tailored Resume →
                  </button>
                </div>

                {/* Card B: Quick Actionable Prep & Top Questions Preview */}
                <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Quick Prep &amp; Interview Preview
                      </h3>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        {activeDiagnostics.interviewQuestions.length} Qs Ready
                      </span>
                    </div>

                    <div className="mt-3 space-y-2">
                      {activeDiagnostics.interviewQuestions.slice(0, 2).map((iq, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 dark:border-slate-800 dark:bg-slate-950/60"
                        >
                          <span className="text-[10.5px] font-semibold uppercase text-[#0A65CC] dark:text-indigo-400">
                            {iq.type} • {iq.topic}
                          </span>
                          <p className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-800 dark:text-slate-200">
                            {iq.question}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setView('prep')}
                    className="mt-4 w-full rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                  >
                    Open 1-Week Roadmap &amp; All 10 Questions →
                  </button>
                </div>
              </div>

              {/* Actionable 1-Week Roadmap & Project Mini-Feature */}
              {activeDiagnostics.microRoadmap && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        1-Week Placement Action Plan ({targetJob.companyName})
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Targeted checklist &amp; mini-feature to close gaps before your {targetJob.jobRole} round.
                      </p>
                    </div>
                    <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                      {activeDiagnostics.microRoadmap.checklist?.length || 0} Steps
                    </span>
                  </div>

                  <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(activeDiagnostics.microRoadmap.checklist || []).map((step, sIdx) => (
                      <div
                        key={sIdx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <span className="font-mono text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-400">
                          {step.day}
                        </span>
                        <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                          {step.task}
                        </p>
                      </div>
                    ))}
                  </div>

                  {activeDiagnostics.microRoadmap.projectMiniFeature && (
                    <div className="mt-3 rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/25">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                        Recommended Mini-Feature • {activeDiagnostics.microRoadmap.projectMiniFeature.targetProject}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                        {activeDiagnostics.microRoadmap.projectMiniFeature.featureTitle}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {activeDiagnostics.microRoadmap.projectMiniFeature.description}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Bottom-Right Balanced Grid: Indexed Vector Chunks + ATS Readiness Breakdown */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Indexed Resume Chunks
                    </h3>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {(student.resumeChunks || []).length} Chunks
                    </span>
                  </div>
                  <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                    {(student.resumeChunks || []).length === 0 ? (
                      <p className="text-xs leading-relaxed text-slate-500">
                        Upload a PDF on the left to inspect indexed LangChain text chunks used for semantic matching.
                      </p>
                    ) : (
                      (student.resumeChunks || []).map((chunk, cIdx) => (
                        <div
                          key={cIdx}
                          className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-300"
                        >
                          <span className="font-mono text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                            Chunk #{cIdx + 1}
                          </span>
                          <p className="mt-0.5 line-clamp-3 leading-relaxed">{chunk}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      ATS Readiness &amp; Profile Integrity
                    </h3>
                    <span className="font-mono text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {activeDiagnostics.subScores?.atsClarity ?? activeDiagnostics.overallScore}%
                    </span>
                  </div>
                  <div className="mt-3 space-y-2 text-xs">
                    {[
                      {
                        label: 'Contact & Indian Phone Verified',
                        ok: Boolean(student.email && student.phone),
                        detail: student.phone || 'Add +91 number',
                      },
                      {
                        label: 'Single-Column ATS Layout & PDF',
                        ok: Boolean(student.resumePdfName || (student.resumeChunks || []).length > 0),
                        detail: student.resumePdfName || 'Master Profile Ready',
                      },
                      {
                        label: 'AI-Plagiarism Scan Clean',
                        ok: activePlagiarismSegments.length === 0,
                        detail:
                          activePlagiarismSegments.length === 0
                            ? 'No boilerplate flagged'
                            : `${activePlagiarismSegments.length} highlighted`,
                      },
                      {
                        label: 'Matched JD Core Skills',
                        ok: activeDiagnostics.missingKeywords.mustHave.length === 0,
                        detail: `${Math.max(
                          0,
                          (targetJob.requiredSkills || []).length - activeDiagnostics.missingKeywords.mustHave.length
                        )}/${(targetJob.requiredSkills || []).length} matched`,
                      },
                    ].map((row, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/50"
                      >
                        <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-200">
                          {row.ok ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          )}
                          {row.label}
                        </span>
                        <span className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {row.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: ACTIONABLE SKILL-GAP & INTERVIEW PREP MODULE                   */}
      {/* ===================================================================== */}
      {view === 'prep' && targetJob && activeDiagnostics && (
        <div className="mt-6 space-y-6">
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-[18px] font-bold text-slate-900 dark:text-white">
                1-Week Micro-Roadmap &amp; Company Interview Predictor
              </h2>
              <p className="mt-0.5 text-[14px] text-slate-500 dark:text-slate-400">
                Actionable 7-day learning plan, a project mini-feature to prove skills, and 10
                tailored interview questions.
              </p>
            </div>
            <select
              value={targetJob.id}
              onChange={(e) => setTargetJobId(e.target.value)}
              aria-label="Select company for prep"
              className="rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {activeJobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.companyName} — {j.jobRole}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
            {/* 1-Week Micro-Roadmap (2-3 col grid) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-emerald-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  1-Week Skill-Gap Micro-Roadmap
                </h3>
              </div>
              <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {activeDiagnostics.microRoadmap.checklist.map((item, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60"
                  >
                    <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                      {item.day}
                    </span>
                    <p className="mt-1 text-[13.5px] leading-snug text-slate-800 dark:text-slate-200">
                      {item.task}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Project Mini-Feature */}
            <div className="flex flex-col justify-between rounded-2xl border border-indigo-200 bg-indigo-50/40 p-5 lg:col-span-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                  Suggested Mini-Feature for Proof of Skill
                </span>
                <h3 className="mt-1.5 text-base font-bold text-slate-900 dark:text-white">
                  {activeDiagnostics.microRoadmap.projectMiniFeature.featureTitle}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {activeDiagnostics.microRoadmap.projectMiniFeature.description}
                </p>
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-indigo-200/70 pt-3 text-xs font-semibold text-indigo-700 dark:border-indigo-900/40 dark:text-indigo-300">
                <span>Target: {targetJob.companyName}</span>
                <button
                  type="button"
                  onClick={() => setView('analyzer')}
                  className="hover:underline"
                >
                  Update in Master Profile →
                </button>
              </div>
            </div>
          </div>

          {/* 10 Tailored Technical & Behavioral Interview Questions (2-Column Grid) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-5 w-5 text-[#0A65CC]" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  10 Predicted {targetJob.companyName} Interview Questions
                </h3>
              </div>
              <button
                type="button"
                disabled={aiLoading}
                onClick={handleRunGroqDiagnostics}
                className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                {aiLoading ? 'Refreshing...' : 'Refresh with Groq AI'}
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {activeDiagnostics.interviewQuestions.map((iq, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/50"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-400">
                      Q{idx + 1}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold ${
                        iq.type === 'Technical'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {iq.type} • {iq.topic}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[14px] font-semibold text-slate-900 dark:text-white">
                    {iq.question}
                  </p>
                  <p className="mt-1 text-[12.5px] text-slate-500 dark:text-slate-400">
                    Why asked: {iq.whyAsked}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: APPLICATIONS, HORIZONTAL TIMELINE, FEEDBACK & OFFER MAIL       */}
      {/* ===================================================================== */}
      {view === 'applications' && (
        <div className="mt-6 space-y-5">
          {/* Offer Letter Mail Notification Banner */}
          {offerApps.length > 0 && (
            <div className="space-y-2.5">
              {offerApps.map((app) => {
                const job = jobs.find((j) => j.id === app.jdId);
                if (!job) return null;
                return (
                  <div
                    key={`mail-${app.id}`}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-4 sm:flex-row sm:items-center dark:border-emerald-900/60 dark:bg-emerald-950/30"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                        <Mail className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-[15px] font-semibold text-emerald-950 dark:text-emerald-100">
                          Offer Letter Email Received from {job.companyName}
                        </p>
                        <p className="text-[13.5px] text-emerald-800 dark:text-emerald-300">
                          All interview rounds completed for {job.jobRole} ({job.packageLpa}).
                          {app.offerAccepted ? ' • Offer Accepted!' : ''}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOfferMailAppId(app.id)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
                    >
                      <Mail className="h-4 w-4" />
                      <span>{app.offerAccepted ? 'View Accepted Offer' : 'Open Offer Mail'}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Separate Horizontally Arranged Status Buttons + Summary Stats */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Application status filter"
              className="flex flex-wrap items-center gap-2.5"
            >
              {STATUS_GROUPS.map((group) => {
                const count = studentApps.filter((a) => group.matches(a.stage)).length;
                const isActive = statusFilter === group.id;
                return (
                  <button
                    key={group.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setStatusFilter(group.id)}
                    className={`inline-flex items-center gap-2.5 rounded-xl border px-4 py-2 text-[14px] font-semibold transition ${
                      isActive
                        ? `${group.activeClass} shadow-xs`
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                  >
                    <span className={`h-2.5 w-2.5 rounded-full ${group.dot}`} />
                    <span>{group.label}</span>
                    <span className="rounded-full bg-black/5 px-2 py-0.5 font-mono text-xs font-semibold dark:bg-white/10">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                Total Tracked: <strong className="text-slate-800 dark:text-white">{studentApps.length}</strong>
              </span>
              <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-800 dark:bg-slate-900">
                Offers: <strong className="text-emerald-600">{offerApps.length}</strong>
              </span>
            </div>
          </div>

          {filteredStatusApps.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-slate-900">
              <p className="text-[15px] font-medium text-slate-600 dark:text-slate-300">
                No applications currently in <strong>{statusFilter}</strong>.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredStatusApps.map((app) => {
                const job = jobs.find((j) => j.id === app.jdId);
                if (!job) return null;
                const match = computeHybridMatch(student, job);
                const timeline = app.timeline || buildDefaultTimeline(app.stage);
                const completedCount = timeline.filter((t) => t.done).length;
                const allRoundsDone = timeline.length > 0 && completedCount === timeline.length;
                const currentGroup =
                  STATUS_GROUPS.find((g) => g.matches(app.stage))?.id || 'Waitlist';

                return (
                  <div
                    key={app.id}
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 lg:flex-row lg:items-center dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-3">
                        <CompanyLogo companyName={job.companyName} size={32} />
                        <span className="rounded-lg bg-[#E7F0FA] px-3 py-1 text-[13px] font-semibold text-[#0A65CC] dark:bg-indigo-950/70 dark:text-indigo-300">
                          {job.companyName}
                        </span>
                        <h3 className="text-[17px] font-semibold text-slate-900 dark:text-white">
                          {job.jobRole}
                        </h3>
                        <span className="text-[13.5px] text-slate-500 dark:text-slate-400">
                          {job.packageLpa} • {job.location}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-full bg-emerald-50 px-3 py-1 font-mono text-[13px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          {Math.round(match.fitScore)}% Fit
                        </span>

                        {(allRoundsDone || app.stage === 'Offer') && (
                          <button
                            type="button"
                            onClick={() => setOfferMailAppId(app.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-[13px] font-semibold text-white transition hover:bg-emerald-700"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span>{app.offerAccepted ? 'Offer Accepted' : 'Open Offer Mail'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedAppId(app.id);
                            setNoteDraft(app.notes || '');
                          }}
                          className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                        >
                          Notes &amp; Schedule
                        </button>

                        <select
                          value={currentGroup}
                          onChange={(e) => {
                            const nextGroup = STATUS_GROUPS.find((g) => g.id === e.target.value);
                            if (nextGroup) onMoveApplicationStage(app.id, nextGroup.defaultStage);
                          }}
                          aria-label={`Status for ${job.jobRole}`}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-[13px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                        >
                          {STATUS_GROUPS.map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Recruiter Feedback Box (shown clearly on Rejected / Reviewed applications) */}
                    {app.feedback && (
                      <div
                        className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-[13.5px] ${
                          app.stage === 'Rejected'
                            ? 'border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200'
                            : 'border-emerald-200 bg-emerald-50/60 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200'
                        }`}
                      >
                        <MessageSquare className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <span className="font-semibold">Company Feedback: </span>
                          <span>{app.feedback}</span>
                        </div>
                      </div>
                    )}

                    {[
                      app.scheduledAssessment && {
                        key: 'oa-banner',
                        heading: 'Online Assessment Scheduled',
                        title: app.scheduledAssessment.assessmentType,
                        slot: app.scheduledAssessment.formattedSlot || app.scheduledAssessment.scheduledAt,
                        duration: app.scheduledAssessment.duration,
                        platform: app.scheduledAssessment.platform,
                      },
                      app.scheduledInterview && {
                        key: 'interview-banner',
                        heading: 'Interview Scheduled',
                        title: app.scheduledInterview.assessmentType || app.scheduledInterview.interviewType,
                        slot: app.scheduledInterview.formattedSlot || app.scheduledInterview.scheduledAt,
                        duration: app.scheduledInterview.duration,
                        platform: app.scheduledInterview.platform,
                      },
                    ]
                      .filter(Boolean)
                      .map((item) => (
                        <div
                          key={item.key}
                          className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/80 px-4 py-3 dark:border-indigo-500/30 dark:bg-indigo-950/35"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                              <Check className="h-3.5 w-3.5 stroke-[3] text-emerald-600 dark:text-emerald-400" />
                              {item.heading}
                            </span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 shadow-2xs dark:bg-slate-900 dark:text-indigo-300">
                              {item.duration} • {item.platform}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">
                            {item.title}
                          </p>
                          <p className="mt-0.5 font-mono text-xs text-slate-600 dark:text-slate-300">
                            Date &amp; Time: {item.slot}
                          </p>
                        </div>
                      ))}

                    {/* Horizontal Stepper Timeline */}
                    <div className="mt-5">
                      <div className="mb-3 flex items-center justify-between text-[12px] font-semibold uppercase tracking-wide text-slate-400">
                        <span>Hiring Timeline</span>
                        <span className="font-mono text-slate-600 dark:text-slate-300">
                          {completedCount} / {timeline.length} Completed
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                        {timeline.map((step, idx) => {
                          const isLast = idx === timeline.length - 1;
                          const nextDone = !isLast && timeline[idx + 1]?.done;
                          return (
                            <div key={step.id} className="relative flex flex-col items-center text-center">
                              {!isLast && (
                                <div
                                  className={`absolute left-[55%] top-4 hidden h-0.5 w-[90%] sm:block ${
                                    step.done && nextDone
                                      ? 'bg-emerald-500'
                                      : step.done
                                      ? 'bg-emerald-300 dark:bg-emerald-800'
                                      : 'bg-slate-200 dark:bg-slate-800'
                                  }`}
                                />
                              )}
                              <button
                                type="button"
                                onClick={() => onToggleTimelineStep?.(app.id, step.id)}
                                className="group relative z-10 flex flex-col items-center text-center"
                                title="Click to toggle round completion"
                              >
                                {step.done ? (
                                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white shadow-xs transition group-hover:scale-105">
                                    <Check className="h-4 w-4 stroke-[3]" />
                                  </span>
                                ) : (
                                  <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-slate-300 bg-white text-slate-400 transition group-hover:border-[#0A65CC] dark:border-slate-600 dark:bg-slate-950">
                                    <Circle className="h-3.5 w-3.5" />
                                  </span>
                                )}
                                <span
                                  className={`mt-2 text-[12.5px] leading-snug ${
                                    step.done
                                      ? 'font-semibold text-slate-900 dark:text-white'
                                      : 'font-medium text-slate-400 dark:text-slate-500'
                                  }`}
                                >
                                  {step.label}
                                </span>
                                <span className="mt-0.5 font-mono text-[11px] text-slate-400">
                                  {step.done && step.date ? step.date : 'Pending'}
                                </span>
                                {step.scheduledType && (
                                  <span className="mt-1 inline-block rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                                    {step.scheduledType}
                                    {step.scheduledDuration ? ` • ${step.scheduledDuration}` : ''}
                                  </span>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: NOTES & INTERVIEW SCHEDULER */}
      <Modal
        open={Boolean(selectedApp)}
        onClose={() => setSelectedAppId(null)}
        title={selectedAppJob ? `${selectedAppJob.companyName} — ${selectedAppJob.jobRole}` : ''}
        subtitle={selectedApp ? `Current Stage: ${selectedApp.stage}` : ''}
      >
        {selectedApp && (
          <div className="space-y-5">
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200">
                Prep Notes
              </label>
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                rows={3}
                className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => {
                  onUpdateApplicationNotes(selectedApp.id, noteDraft);
                  setSelectedAppId(null);
                }}
                className="mt-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white dark:bg-emerald-600"
              >
                Save Notes
              </button>
            </div>

            <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Schedule Interview Round
              </p>
              <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  value={interviewRound}
                  onChange={(e) => setInterviewRound(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <input
                  type="datetime-local"
                  value={interviewDate}
                  onChange={(e) => setInterviewDate(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  onScheduleInterview(selectedApp.id, {
                    round: interviewRound,
                    scheduledAt: interviewDate,
                    notes: '',
                  });
                  setSelectedAppId(null);
                }}
                className="mt-3 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white"
              >
                Schedule &amp; Move to Approved
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* MODAL 2: OFFICIAL OFFER LETTER EMAIL FROM COMPANY */}
      <Modal
        open={Boolean(offerMailApp && offerMailJob)}
        onClose={() => setOfferMailAppId(null)}
        title="Official Offer Letter Email"
        subtitle={offerMailJob ? `From ${offerMailJob.companyName} Talent Acquisition` : ''}
      >
        {offerMailApp && offerMailJob && (
          <div className="space-y-5">
            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-4 text-[13.5px] dark:border-slate-800 dark:bg-slate-950">
              <div>
                <span className="font-semibold text-slate-500">From: </span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {offerMailJob.companyName} Careers &lt;offers@
                  {offerMailJob.companyName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com&gt;
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">To: </span>
                <span className="font-mono text-slate-800 dark:text-slate-200">
                  {student.name} &lt;{student.email}&gt;
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-500">Subject: </span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  Offer of Employment: {offerMailJob.jobRole} — {offerMailJob.companyName}
                </span>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 text-[14.5px] leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <p>Dear {student.name},</p>
              <p>
                Congratulations! Following the successful completion of all assessment and interview
                rounds, <strong>{offerMailJob.companyName}</strong> is delighted to extend an official
                offer for the position of <strong>{offerMailJob.jobRole}</strong>.
              </p>
              <div className="rounded-xl bg-slate-50 p-4 text-[13.5px] dark:bg-slate-950">
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Role</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {offerMailJob.jobRole}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Compensation Package</span>
                  <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {offerMailJob.packageLpa}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-slate-500">Location</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {offerMailJob.location}
                  </span>
                </div>
              </div>
              <p className="font-medium text-slate-900 dark:text-white">
                Warm regards,
                <br />
                Talent Acquisition Team, {offerMailJob.companyName}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {offerMailApp.offerAccepted ? (
                <div className="inline-flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <Award className="h-4 w-4" />
                  <span>Offer Accepted — Congratulations!</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onAcceptOffer?.(offerMailApp.id)}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Accept Offer Letter</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setOfferMailAppId(null)}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
