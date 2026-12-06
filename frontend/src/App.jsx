import React, { useEffect, useRef, useState } from 'react';
import {
  INITIAL_ADMINS,
  INITIAL_STUDENTS,
  INITIAL_RECRUITERS,
  INITIAL_JOBS,
  INITIAL_APPLICATIONS,
  buildDefaultTimeline,
} from './data/mockData';
import { computeHybridMatch } from './utils/matchingEngine';
import { normalizeIndianPhone } from './utils/phone';
import { parseJsonResponse } from './utils/api';
import { TopBar } from './components/TopBar';
import { AuthView } from './components/AuthView';
import { StudentPortal } from './components/StudentPortal';
import { RecruiterPortal } from './components/RecruiterPortal';
import { AdminPortal } from './components/AdminPortal';

const JWT_STORAGE_KEY = 'hiretrack_jwt_token';

export function App() {
  const [theme, setTheme] = useState('light');
  const [activeView, setActiveView] = useState('AUTH'); // 'AUTH' | 'STUDENT' | 'RECRUITER' | 'ADMIN'
  const [sessionToken, setSessionToken] = useState(() =>
    typeof window !== 'undefined' ? window.sessionStorage.getItem(JWT_STORAGE_KEY) || '' : ''
  );
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const [admins, setAdmins] = useState(INITIAL_ADMINS);
  const [students, setStudents] = useState(INITIAL_STUDENTS);
  const [recruiters, setRecruiters] = useState(INITIAL_RECRUITERS);
  const [jobs, setJobs] = useState(INITIAL_JOBS);
  const [applications, setApplications] = useState(INITIAL_APPLICATIONS);
  const neonHydratedRef = useRef(false);
  const lastMutationAtRef = useRef(0);
  const lastSyncedSnapshotRef = useRef('');
  const [emailStatusByKey, setEmailStatusByKey] = useState({});
  const [portalTab, setPortalTab] = useState('default');

  const [activeStudentId, setActiveStudentId] = useState(INITIAL_STUDENTS[0].id);
  const [activeRecruiterId, setActiveRecruiterId] = useState(INITIAL_RECRUITERS[0].id);
  const [activeAdminId, setActiveAdminId] = useState(INITIAL_ADMINS[0].id);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  // Enforce strict role-scoped URL hash (#/student, #/recruiter, #/admin)
  useEffect(() => {
    const expectedHash =
      activeView === 'STUDENT'
        ? '#/student'
        : activeView === 'RECRUITER'
        ? '#/recruiter'
        : activeView === 'ADMIN'
        ? '#/admin'
        : '#/';
    if (window.location.hash !== expectedHash) {
      window.location.hash = expectedHash;
    }
    const handleHashGuard = () => {
      if (window.location.hash !== expectedHash) {
        window.location.hash = expectedHash;
      }
    };
    window.addEventListener('hashchange', handleHashGuard);
    return () => window.removeEventListener('hashchange', handleHashGuard);
  }, [activeView]);

  // Hydrate full portal state from Neon PostgreSQL on startup (or seed Neon if empty)
  useEffect(() => {
    let active = true;
    const hydrateFromNeon = async () => {
      try {
        const res = await fetch('/api/db/state');
        const data = await parseJsonResponse(res);
        if (!active) return;
        if (data?.ok && data.state) {
          const nextAdmins =
            Array.isArray(data.state.admins) && data.state.admins.length ? data.state.admins : INITIAL_ADMINS;
          const nextStudents =
            Array.isArray(data.state.students) && data.state.students.length ? data.state.students : INITIAL_STUDENTS;
          const nextRecruiters =
            Array.isArray(data.state.recruiters) && data.state.recruiters.length
              ? data.state.recruiters
              : INITIAL_RECRUITERS;
          const nextJobs =
            Array.isArray(data.state.jobs) && data.state.jobs.length ? data.state.jobs : INITIAL_JOBS;
          const nextApps =
            Array.isArray(data.state.applications) && data.state.applications.length
              ? data.state.applications
              : INITIAL_APPLICATIONS;
          lastSyncedSnapshotRef.current = JSON.stringify({
            admins: nextAdmins,
            students: nextStudents,
            recruiters: nextRecruiters,
            jobs: nextJobs,
            applications: nextApps,
          });
          setAdmins(nextAdmins);
          setStudents(nextStudents);
          setRecruiters(nextRecruiters);
          setJobs(nextJobs);
          setApplications(nextApps);
        } else {
          await fetch('/api/db/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              state: {
                admins: INITIAL_ADMINS,
                students: INITIAL_STUDENTS,
                recruiters: INITIAL_RECRUITERS,
                jobs: INITIAL_JOBS,
                applications: INITIAL_APPLICATIONS,
              },
            }),
          });
        }
      } catch {
        // Fallback cleanly to local state if backend is offline
      } finally {
        if (active) neonHydratedRef.current = true;
      }
    };

    hydrateFromNeon();

    // Real-time multi-tab synchronization for published/updated jobs across portals & front page
    let channel = null;
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      channel = new window.BroadcastChannel('hiretrack_jobs_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'JOBS_UPDATED' && Array.isArray(event.data.jobs)) {
          setJobs(event.data.jobs);
        } else if (event.data?.type === 'STATE_UPDATED') {
          hydrateFromNeon();
        }
      };
    }

    const handleFocusRefresh = () => {
      if (neonHydratedRef.current && Date.now() - lastMutationAtRef.current > 3500) {
        hydrateFromNeon();
      }
    };
    window.addEventListener('focus', handleFocusRefresh);

    return () => {
      active = false;
      channel?.close();
      window.removeEventListener('focus', handleFocusRefresh);
    };
  }, []);

  // Auto-persist only genuine mutations to Neon PostgreSQL & notify open tabs
  useEffect(() => {
    if (!neonHydratedRef.current) return;
    const serialized = JSON.stringify({ admins, students, recruiters, jobs, applications });
    if (serialized === lastSyncedSnapshotRef.current) return;
    lastSyncedSnapshotRef.current = serialized;
    lastMutationAtRef.current = Date.now();
    const timer = setTimeout(() => {
      fetch('/api/db/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: { admins, students, recruiters, jobs, applications },
        }),
      })
        .then(() => {
          if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
            const ch = new window.BroadcastChannel('hiretrack_jobs_sync');
            ch.postMessage({ type: 'JOBS_UPDATED', jobs });
            ch.close();
          }
        })
        .catch(() => {});
    }, 250);
    return () => clearTimeout(timer);
  }, [admins, students, recruiters, jobs, applications]);

  const currentStudent = students.find((s) => s.id === activeStudentId) || students[0];
  const currentRecruiter = recruiters.find((r) => r.id === activeRecruiterId) || recruiters[0];
  const currentAdmin = admins.find((a) => a.id === activeAdminId) || admins[0];

  const currentUser =
    activeView === 'STUDENT'
      ? currentStudent
      : activeView === 'RECRUITER'
      ? currentRecruiter
      : activeView === 'ADMIN'
      ? currentAdmin
      : null;

  const stampNow = () => new Date().toISOString().slice(0, 16);

  const handleLoginSuccess = (user, jwtToken = '') => {
    const resolvedToken = jwtToken || sessionToken || '';
    if (resolvedToken && typeof window !== 'undefined') {
      window.sessionStorage.setItem(JWT_STORAGE_KEY, resolvedToken);
      setSessionToken(resolvedToken);
    }
    setIsLoggingOut(false);
    const now = new Date().toISOString();
    if (user.role === 'STUDENT') {
      setStudents((prev) => {
        const exists = prev.some((s) => s.id === user.id || s.email?.toLowerCase() === user.email?.toLowerCase());
        if (exists) {
          return prev.map((s) =>
            s.id === user.id || s.email?.toLowerCase() === user.email?.toLowerCase()
              ? {
                  ...s,
                  ...(user.phone ? { phone: user.phone } : {}),
                  lastLoginAt: now,
                  requiresInitialResume: Boolean(user.requiresInitialResume),
                }
              : s
          );
        }
        return [
          {
            id: user.id,
            name: user.name,
            anonymizedId: `CAND-${Math.floor(1000 + Math.random() * 9000)}`,
            email: user.email,
            phone: user.phone || '',
            role: 'STUDENT',
            branch: 'B.Tech Engineering (2027)',
            cgpa: '8.50',
            resumeVerified: false,
            indexedInFaiss: false,
            lastLoginAt: now,
            createdAt: now,
            status: user.status || 'PENDING_RESUME',
            rawResumeText: '',
            redactedSummary: '',
            verifiedSkills: [],
            education: [],
            experiences: [],
            projects: [],
            resumeChunks: [],
            chunkEmbeddings: [],
          },
          ...prev,
        ];
      });
      setActiveStudentId(user.id);
      setPortalTab('companies');
      setActiveView('STUDENT');
    } else if (user.role === 'RECRUITER') {
      setRecruiters((prev) => {
        const exists = prev.some((r) => r.id === user.id || r.email?.toLowerCase() === user.email?.toLowerCase());
        if (exists) {
          return prev.map((r) =>
            r.id === user.id || r.email?.toLowerCase() === user.email?.toLowerCase()
              ? { ...r, lastLoginAt: now }
              : r
          );
        }
        return [
          {
            id: user.id,
            name: user.name,
            email: user.email,
            role: 'RECRUITER',
            companyName: user.companyName || 'Partner Corp',
            lastLoginAt: now,
            createdAt: now,
            status: user.status || 'ACTIVE',
          },
          ...prev,
        ];
      });
      setActiveRecruiterId(user.id);
      setPortalTab('ranking');
      setActiveView('RECRUITER');
    } else if (user.role === 'ADMIN') {
      setActiveAdminId(user.id);
      setPortalTab('attendance');
      setActiveView('ADMIN');
    }
  };

  // Verify existing JWT session on initial mount (restores portal on refresh if active & not revoked)
  useEffect(() => {
    let mounted = true;
    const storedToken =
      typeof window !== 'undefined' ? window.sessionStorage.getItem(JWT_STORAGE_KEY) || '' : '';
    const hasJwt = storedToken.split('.').length === 3;
    fetch('/api/auth/session', {
      method: 'GET',
      credentials: 'same-origin',
      headers: hasJwt ? { Authorization: `Bearer ${storedToken}` } : {},
    })
      .then((res) => parseJsonResponse(res).then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!mounted) return;
        if (ok && data?.authenticated && data.user) {
          handleLoginSuccess(data.user, hasJwt ? storedToken : 'cookie-session');
        } else {
          if (typeof window !== 'undefined') {
            window.sessionStorage.removeItem(JWT_STORAGE_KEY);
          }
          setSessionToken('');
          setActiveView('AUTH');
        }
      })
      .catch(() => {
        if (mounted) {
          setSessionToken('');
          setActiveView('AUTH');
        }
      });
    return () => {
      mounted = false;
    };
    // Run once on mount to verify active JWT cookie/token session
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSignOut = async () => {
    if (isLoggingOut) return;
    const tokenToRevoke =
      sessionToken ||
      (typeof window !== 'undefined' ? window.sessionStorage.getItem(JWT_STORAGE_KEY) || '' : '');

    // Terminate client session immediately & hide portal before server call resolves
    setIsLoggingOut(true);
    setSessionToken('');
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(JWT_STORAGE_KEY);
      if (window.location.hash !== '#/') {
        window.location.hash = '#/';
      }
    }
    setPortalTab('default');

    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          ...(tokenToRevoke ? { Authorization: `Bearer ${tokenToRevoke}` } : {}),
        },
        body: JSON.stringify({ token: tokenToRevoke }),
      });
    } catch {
      // Session already cleared locally; proceed cleanly to login page
    } finally {
      setActiveView('AUTH');
      setIsLoggingOut(false);
    }
  };

  const handleRegisterUser = async ({ name, email, password, role, companyName, phone }) => {
    const now = new Date().toISOString();
    const persistUser = async (user) => {
      const response = await fetch('/api/db/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ user: { ...user, password: password || '' } }),
      });
      const data = await parseJsonResponse(response);
      if (!response.ok || !data?.ok) {
        throw new Error(data?.error || 'Account registration failed.');
      }
      return data;
    };

    if (role === 'STUDENT') {
      const formattedPhone = normalizeIndianPhone(phone || '');
      const newStudent = {
        id: `stu-${Date.now()}`,
        name,
        anonymizedId: `CAND-${Math.floor(1000 + Math.random() * 9000)}`,
        email,
        phone: formattedPhone,
        role: 'STUDENT',
        branch: 'B.Tech Engineering (2027)',
        cgpa: '8.50',
        resumeVerified: false,
        requiresInitialResume: true,
        indexedInFaiss: false,
        lastLoginAt: now,
        createdAt: now,
        status: 'PENDING_RESUME',
        rawResumeText: '',
        redactedSummary: '',
        verifiedSkills: [],
        education: [],
        experiences: [],
        projects: [],
        resumeChunks: [],
        chunkEmbeddings: [],
      };
      const regData = await persistUser(newStudent);
      const createdStudent = { ...newStudent, jwtToken: regData?.token || '' };
      setStudents((prev) => [newStudent, ...prev]);
      return createdStudent;
    }

    const newRecruiter = {
      id: `rec-${Date.now()}`,
      name,
      email,
      role: 'RECRUITER',
      companyName: companyName || 'Partner Corp',
      lastLoginAt: now,
      createdAt: now,
      status: 'ACTIVE',
    };
    const regData = await persistUser(newRecruiter);
    const createdRecruiter = { ...newRecruiter, jwtToken: regData?.token || '' };
    setRecruiters((prev) => [newRecruiter, ...prev]);
    return createdRecruiter;
  };

  const handleUpdateStudent = (studentId, patch) => {
    setStudents((prev) =>
      prev.map((s) => (s.id === studentId ? { ...s, ...patch } : s))
    );
  };

  const handleMoveApplicationStage = (appId, nextStage) => {
    const today = new Date().toISOString().slice(0, 10);
    setApplications((prev) =>
      prev.map((a) => (a.id === appId ? { ...a, stage: nextStage, updatedAt: today } : a))
    );
  };

  const handleUpsertApplication = (studentId, jdId, stage) => {
    const today = new Date().toISOString().slice(0, 10);
    setApplications((prev) => {
      const existing = prev.find((a) => a.studentId === studentId && a.jdId === jdId);
      if (existing) {
        return prev.map((a) =>
          a.id === existing.id ? { ...a, stage, updatedAt: today } : a
        );
      }
      return [
        ...prev,
        {
          id: `app-${Date.now()}`,
          studentId,
          jdId,
          stage,
          appliedDate: today,
          updatedAt: today,
          notes: '',
          timeline: buildDefaultTimeline(stage),
          offerAccepted: false,
          interviews: [],
        },
      ];
    });
  };

  const handleScheduleInterview = (appId, interview) => {
    const today = new Date().toISOString().slice(0, 10);
    setApplications((prev) =>
      prev.map((a) =>
        a.id === appId
          ? {
              ...a,
              stage: 'Interview',
              updatedAt: today,
              interviews: [...(a.interviews || []), { id: `int-${Date.now()}`, ...interview }],
            }
          : a
      )
    );
  };

  const handleUpdateApplicationNotes = (appId, notes) => {
    setApplications((prev) =>
      prev.map((a) => (a.id === appId ? { ...a, notes } : a))
    );
  };

  const dispatchOfferEmail = async ({ student, job, match, clearedRounds, recipientEmail }) => {
    const key = `${student.id}:${job.id}`;
    const targetEmail = (recipientEmail || student.email || '').trim();
    setEmailStatusByKey((prev) => ({
      ...prev,
      [key]: { state: 'sending', message: `Sending official offer email to ${targetEmail}...` },
    }));

    try {
      const res = await fetch('/api/send-offer-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: student.name,
          studentEmail: targetEmail,
          companyName: job.companyName,
          jobRole: job.jobRole,
          packageLpa: job.packageLpa,
          location: job.location,
          fitScore: match?.fitScore ?? 85,
          matchedSkills: match?.matchingSkills ?? student.verifiedSkills ?? [],
          clearedRounds: clearedRounds || [
            'Application Submitted',
            'Online Assessment',
            'Round 1 — Technical',
            'Round 2 — System Design',
            'HR / Final Round',
          ],
          resumeSummary: student.redactedSummary || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setEmailStatusByKey((prev) => ({
        ...prev,
        [key]: {
          state: 'sent',
          message: `Offer email & attachment sent in real time to ${data.sentTo} (${data.timestamp})`,
        },
      }));
    } catch (err) {
      setEmailStatusByKey((prev) => ({
        ...prev,
        [key]: {
          state: 'error',
          message: `Email dispatch failed: ${err.message}`,
        },
      }));
    }
  };

  const handleToggleTimelineStep = (appId, stepId) => {
    const today = new Date().toISOString().slice(0, 10);
    let newlyOfferedApp = null;

    setApplications((prev) =>
      prev.map((a) => {
        if (a.id !== appId) return a;
        const timeline = (a.timeline || buildDefaultTimeline(a.stage)).map((st) =>
          st.id === stepId
            ? { ...st, done: !st.done, date: !st.done ? today : null }
            : st
        );
        const allDone = timeline.length > 0 && timeline.every((st) => st.done);
        const anyInterviewDone = timeline.slice(1).some((st) => st.done);
        let nextStage = a.stage;
        if (allDone) nextStage = 'Offer';
        else if (a.stage === 'Offer' && !allDone) nextStage = 'Interview';
        else if (anyInterviewDone && (a.stage === 'Wishlist' || a.stage === 'Applied')) nextStage = 'Interview';

        if (allDone && a.stage !== 'Offer') {
          newlyOfferedApp = { ...a, timeline };
        }
        return {
          ...a,
          timeline,
          stage: nextStage,
          updatedAt: today,
        };
      })
    );

    if (newlyOfferedApp) {
      const stu = students.find((s) => s.id === newlyOfferedApp.studentId);
      const job = jobs.find((j) => j.id === newlyOfferedApp.jdId);
      if (stu && job) {
        const match = computeHybridMatch(stu, job);
        dispatchOfferEmail({
          student: stu,
          job,
          match,
          clearedRounds: newlyOfferedApp.timeline.map((t) => t.label),
        });
      }
    }
  };

  const handleShortlistCandidate = (studentId, jdId) => {
    const today = new Date().toISOString().slice(0, 10);
    setApplications((prev) => {
      const existing = prev.find((a) => a.studentId === studentId && a.jdId === jdId);
      if (existing) {
        const nextStage = existing.stage === 'Wishlist' ? 'Applied' : existing.stage;
        const timeline = (existing.timeline || buildDefaultTimeline(nextStage)).map((t, idx) =>
          idx === 0 ? { ...t, done: true, date: t.date || today } : t
        );
        return prev.map((a) =>
          a.id === existing.id ? { ...a, stage: nextStage, timeline, updatedAt: today } : a
        );
      }
      return [
        ...prev,
        {
          id: `app-${Date.now()}`,
          studentId,
          jdId,
          stage: 'Applied',
          appliedDate: today,
          updatedAt: today,
          notes: 'Shortlisted by company recruiter.',
          timeline: buildDefaultTimeline('Applied'),
          offerAccepted: false,
          interviews: [],
        },
      ];
    });
  };

  const handleRecruiterToggleRound = (studentId, jdId, stepId, recipientEmail) => {
    const today = new Date().toISOString().slice(0, 10);
    const stu = students.find((s) => s.id === studentId);
    const job = jobs.find((j) => j.id === jdId);
    if (!stu || !job) return;

    let completedAll = false;
    let updatedTimeline = null;

    setApplications((prev) => {
      const existing = prev.find((a) => a.studentId === studentId && a.jdId === jdId);
      const baseTimeline = existing?.timeline || buildDefaultTimeline(existing?.stage || 'Applied');
      const timeline = baseTimeline.map((st) =>
        st.id === stepId ? { ...st, done: !st.done, date: !st.done ? today : null } : st
      );
      const allDone = timeline.length > 0 && timeline.every((st) => st.done);
      const anyInterviewDone = timeline.slice(1).some((st) => st.done);
      const nextStage = allDone ? 'Offer' : anyInterviewDone ? 'Interview' : 'Applied';
      if (allDone && existing?.stage !== 'Offer') {
        completedAll = true;
        updatedTimeline = timeline;
      }

      if (existing) {
        return prev.map((a) =>
          a.id === existing.id ? { ...a, timeline, stage: nextStage, updatedAt: today } : a
        );
      }
      return [
        ...prev,
        {
          id: `app-${Date.now()}`,
          studentId,
          jdId,
          stage: nextStage,
          appliedDate: today,
          updatedAt: today,
          notes: 'Shortlisted and updated by company recruiter.',
          timeline,
          offerAccepted: false,
          interviews: [],
        },
      ];
    });

    if (completedAll && updatedTimeline) {
      const match = computeHybridMatch(stu, job);
      dispatchOfferEmail({
        student: stu,
        job,
        match,
        clearedRounds: updatedTimeline.map((t) => t.label),
        recipientEmail,
      });
    }
  };

  const handleBookAssessment = async ({
    student,
    job,
    scheduleCategory = 'Online Assessment',
    assessmentType,
    scheduledAt,
    duration,
    platform,
    recipientEmail,
  }) => {
    lastMutationAtRef.current = Date.now();
    const today = new Date().toISOString().slice(0, 10);
    const activeRec = recruiters.find((r) => r.id === activeRecruiterId) || recruiters[0];
    let targetJob = job;
    let nextJobs = jobs;
    if (!targetJob?.id) {
      targetJob = {
        id: `jd-${Date.now()}`,
        recruiterId: job?.recruiterId || activeRec?.id || 'rec-1',
        companyName: job?.companyName || activeRec?.companyName || 'Partner Company',
        jobRole: job?.jobRole || 'Software Engineer',
        packageLpa: job?.packageLpa || '12–16 LPA',
        workMode: 'Hybrid',
        city: 'Bangalore',
        location: 'Hybrid - Bangalore',
        jdFullText: `${job?.jobRole || 'Software Engineer'} opening created from assessment scheduling.`,
        requiredSkills: [],
        niceToHaveSkills: [],
        minCgpa: 7.0,
        eligibleBranches: ['CSE', 'IT', 'ECE', 'EEE'],
        batch: 2027,
        maxBacklogs: 0,
        isActive: true,
      };
      nextJobs = [targetJob, ...jobs];
      setJobs(nextJobs);
      broadcastJobs(nextJobs);
    }

    const threadKey = `${targetJob.id}:${student.id}`;
    const isInterview = scheduleCategory.toLowerCase() === 'interview';
    const formattedSlot = scheduledAt.replace('T', ' ');
    const booking = {
      assessmentType,
      scheduleCategory,
      scheduledAt,
      formattedSlot,
      duration,
      platform,
      bookedAt: new Date().toISOString(),
    };

    const existing = applications.find((a) => a.studentId === student.id && a.jdId === targetJob.id);
    const baseTimeline = existing?.timeline || buildDefaultTimeline(existing?.stage || 'Applied');
    let targetStepIndex = 1;
    if (isInterview) {
      if (/hr|final|managerial/i.test(assessmentType)) {
        targetStepIndex = baseTimeline.findIndex((st) => /hr|final|managerial/i.test(st.label));
        if (targetStepIndex < 0) targetStepIndex = Math.min(4, baseTimeline.length - 1);
      } else if (/system design|architecture/i.test(assessmentType)) {
        targetStepIndex = baseTimeline.findIndex((st) => /system design|round 2/i.test(st.label));
        if (targetStepIndex < 0) targetStepIndex = Math.min(3, baseTimeline.length - 1);
      } else {
        targetStepIndex = baseTimeline.findIndex((st) => /technical|round 1/i.test(st.label));
        if (targetStepIndex < 0) targetStepIndex = Math.min(2, baseTimeline.length - 1);
      }
    } else {
      targetStepIndex = baseTimeline.findIndex(
        (st) => st.id === 'oa' || st.label.toLowerCase().includes('assessment')
      );
      if (targetStepIndex < 0) targetStepIndex = 1;
    }

    const updatedTimeline = baseTimeline.map((st, idx) =>
      idx === targetStepIndex
        ? {
            ...st,
            done: true,
            date: formattedSlot,
            scheduledType: assessmentType,
            scheduledCategory: scheduleCategory,
            scheduledDuration: duration,
            scheduledPlatform: platform,
          }
        : idx === 0
        ? { ...st, done: true, date: st.date || today }
        : st
    );

    const scheduleNotes = `${assessmentType} (${scheduleCategory}) scheduled for ${formattedSlot} (${duration} • ${platform}).`;
    const nextApps = existing
      ? applications.map((a) =>
          a.id === existing.id
            ? {
                ...a,
                stage: a.stage === 'Offer' ? 'Offer' : 'Interview',
                ...(isInterview ? { scheduledInterview: booking } : { scheduledAssessment: booking }),
                timeline: updatedTimeline,
                notes: scheduleNotes,
                updatedAt: today,
              }
            : a
        )
      : [
          ...applications,
          {
            id: `app-${Date.now()}`,
            studentId: student.id,
            jdId: targetJob.id,
            stage: 'Interview',
            appliedDate: today,
            updatedAt: today,
            ...(isInterview ? { scheduledInterview: booking } : { scheduledAssessment: booking }),
            notes: scheduleNotes,
            timeline: updatedTimeline,
            offerAccepted: false,
            interviews: [],
          },
        ];

    setApplications(nextApps);
    setEmailStatusByKey((prev) => ({
      ...prev,
      [threadKey]: {
        state: 'sending',
        message: `Saving ${scheduleCategory.toLowerCase()} booking to Neon DB...`,
      },
    }));

    try {
      // Persist schedule BEFORE dispatching email or pushing to Google Sheets
      const saveRes = await fetch('/api/db/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: { admins, students, recruiters, jobs: nextJobs, applications: nextApps },
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok || !saveData?.ok) {
        throw new Error(saveData?.errors?.[0] || 'Failed to save schedule in database');
      }

      const [mailRes, sheetRes] = await Promise.all([
        fetch('/api/send-assessment-email', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentName: student.name,
            studentEmail: recipientEmail || student.email,
            companyName: targetJob.companyName,
            jobRole: targetJob.jobRole,
            scheduleCategory,
            assessmentType,
            scheduledAt: formattedSlot,
            duration,
            platform,
          }),
        }),
        fetch('/api/google-sheet/push', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentName: student.name,
            mobileNumber: student.phone || 'Not provided',
            jobRole: targetJob.jobRole,
            companyName: targetJob.companyName,
            packageLpa: targetJob.packageLpa,
            scheduleCategory,
            scheduleTitle: assessmentType,
            scheduledAt: formattedSlot,
            duration,
            platform,
            studentEmail: recipientEmail || student.email,
            triggerVoiceCall: true,
          }),
        }),
      ]);

      const mailData = await mailRes.json().catch(() => ({}));
      const sheetData = await sheetRes.json().catch(() => ({}));
      const mailOk = Boolean(mailRes.ok && mailData?.ok);
      const sheetOk = Boolean(sheetRes.ok && sheetData?.ok);
      const voiceRes = sheetData?.voiceCall;
      const voiceSummary = voiceRes?.ok
        ? ` & Vaani calling ${voiceRes.dialedNumber} (${voiceRes.status})`
        : voiceRes?.error
        ? ` (Vaani note: ${voiceRes.error})`
        : '';

      if (!sheetOk) {
        setEmailStatusByKey((prev) => ({
          ...prev,
          [threadKey]: {
            state: 'sent',
            message: `${assessmentType} (${formattedSlot}) saved${mailOk ? ` & emailed ${mailData.sentTo}` : ''}. Google Sheet sync note: ${sheetData?.error || 'Permission required'}`,
          },
        }));
        return { ok: true, jobId: targetJob.id };
      }

      if (!mailOk) {
        setEmailStatusByKey((prev) => ({
          ...prev,
          [threadKey]: {
            state: 'sent',
            message: `${assessmentType} (${formattedSlot}) saved & pushed to Google Sheet${voiceSummary}. Email pending: ${mailData?.error || 'SMTP config'}`,
          },
        }));
        return { ok: true, jobId: targetJob.id };
      }

      setEmailStatusByKey((prev) => ({
        ...prev,
        [threadKey]: {
          state: 'sent',
          message: `Scheduled ${assessmentType} (${formattedSlot}), emailed ${mailData.sentTo}, pushed to Google Sheet${voiceSummary}.`,
        },
      }));
      return { ok: true, jobId: targetJob.id };
    } catch (err) {
      setEmailStatusByKey((prev) => ({
        ...prev,
        [threadKey]: {
          state: 'error',
          message: err instanceof Error ? err.message : 'Could not save schedule.',
        },
      }));
      return { ok: false, jobId: targetJob.id };
    }
  };

  const handleTriggerVoiceCall = async ({ student, job }) => {
    const threadKey = job?.id ? `${job.id}:${student.id}` : `directory:${student.id}`;
    setEmailStatusByKey((prev) => ({
      ...prev,
      [threadKey]: {
        state: 'sending',
        message: 'Reading candidate row from Google Sheet & dialing via Vaani Voice Agent...',
      },
    }));
    try {
      const res = await fetch('/api/voice-agent/call-from-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentEmail: student.email,
          studentName: student.name,
          jobRole: job?.jobRole || '',
          companyName: job?.companyName || '',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || 'Could not trigger Vaani Voice Agent call.');
      }
      const call = data.call || {};
      setEmailStatusByKey((prev) => ({
        ...prev,
        [threadKey]: {
          state: 'sent',
          message: `Vaani Voice Call (${call.status || 'initiated'}) placed to ${call.dialedNumber} from ${call.callerId || '+918064525483'} (Sheet Row #${call.rowNumber}).`,
        },
      }));
    } catch (err) {
      setEmailStatusByKey((prev) => ({
        ...prev,
        [threadKey]: {
          state: 'error',
          message: err instanceof Error ? err.message : 'Voice call failed.',
        },
      }));
      throw err;
    }
  };

  const handleSelectAndSendOffer = ({ student, job, match, recipientEmail }) => {
    const today = new Date().toISOString().slice(0, 10);
    const completedTimeline = buildDefaultTimeline('Offer').map((t) => ({
      ...t,
      done: true,
      date: today,
    }));

    setApplications((prev) => {
      const existing = prev.find((a) => a.studentId === student.id && a.jdId === job.id);
      if (existing) {
        return prev.map((a) =>
          a.id === existing.id
            ? {
                ...a,
                stage: 'Offer',
                timeline: (a.timeline || completedTimeline).map((t) => ({
                  ...t,
                  done: true,
                  date: t.date || today,
                })),
                notes: `Selected by ${job.companyName}. Official offer letter sent via email.`,
                updatedAt: today,
              }
            : a
        );
      }
      return [
        ...prev,
        {
          id: `app-${Date.now()}`,
          studentId: student.id,
          jdId: job.id,
          stage: 'Offer',
          appliedDate: today,
          updatedAt: today,
          notes: `Selected by ${job.companyName}. Official offer letter sent via email.`,
          timeline: completedTimeline,
          offerAccepted: false,
          interviews: [],
        },
      ];
    });

    dispatchOfferEmail({
      student,
      job,
      match,
      clearedRounds: completedTimeline.map((t) => t.label),
      recipientEmail,
    });
  };

  const handleAcceptOffer = (appId) => {
    setApplications((prev) =>
      prev.map((a) => (a.id === appId ? { ...a, offerAccepted: true } : a))
    );
  };

  const broadcastJobs = (nextJobs) => {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      const ch = new window.BroadcastChannel('hiretrack_jobs_sync');
      ch.postMessage({ type: 'JOBS_UPDATED', jobs: nextJobs });
      ch.close();
    }
  };

  const handlePublishJob = (jobData) => {
    const newJob = {
      id: `jd-${Date.now()}`,
      ...jobData,
      isActive: true,
      createdAt: stampNow(),
    };
    setJobs((prev) => {
      const next = [newJob, ...prev];
      broadcastJobs(next);
      return next;
    });
    return newJob;
  };

  const handleToggleJobActive = (jdId) => {
    setJobs((prev) => {
      const next = prev.map((j) => (j.id === jdId ? { ...j, isActive: !j.isActive } : j));
      broadcastJobs(next);
      return next;
    });
  };

  const handleDeleteJob = (jdId) => {
    setJobs((prev) => {
      const next = prev.filter((j) => j.id !== jdId);
      broadcastJobs(next);
      return next;
    });
    setApplications((prev) => prev.filter((a) => a.jdId !== jdId));
  };

  const handleToggleUserStatus = (role, userId) => {
    if (role === 'STUDENT') {
      setStudents((prev) =>
        prev.map((s) =>
          s.id === userId
            ? {
                ...s,
                status:
                  s.status === 'SUSPENDED'
                    ? s.resumeVerified
                      ? 'ACTIVE'
                      : 'PENDING_RESUME'
                    : 'SUSPENDED',
              }
            : s
        )
      );
    } else if (role === 'RECRUITER') {
      setRecruiters((prev) =>
        prev.map((r) =>
          r.id === userId
            ? {
                ...r,
                status: r.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED',
              }
            : r
        )
      );
    }
  };

  const studentAppsCount = applications.filter((a) => a.studentId === currentStudent.id).length;

  const activePortalTabs =
    activeView === 'STUDENT'
      ? [
          { id: 'companies', label: 'Companies & Eligibility' },
          { id: 'analyzer', label: 'Resume & AI Tailor' },
          { id: 'prep', label: 'Skill Gap & Prep' },
          { id: 'applications', label: `Applications (${studentAppsCount})` },
        ]
      : activeView === 'RECRUITER'
      ? [
          { id: 'ranking', label: 'Student Profiles & Ranking' },
          { id: 'agent', label: 'Hire with AI Agent' },
          { id: 'postings', label: 'Company Jobs' },
        ]
      : activeView === 'ADMIN'
      ? [
          { id: 'attendance', label: 'Attendance & Telemetry' },
          { id: 'directory', label: 'Directories & Moderation' },
        ]
      : [];

  const hasActiveSession = activeView !== 'AUTH' && Boolean(sessionToken) && !isLoggingOut;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      {hasActiveSession && (
        <TopBar
          role={activeView}
          currentUser={currentUser}
          portalTabs={activePortalTabs}
          activeTab={portalTab}
          onSelectTab={setPortalTab}
          onSignOut={handleSignOut}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        />
      )}

      <main className={activeView === 'AUTH' ? '' : 'pb-10'}>
        {isLoggingOut && (
          <div className="flex min-h-screen items-center justify-center bg-slate-50 dark:bg-slate-950">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Terminating JWT session and redirecting to login...
            </p>
          </div>
        )}

        {!isLoggingOut && (activeView === 'AUTH' || !hasActiveSession) && (
          <AuthView
            recruiters={recruiters}
            jobs={jobs}
            applications={applications}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
            onLoginSuccess={handleLoginSuccess}
            onRegisterUser={handleRegisterUser}
          />
        )}

        {hasActiveSession && activeView === 'STUDENT' && (
          <StudentPortal
            key={currentStudent.id}
            student={currentStudent}
            jobs={jobs}
            applications={applications}
            activeTab={
              ['companies', 'analyzer', 'prep', 'applications'].includes(portalTab)
                ? portalTab
                : 'companies'
            }
            onChangeTab={setPortalTab}
            onUpdateStudent={handleUpdateStudent}
            onMoveApplicationStage={handleMoveApplicationStage}
            onUpsertApplication={handleUpsertApplication}
            onScheduleInterview={handleScheduleInterview}
            onUpdateApplicationNotes={handleUpdateApplicationNotes}
            onToggleTimelineStep={handleToggleTimelineStep}
            onAcceptOffer={handleAcceptOffer}
          />
        )}

        {hasActiveSession && activeView === 'RECRUITER' && (
          <RecruiterPortal
            key={currentRecruiter.id}
            recruiter={currentRecruiter}
            students={students}
            jobs={jobs}
            applications={applications}
            emailStatusByKey={emailStatusByKey}
            activeTab={
              ['postings', 'agent'].includes(portalTab) ? portalTab : 'ranking'
            }
            onChangeTab={setPortalTab}
            onShortlistCandidate={handleShortlistCandidate}
            onRecruiterToggleRound={handleRecruiterToggleRound}
            onBookAssessment={handleBookAssessment}
            onTriggerVoiceCall={handleTriggerVoiceCall}
            onSelectAndSendOffer={handleSelectAndSendOffer}
            onPublishJob={handlePublishJob}
            onToggleJobActive={handleToggleJobActive}
          />
        )}

        {hasActiveSession && activeView === 'ADMIN' && (
          <AdminPortal
            key={currentAdmin.id}
            admin={currentAdmin}
            admins={admins}
            students={students}
            recruiters={recruiters}
            jobs={jobs}
            applications={applications}
            activeTab={portalTab === 'directory' ? 'directory' : 'attendance'}
            onToggleUserStatus={handleToggleUserStatus}
            onToggleJobActive={handleToggleJobActive}
            onDeleteJob={handleDeleteJob}
          />
        )}
      </main>
    </div>
  );
}

export default App;
