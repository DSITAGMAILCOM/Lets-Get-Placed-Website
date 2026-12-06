import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Award,
  MailCheck,
  Search,
  MapPin,
  CheckCircle2,
  ArrowRight,
  FileCheck2,
  Target,
  IndianRupee,
  Sun,
  Moon,
  Check,
  Sparkles,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Circle,
} from 'lucide-react';
import { Modal, CompanyLogo } from './ui/Primitives';
import { parseJsonResponse } from '../utils/api';
import { normalizeIndianPhone } from '../utils/phone';

const POPULAR_TAGS = ['Python', 'FastAPI', 'React', 'Kubernetes', 'TypeScript'];
const ROTATING_TRACKS = [
  'AI Engineers.',
  'Full-Stack Builders.',
  'Cloud Architects.',
  'Backend Developers.',
];

const HERO_PIPELINE_STEPS = [
  {
    id: 'step-1',
    title: 'Resume Verification & PII Scrub',
    done: true,
    bullets: [
      'PDF parsed & structured automatically',
      'Personal details masked for fair scoring',
      'Verified skills confirmed by candidate',
      'Instant indexing across open jobs',
    ],
  },
  {
    id: 'step-2',
    title: 'AI Skill & Role Matching',
    done: false,
    bullets: [
      '90% Profile Fit across top openings',
      'Matched skills highlighted clearly',
      'Missing skills & study links mapped',
      'Blind candidate ranking for companies',
    ],
  },
  {
    id: 'step-3',
    title: 'Horizontal Round Timeline',
    done: false,
    bullets: [
      'Waitlist, Approved & Rejected views',
      'Ticked assessment & interview stages',
      'Real-time status sync with companies',
      'Direct prep notes & round scheduling',
    ],
  },
  {
    id: 'step-4',
    title: 'Real-Time Offer Letter Mail',
    done: false,
    bullets: [
      'Triggered when final round is cleared',
      'Structured offer summary in inbox',
      'Attached HTML offer letter document',
      'One-click offer acceptance in portal',
    ],
  },
];

// Clean brand logos (Google, Microsoft, Apple, Amazon, Razorpay, Atlassian, Meta, Adobe)
const BRAND_LOGOS = {
  Google:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23ffffff'/%3E%3Cpath d='M30.5 20.2c0-.7-.1-1.4-.2-2.1H20v4.1h5.9c-.3 1.4-1.1 2.6-2.2 3.4v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.2z' fill='%234285F4'/%3E%3Cpath d='M20 31c3 0 5.5-1 7.3-2.6l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.8 0-5.2-1.9-6.1-4.5h-3.7v2.9C12 28.6 15.7 31 20 31z' fill='%2334A853'/%3E%3Cpath d='M13.9 22.2c-.2-.7-.3-1.4-.3-2.2s.1-1.5.3-2.2v-2.9h-3.7C9.4 16.5 9 18.2 9 20s.4 3.5 1.2 5.1l3.7-2.9z' fill='%23FBBC05'/%3E%3Cpath d='M20 13.3c1.6 0 3.1.6 4.2 1.7l3.2-3.2C25.5 10 23 9 20 9c-4.3 0-8 2.4-9.8 5.9l3.7 2.9c.9-2.6 3.3-4.5 6.1-4.5z' fill='%23EA4335'/%3E%3C/svg%3E",
  Microsoft:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23ffffff'/%3E%3Crect x='9' y='9' width='10' height='10' fill='%23F25022'/%3E%3Crect x='21' y='9' width='10' height='10' fill='%237FBA00'/%3E%3Crect x='9' y='21' width='10' height='10' fill='%2300A4EF'/%3E%3Crect x='21' y='21' width='10' height='10' fill='%23FFB900'/%3E%3C/svg%3E",
  Apple:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23111827'/%3E%3Cpath d='M24.6 20.6c0-2.5 2-3.7 2.1-3.8-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-2-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3.1 2.4 1.2-.1 1.7-.8 3.2-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1-.1-2.7-1-2.7-3.8zm-2.4-7.2c.7-.8 1.1-1.9 1-3-.9 0-2.1.6-2.8 1.4-.6.7-1.1 1.8-1 2.9 1.1.1 2.1-.5 2.8-1.3z' fill='%23ffffff'/%3E%3C/svg%3E",
  Amazon:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23FFF7ED'/%3E%3Ctext x='20' y='23' text-anchor='middle' font-family='Arial,sans-serif' font-weight='800' font-size='18' fill='%23111827'%3Ea%3C/text%3E%3Cpath d='M11 27.5c5.5 3.2 12.5 3.2 18 0' stroke='%23FF9900' stroke-width='2.4' stroke-linecap='round' fill='none'/%3E%3Cpath d='M27.2 26.2l2.3 1.2-.8 2.4' stroke='%23FF9900' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' fill='none'/%3E%3C/svg%3E",
  Razorpay:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23072654'/%3E%3Cpath d='M22 9l-8 14h6l-2 8 10-15h-6l4-7z' fill='%233395FF'/%3E%3C/svg%3E",
  Atlassian:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%230052CC'/%3E%3Cpath d='M14.2 21.8c-.5-.6-1.4-.5-1.7.2l-3.3 6.6c-.3.6.1 1.4.8 1.4h6.7c.4 0 .8-.2 1-.6 1.2-2.5.4-5.7-3.5-7.6z' fill='%232684FF'/%3E%3Cpath d='M20.4 10.4c-2.2 3.5-2.5 8-.7 12.1l3.4 6.9c.2.4.6.6 1 .6h6.6c.7 0 1.2-.7.8-1.4L21.9 10.4c-.3-.7-1.2-.7-1.5 0z' fill='%23ffffff'/%3E%3C/svg%3E",
  Meta:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23EFF6FF'/%3E%3Cpath d='M10.5 23.5c0-4.2 2.4-7.5 4.8-7.5 2 0 3.3 1.7 4.7 4 1.4-2.3 2.7-4 4.7-4 2.4 0 4.8 3.3 4.8 7.5 0 2.7-1.4 4.5-3.4 4.5-1.8 0-3-1.4-4.7-4.2l-1.4-2.3-1.4 2.3c-1.7 2.8-2.9 4.2-4.7 4.2-2 0-3.4-1.8-3.4-4.5z' stroke='%230668E1' stroke-width='2.6' fill='none' stroke-linejoin='round'/%3E%3C/svg%3E",
  CredFlow:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%234F46E5'/%3E%3Cpath d='M20 9L30 28H10L20 9Z' fill='none' stroke='white' stroke-width='2.4'/%3E%3Ccircle cx='20' cy='22' r='3' fill='%2334D399'/%3E%3C/svg%3E",
};

const LEFT_RECRUITING_COMPANIES = [
  { name: 'Google', sector: 'AI & Cloud Systems', logo: BRAND_LOGOS.Google },
  { name: 'Microsoft', sector: 'Developer & Azure', logo: BRAND_LOGOS.Microsoft },
  { name: 'Apple', sector: 'Platform Engineering', logo: BRAND_LOGOS.Apple },
  { name: 'Amazon', sector: 'Distributed Infrastructure', logo: BRAND_LOGOS.Amazon },
];

const RIGHT_RECRUITING_COMPANIES = [
  { name: 'Razorpay', sector: 'Payments & AI Infra', logo: BRAND_LOGOS.Razorpay },
  { name: 'Atlassian India', sector: 'Collaboration SaaS', logo: BRAND_LOGOS.Atlassian },
  { name: 'Meta', sector: 'Applied ML & Systems', logo: BRAND_LOGOS.Meta },
  { name: 'CredFlow AI', sector: 'Applied NLP & LLMs', logo: BRAND_LOGOS.CredFlow },
];

/**
 * Lamicons-Style macOS Window Card with Spacious Checklist & Floating Company Logos
 */
function DynamicHeroStage() {
  const [openStepId, setOpenStepId] = useState('step-2');

  useEffect(() => {
    const timer = window.setInterval(() => {
      setOpenStepId((prev) => {
        const idx = HERO_PIPELINE_STEPS.findIndex((s) => s.id === prev);
        return HERO_PIPELINE_STEPS[(idx + 1) % HERO_PIPELINE_STEPS.length].id;
      });
    }, 4000);
    return () => window.clearInterval(timer);
  }, []);

  const progressPct =
    openStepId === 'step-1'
      ? 25
      : openStepId === 'step-2'
      ? 55
      : openStepId === 'step-3'
      ? 80
      : 100;

  return (
    <div className="relative mx-auto w-full max-w-[540px] px-4 py-6 sm:px-6">
      {/* Main macOS Window Card */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_20px_50px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-900">
        {/* Green macOS Title Bar */}
        <div className="flex items-center justify-between bg-[#4CAF50] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-4.5 w-4.5 opacity-95" />
            <span className="text-[14.5px] font-semibold tracking-tight">
              AI Placement Readiness
            </span>
          </div>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-3 w-3 rounded-full bg-[#FF5F56]" />
            <span className="h-3 w-3 rounded-full bg-[#FFBD2E]" />
            <span className="h-3 w-3 rounded-full bg-[#27C93F] ring-1 ring-white/30" />
          </div>
        </div>

        {/* Window Body: Spacious Interactive Accordion Checklist */}
        <div className="space-y-2.5 p-5 sm:p-6">
          {HERO_PIPELINE_STEPS.map((step) => {
            const isOpen = openStepId === step.id;
            return (
              <div
                key={step.id}
                className={`rounded-xl border transition ${
                  isOpen
                    ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                    : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setOpenStepId(step.id)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left"
                >
                  <div className="flex items-center gap-3">
                    {step.done || isOpen ? (
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-emerald-500 bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400">
                        <Check className="h-3 w-3 stroke-[2.8]" />
                      </span>
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
                    )}
                    <span
                      className={`text-[15px] ${
                        isOpen
                          ? 'font-semibold text-slate-900 dark:text-white'
                          : 'font-medium text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {step.title}
                    </span>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                </button>

                {isOpen && (
                  <ul className="space-y-1.5 pb-3.5 pl-12 pr-4 text-[13.5px] text-slate-500 dark:text-slate-400">
                    {step.bullets.map((b) => (
                      <li key={b} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}

          {/* Bottom Overall Progress Bar */}
          <div className="pt-3">
            <div className="flex items-center justify-between text-[13px] font-medium text-slate-500 dark:text-slate-400">
              <span>Placement Readiness</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                {progressPct}%
              </span>
            </div>
            <div className="relative mt-2 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-2 rounded-full bg-[#4CAF50] transition-all duration-500"
                style={{ width: `${progressPct}%` }}
              />
              <span
                className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#4CAF50] shadow-xs transition-all duration-500"
                style={{ left: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Floating Company Logo Badges (cleanly positioned around edges without blocking text) */}
      <div className="pointer-events-none hidden sm:block">
        <div className="absolute left-0 top-1 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <img src={BRAND_LOGOS.Google} alt="Google" className="h-6 w-6 rounded-md" />
          <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
            Google
          </span>
        </div>

        <div className="absolute right-0 top-16 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <img src={BRAND_LOGOS.Microsoft} alt="Microsoft" className="h-6 w-6 rounded-md" />
          <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
            Microsoft
          </span>
        </div>

        <div className="absolute bottom-14 -left-1 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <img src={BRAND_LOGOS.Apple} alt="Apple" className="h-6 w-6 rounded-md" />
          <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
            Apple
          </span>
        </div>

        <div className="absolute bottom-0 right-6 flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <img src={BRAND_LOGOS.Amazon} alt="Amazon" className="h-6 w-6 rounded-md" />
          <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
            Amazon
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Static Center Mascot connecting Students/Candidates (left) & Recruiting Companies (right)
 */
function CenterBridgeIllustration() {
  return (
    <svg
      viewBox="0 0 280 230"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="h-auto w-[240px] shrink-0 sm:w-[260px]"
      aria-hidden="true"
    >
      <path d="M52 78C72 72 86 96 106 106" stroke="#16A34A" strokeWidth="2" strokeDasharray="4 4" />
      <circle cx="48" cy="64" r="19" fill="#FFFFFF" stroke="#16A34A" strokeWidth="2" />
      <path d="M36 63L48 57L60 63L48 69L36 63Z" fill="#16A34A" />
      <path d="M41 66V72C41 74 55 74 55 72V66" stroke="#16A34A" strokeWidth="1.8" />

      <path d="M228 78C208 72 194 96 174 106" stroke="#0A65CC" strokeWidth="2" strokeDasharray="4 4" />
      <circle cx="232" cy="64" r="19" fill="#FFFFFF" stroke="#0A65CC" strokeWidth="2" />
      <rect x="223" y="59" width="18" height="13" rx="2.5" fill="#0A65CC" />
      <path d="M228 59V56C228 55 236 55 236 56V59" stroke="#0A65CC" strokeWidth="1.8" />

      <ellipse cx="140" cy="212" rx="34" ry="6" fill="#0F172A" fillOpacity="0.12" />
      <rect x="126" y="152" width="11" height="46" rx="4" fill="#1E293B" />
      <rect x="143" y="152" width="11" height="46" rx="4" fill="#1E293B" />
      <rect x="121" y="194" width="18" height="10" rx="5" fill="#FFFFFF" stroke="#16A34A" strokeWidth="2" />
      <rect x="141" y="194" width="18" height="10" rx="5" fill="#FFFFFF" stroke="#16A34A" strokeWidth="2" />
      <path d="M116 96C116 86 125 80 140 80C155 80 164 86 164 96L162 154H118L116 96Z" fill="#16A34A" />
      <rect x="131" y="96" width="18" height="36" rx="4" fill="#FFFFFF" />
      <path d="M118 96L94 114L102 122L122 108" fill="#16A34A" />
      <path d="M162 96L186 114L178 122L158 108" fill="#16A34A" />
      <circle cx="96" cy="116" r="6" fill="#FDE68A" />
      <circle cx="184" cy="116" r="6" fill="#FDE68A" />
      <circle cx="140" cy="58" r="20" fill="#FDE68A" stroke="#1E293B" strokeWidth="1.8" />
      <path d="M120 55C120 40 132 32 145 34C156 35 162 44 160 55C153 47 143 45 130 48L120 55Z" fill="#0F172A" />
      <path d="M137 36L146 31L148 41" fill="#16A34A" />
      <circle cx="133" cy="59" r="2" fill="#0F172A" />
      <circle cx="147" cy="59" r="2" fill="#0F172A" />
      <path d="M135 66C138 69 142 69 145 66" stroke="#0F172A" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function AuthView({
  recruiters = [],
  jobs = [],
  applications = [],
  theme = 'light',
  onToggleTheme,
  onLoginSuccess,
  onRegisterUser,
}) {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [mode, setMode] = useState('signup'); // 'signup' | 'create'
  const [accountFor, setAccountFor] = useState('student'); // 'student' | 'company' ONLY
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchLocation, setSearchLocation] = useState('');
  const [trackIndex, setTrackIndex] = useState(0);
  const [impactIdx, setImpactIdx] = useState(2);
  const [impactPaused, setImpactPaused] = useState(false);
  const [isFlippingOut, setIsFlippingOut] = useState(false);
  const [arcOffset, setArcOffset] = useState(2);
  const [arcPaused, setArcPaused] = useState(false);

  const cycleImpactDeck = (targetIndex) => {
    setIsFlippingOut(true);
    window.setTimeout(() => {
      setImpactIdx((prev) => (typeof targetIndex === 'number' ? targetIndex : (prev + 1) % 3));
      setIsFlippingOut(false);
    }, 260);
  };

  useEffect(() => {
    const t = window.setInterval(() => {
      setTrackIndex((p) => (p + 1) % ROTATING_TRACKS.length);
    }, 2800);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (impactPaused) return undefined;
    const flipTimer = window.setInterval(() => {
      setIsFlippingOut(true);
      window.setTimeout(() => {
        setImpactIdx((prev) => (prev + 1) % 3);
        setIsFlippingOut(false);
      }, 260);
    }, 3600);
    return () => window.clearInterval(flipTimer);
  }, [impactPaused]);

  const activeJobs = useMemo(() => jobs.filter((j) => j.isActive), [jobs]);

  const filteredJobs = useMemo(() => {
    const kw = searchKeyword.trim().toLowerCase();
    const loc = searchLocation.trim().toLowerCase();
    return activeJobs.filter((j) => {
      const kwMatch =
        !kw ||
        j.jobRole.toLowerCase().includes(kw) ||
        j.companyName.toLowerCase().includes(kw) ||
        j.requiredSkills.some((s) => s.toLowerCase().includes(kw));
      const locMatch = !loc || j.location.toLowerCase().includes(loc);
      return kwMatch && locMatch;
    });
  }, [activeJobs, searchKeyword, searchLocation]);

  useEffect(() => {
    if (arcPaused || filteredJobs.length < 2) return undefined;
    let rafId = 0;
    let lastTime = performance.now();
    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      setArcOffset((prev) => prev + dt * 0.28);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [arcPaused, filteredJobs.length]);

  const offersSentCount = useMemo(
    () => applications.filter((a) => a.stage === 'Offer').length,
    [applications]
  );

  const offerLettersCount = useMemo(
    () =>
      applications.filter((a) => {
        const tl = a.timeline || [];
        return a.stage === 'Offer' || (tl.length > 0 && tl.every((s) => s.done));
      }).length,
    [applications]
  );

  const openModal = (initialMode) => {
    setMode(initialMode);
    setError('');
    setNotice('');
    if (initialMode === 'create') {
      setEmail('');
      setPassword('');
      setPhone('');
    }
    setAuthModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setIsSubmitting(true);

    try {
      if (mode === 'create') {
        if (!name.trim() || !email.trim() || !password.trim()) {
          throw new Error('Please complete all required fields.');
        }
        if (accountFor === 'company' && !companyName.trim()) {
          throw new Error('Please enter your company name.');
        }
        const formattedPhone =
          accountFor === 'student' ? normalizeIndianPhone(phone) : '';
        const created = await onRegisterUser({
          name: name.trim(),
          email: email.trim(),
          password: password.trim(),
          role: accountFor === 'company' ? 'RECRUITER' : 'STUDENT',
          companyName: accountFor === 'company' ? companyName.trim() : '',
          phone: formattedPhone,
        });
        setNotice(`Account created for ${created.name}.`);
        setAuthModalOpen(false);
        onLoginSuccess(created, created.jwtToken || '');
        return;
      }

      const response = await fetch('/api/db/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await parseJsonResponse(response);
      if (!response.ok || !data?.ok || !data.user) {
        throw new Error(data?.error || 'Login failed. Please try again.');
      }
      if (data.user.status === 'SUSPENDED') {
        throw new Error('This account is currently suspended.');
      }
      setAuthModalOpen(false);
      onLoginSuccess(data.user, data.token || '');
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Authentication request failed. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const stats = [
    {
      label: 'Live Jobs',
      value: `${activeJobs.length}`,
      icon: Briefcase,
      featured: false,
    },
    {
      label: 'Recruiting Companies',
      value: `${recruiters.length}`,
      icon: Building2,
      featured: true,
    },
    {
      label: 'Job Offers Sent',
      value: `${offersSentCount}`,
      icon: Award,
      featured: false,
    },
    {
      label: 'Job Offer Letters',
      value: `${offerLettersCount}`,
      icon: MailCheck,
      featured: false,
    },
  ];

  const scrollToSection = (id) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[#f1f4ef] text-slate-900 transition-colors dark:bg-[#0f1216] dark:text-slate-100">
      {/* STICKY GLASSMORPHIC NAVBAR (Lamicons-inspired) */}
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-lg dark:border-slate-800/80 dark:bg-[#0f1216]/85">
        <div className="mx-auto flex w-full max-w-[1680px] flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-10">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="text-[19px] font-bold tracking-tight text-slate-900 dark:text-white">
              Let&apos;s Get Placed
            </span>
          </div>

          {/* Center Nav Links */}
          <nav
            className="hidden items-center gap-1 rounded-full border border-slate-200/80 bg-slate-100/70 p-1 md:flex dark:border-slate-800 dark:bg-slate-900"
            aria-label="Landing Navigation"
          >
            {[
              { id: 'hero-section', label: 'Home' },
              { id: 'companies-showcase', label: 'Recruiters' },
              { id: 'how-it-works', label: 'How It Works' },
              { id: 'jobs-section', label: 'Open Roles' },
            ].map((item, i) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className={`rounded-full px-4 py-1.5 text-[13.5px] font-medium transition ${
                  i === 0
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Top-Right Sign up, Register & Theme Toggle */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => openModal('signup')}
              className="rounded-full border border-slate-300 bg-white px-4 py-2 text-[13.5px] font-semibold text-slate-800 transition hover:border-emerald-500 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              Sign up
            </button>
            <button
              type="button"
              onClick={() => openModal('create')}
              className="rounded-full bg-emerald-600 px-5 py-2 text-[13.5px] font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              Register
            </button>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* DYNAMIC HERO SECTION */}
      <section
        id="hero-section"
        className="mx-auto w-full max-w-[1680px] px-4 pb-10 pt-8 sm:px-6 lg:px-10 lg:pt-12"
      >
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Left Hero Copy + Rotating Track + Search */}
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-white/80 px-3.5 py-1 text-[12.5px] font-semibold uppercase tracking-wider text-emerald-700 dark:border-emerald-900/60 dark:bg-slate-900 dark:text-emerald-400">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              <span>Enhancing Skills • Connecting Placements</span>
            </div>

            <h1 className="mt-4 text-[36px] font-bold leading-[1.12] tracking-tight text-slate-900 sm:text-[50px] dark:text-white">
              AI resume matching built for{' '}
              <span className="text-emerald-600 transition-all duration-300 dark:text-emerald-400">
                {ROTATING_TRACKS[trackIndex]}
              </span>
            </h1>

            <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-slate-600 dark:text-slate-400">
              Upload your resume once, verify extracted skills without bias, explore transparent Fit
              Scores across hiring companies, and track every round right through your official
              offer email.
            </p>

            {/* Dual Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                scrollToSection('jobs-section');
              }}
              className="mt-7 flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex flex-1 items-center px-3 py-2">
                <Search className="h-[18px] w-[18px] shrink-0 text-emerald-600" />
                <input
                  type="text"
                  value={searchKeyword}
                  onChange={(e) => setSearchKeyword(e.target.value)}
                  placeholder="Job title, skill, or company..."
                  className="ml-2.5 w-full bg-transparent text-[14.5px] text-slate-900 placeholder-slate-400 outline-none dark:text-white"
                />
              </div>
              <div className="hidden h-7 w-px bg-slate-200 sm:block dark:bg-slate-800" />
              <div className="flex flex-1 items-center px-3 py-2">
                <MapPin className="h-[18px] w-[18px] shrink-0 text-emerald-600" />
                <input
                  type="text"
                  value={searchLocation}
                  onChange={(e) => setSearchLocation(e.target.value)}
                  placeholder="Location (Bangalore, Remote...)"
                  className="ml-2.5 w-full bg-transparent text-[14.5px] text-slate-900 placeholder-slate-400 outline-none dark:text-white"
                />
              </div>
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-emerald-600 px-6 py-3 text-[14.5px] font-semibold text-white transition hover:bg-emerald-700"
              >
                Find Job
              </button>
            </form>

            {/* Quick Skill Suggestions */}
            <div className="mt-3.5 flex flex-wrap items-center gap-2 text-[13px] text-slate-500 dark:text-slate-400">
              <span>Popular skills:</span>
              {POPULAR_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setSearchKeyword(tag);
                    scrollToSection('jobs-section');
                  }}
                  className="rounded-full border border-slate-200 bg-white/80 px-3 py-0.5 font-medium text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Dynamic Lamicons-Style macOS Window Card */}
          <div className="lg:col-span-5">
            <DynamicHeroStage />
          </div>
        </div>

        {/* 4-CARD STATS STRIP */}
        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => {
            const Icon = stat.icon;
            return (
              <div
                key={stat.label}
                className={`flex items-center gap-4 rounded-2xl bg-white p-5 transition dark:bg-slate-900 ${
                  stat.featured
                    ? 'ring-2 ring-emerald-500/20 shadow-lg'
                    : 'border border-slate-200/80 shadow-xs hover:shadow-md dark:border-slate-800'
                }`}
              >
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ${
                    stat.featured
                      ? 'bg-emerald-600 text-white'
                      : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                  }`}
                >
                  <Icon className="h-6 w-6" />
                </div>
                <div>
                  <p className="font-mono text-[24px] font-bold leading-none text-slate-900 tabular-nums dark:text-white">
                    {stat.value}
                  </p>
                  <p className="mt-1.5 text-[14px] text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* DUAL-SLIDING RECRUITING COMPANIES WITH STATIC CENTER */}
      <section
        id="companies-showcase"
        aria-label="Companies visiting for recruitment"
        className="bg-dot-pattern border-t border-slate-200/80 py-10 dark:border-slate-800 dark:bg-[#13171d] dark:bg-none"
      >
        <div className="mx-auto w-full max-w-[1680px] px-4 text-center sm:px-6 lg:px-10">
          <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-emerald-700 dark:text-emerald-400">
            Recruiting Companies
          </p>
          <h2 className="mt-1.5 text-[28px] font-bold tracking-tight text-slate-900 sm:text-[32px] dark:text-white">
            Trusted by leading hiring companies.
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-[14.5px] text-slate-600 dark:text-slate-400">
            Active companies visiting our platform to shortlist verified students and release
            real-time placement offers.
          </p>
        </div>

        <div className="mx-auto mt-8 grid w-full max-w-[1680px] grid-cols-1 items-center gap-6 px-4 sm:px-6 lg:grid-cols-12 lg:gap-4 lg:px-10">
          {/* LEFT SLIDING TRACK */}
          <div className="lg:col-span-5">
            <div className="mb-2.5 text-left">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                AI &amp; Product Startups
              </p>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                High-growth engineering teams actively shortlisting candidates.
              </p>
            </div>
            <div className="marquee-wrapper relative overflow-hidden rounded-xl py-2">
              <div className="animate-marquee gap-4">
                {[...LEFT_RECRUITING_COMPANIES, ...LEFT_RECRUITING_COMPANIES].map((comp, idx) => (
                  <button
                    key={`left-${comp.name}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSearchKeyword(comp.name);
                      scrollToSection('jobs-section');
                    }}
                    className="flex w-[220px] shrink-0 items-center gap-3.5 rounded-xl border border-slate-200/80 bg-white px-4 py-3.5 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  >
                    <img
                      src={comp.logo}
                      alt={`${comp.name} logo`}
                      className="h-10 w-10 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-bold text-slate-900 dark:text-white">
                        {comp.name}
                      </p>
                      <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                        {comp.sector}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* STATIC CENTER MASCOT */}
          <div className="flex justify-center lg:col-span-2">
            <CenterBridgeIllustration />
          </div>

          {/* RIGHT SLIDING TRACK */}
          <div className="lg:col-span-5">
            <div className="mb-2.5 text-left lg:text-right">
              <p className="text-[11.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Enterprise &amp; Cloud Partners
              </p>
              <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                Global technology employers running structured campus drives.
              </p>
            </div>
            <div className="marquee-wrapper relative overflow-hidden rounded-xl py-2">
              <div className="animate-marquee-reverse gap-4">
                {[...RIGHT_RECRUITING_COMPANIES, ...RIGHT_RECRUITING_COMPANIES].map((comp, idx) => (
                  <button
                    key={`right-${comp.name}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSearchKeyword(comp.name);
                      scrollToSection('jobs-section');
                    }}
                    className="flex w-[220px] shrink-0 items-center gap-3.5 rounded-xl border border-slate-200/80 bg-white px-4 py-3.5 text-left shadow-xs transition hover:border-emerald-500 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  >
                    <img
                      src={comp.logo}
                      alt={`${comp.name} logo`}
                      className="h-10 w-10 shrink-0 rounded-lg"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[14.5px] font-bold text-slate-900 dark:text-white">
                        {comp.name}
                      </p>
                      <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                        {comp.sector}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION: HOW IT WORKS */}
      <section
        id="how-it-works"
        className="border-t border-slate-200/80 bg-white py-10 dark:border-slate-800 dark:bg-[#0f1216]"
      >
        <div className="mx-auto w-full max-w-[1680px] px-4 sm:px-6 lg:px-10">
          <div className="max-w-2xl">
            <h2 className="text-[24px] font-bold tracking-tight text-slate-900 dark:text-white">
              How Let&apos;s Get Placed Works
            </h2>
            <p className="mt-1.5 text-[15px] text-slate-500 dark:text-slate-400">
              Built for students and hiring companies with skill-first transparency.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="h-full rounded-2xl border border-slate-200 bg-slate-50/60 p-5 transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <h3 className="mt-3.5 text-[16.5px] font-semibold text-slate-900 dark:text-white">
                1. Verify Resume &amp; Skills
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-slate-600 dark:text-slate-400">
                Upload your PDF resume, review extracted skills with personal details scrubbed for
                bias-free evaluation, and confirm your profile.
              </p>
            </div>

            <div className="h-full rounded-2xl border border-slate-200 bg-slate-50/60 p-5 transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <Target className="h-5 w-5" />
              </div>
              <h3 className="mt-3.5 text-[16.5px] font-semibold text-slate-900 dark:text-white">
                2. Clear Match &amp; Skill Gaps
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-slate-600 dark:text-slate-400">
                See exact Fit Scores across active jobs, matched vs. missing skills, and a curated
                study plan to close any remaining gaps.
              </p>
            </div>

            <div className="h-full rounded-2xl border border-slate-200 bg-slate-50/60 p-5 transition hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                <MailCheck className="h-5 w-5" />
              </div>
              <h3 className="mt-3.5 text-[16.5px] font-semibold text-slate-900 dark:text-white">
                3. Horizontal Timeline &amp; Offer Mail
              </h3>
              <p className="mt-1.5 text-[14px] leading-relaxed text-slate-600 dark:text-slate-400">
                Track every assessment and interview round horizontally and receive your official
                Offer Letter directly by email once selected.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION: DRAGGABLE SEMICIRCULAR COMPANY & ROLE SHOWCASE */}
      <section
        id="jobs-section"
        className="overflow-hidden border-t border-slate-200/80 bg-[#f4f8f4] bg-dot-pattern py-12 dark:border-slate-800 dark:bg-[#0f1318]"
      >
        <div className="mx-auto w-full max-w-[1680px] px-4 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
                HIRING COMPANIES &amp; PACKAGES
              </span>
              <h2 className="mt-1 text-[26px] font-bold tracking-tight text-slate-900 dark:text-white">
                Featured Open Roles ({filteredJobs.length})
              </h2>
              <p className="mt-1 text-[14.5px] text-slate-600 dark:text-slate-400">
                Explore live packages, cutoffs &amp; required tech stacks rotating live along the arc.
              </p>
            </div>
            {(searchKeyword || searchLocation) && (
              <button
                type="button"
                onClick={() => {
                  setSearchKeyword('');
                  setSearchLocation('');
                }}
                className="text-sm font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
              >
                Reset filter
              </button>
            )}
          </div>
        </div>

        {filteredJobs.length === 0 ? (
          <div className="mx-auto mt-8 max-w-md rounded-2xl border border-dashed border-slate-300 bg-white/90 p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
              No roles match your current filter.
            </p>
          </div>
        ) : (
          <div className="mt-8">
            <div
              onMouseEnter={() => setArcPaused(true)}
              onMouseLeave={() => setArcPaused(false)}
              className="relative mx-auto h-[410px] w-full max-w-[1680px] select-none"
            >
              {filteredJobs.map((job, idx) => {
                const count = filteredJobs.length;
                let rel = idx - arcOffset;
                if (count >= 4) {
                  rel = ((((idx - arcOffset) % count) + count + count / 2) % count) - count / 2;
                }
                const absRel = Math.abs(rel);
                const visible = absRel <= 2.75;
                const translateX = rel * 276;
                const translateY = rel * rel * 18;
                const rotateDeg = rel * 2.4;
                const scale = Math.max(0.86, 1 - absRel * 0.04);
                const zIndex = 40 - Math.round(absRel * 6);
                const bandTone =
                  idx % 3 === 0
                    ? 'bg-[#eaf5fc] dark:bg-sky-950/40'
                    : idx % 3 === 1
                    ? 'bg-[#fdf5e8] dark:bg-amber-950/30'
                    : 'bg-[#ebf9f2] dark:bg-emerald-950/30';

                return (
                  <div
                    key={job.id}
                    style={{
                      transform: `translate(-50%, 0) translate3d(${translateX}px, ${translateY}px, 0) rotate(${rotateDeg}deg) scale(${scale})`,
                      zIndex,
                      opacity: visible ? Math.max(0.25, 1 - absRel * 0.16) : 0,
                      pointerEvents: visible ? 'auto' : 'none',
                    }}
                    className="absolute left-1/2 top-4 flex h-[325px] w-[262px] flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-md sm:w-[272px] dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      {/* Top tinted company showcase header matching Lamicons mentor deck */}
                      <div className={`px-5 pb-4 pt-5 ${bandTone}`}>
                        <div className="flex items-start justify-between gap-2">
                          <CompanyLogo companyName={job.companyName} size={42} />
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-white/90 px-2.5 py-1 font-mono text-[11.5px] font-bold text-emerald-700 shadow-2xs dark:bg-slate-900 dark:text-emerald-300">
                            <IndianRupee className="h-3 w-3" />
                            {job.packageLpa}
                          </span>
                        </div>
                        <p className="mt-3 text-[12.5px] font-bold text-[#0A65CC] dark:text-indigo-300">
                          {job.companyName}
                        </p>
                        <h3 className="mt-0.5 line-clamp-2 text-[15.5px] font-bold leading-snug text-slate-900 dark:text-white">
                          {job.jobRole}
                        </h3>
                      </div>

                      <div className="px-5 pt-3.5">
                        <div className="flex items-center justify-between text-[12px] text-slate-500 dark:text-slate-400">
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="h-3.5 w-3.5 shrink-0" />
                            {job.location}
                          </span>
                          <span className="shrink-0 font-mono text-[11px] font-semibold">
                            {job.minCgpa ? `${job.minCgpa}+ CGPA` : 'Open'}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {job.requiredSkills.slice(0, 4).map((skill) => (
                            <span
                              key={skill}
                              className="rounded-md bg-slate-100 px-2 py-0.5 text-[11.5px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 dark:border-slate-800">
                      <span className="text-[11.5px] text-slate-400">
                        AI Match Ready
                      </span>
                      <button
                        type="button"
                        onClick={() => openModal('signup')}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
                      >
                        <span>Check Fit</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-2 flex items-center justify-center gap-4">
              <button
                type="button"
                onClick={() => setArcOffset((prev) => Math.round(prev) - 1)}
                aria-label="Previous company role"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-2xs transition hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="text-[13px] font-medium text-slate-500 dark:text-slate-400">
                Auto-rotating semicircle • Hover any card to pause
              </span>
              <button
                type="button"
                onClick={() => setArcOffset((prev) => Math.round(prev) + 1)}
                aria-label="Next company role"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-2xs transition hover:border-emerald-500 hover:text-emerald-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* ABOUT & FOOTER SHOWCASE (Correlated Lamicons Emerald Theme) */}
      <section className="border-t border-slate-200/80 bg-[#f4f8f4] bg-dot-pattern py-14 dark:border-slate-800 dark:bg-[#0f1318]">
        <div className="mx-auto grid w-full max-w-[1680px] grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-10">
          {/* Left: About Copy & What We Offer */}
          <div className="lg:col-span-7">
            <span className="text-[12px] font-bold uppercase tracking-[0.14em] text-emerald-600 dark:text-emerald-400">
              ABOUT LET&apos;S GET PLACED
            </span>
            <h2 className="mt-2.5 max-w-2xl text-[30px] font-bold leading-[1.15] tracking-tight text-slate-900 sm:text-[38px] dark:text-white">
              Connecting the next generation of industry-ready talent.
            </h2>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              Let&apos;s Get Placed helps students convert academic projects and PDF resumes into
              tailored ATS applications, AI-driven interview readiness, and direct placement offers.
            </p>

            <div className="mt-6 max-w-2xl rounded-2xl border border-slate-200/90 bg-[#faf9f6] p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <p className="text-[14.5px] font-bold text-slate-900 dark:text-white">
                What We Offer
              </p>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <span className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-[13px] font-medium text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-200">
                  PDF Chunking &amp; 1-Page AI Tailor
                </span>
                <span className="rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-[13px] font-medium text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/50 dark:text-sky-200">
                  1-Week Skill-Gap &amp; Interview Prep
                </span>
                <span className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-1.5 text-[13px] font-medium text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
                  Groq + LangChain Recruiter AI Agent
                </span>
                <span className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-[13px] font-medium text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
                  Horizontal Timeline &amp; Offer Mail
                </span>
              </div>
            </div>
          </div>

          {/* Right: Interactive Auto-Flipping Stacked 3-Window Showcase */}
          <div className="flex flex-col items-center lg:col-span-5 lg:items-end">
            <div
              onMouseEnter={() => setImpactPaused(true)}
              onMouseLeave={() => setImpactPaused(false)}
              className="relative h-[265px] w-full max-w-[430px] pt-8 [perspective:1100px]"
            >
              {[
                {
                  num: '01',
                  title: 'Blind Competency Fit',
                  body: 'Rank every applicant objectively by verified hard skills, PDF project chunks, and GitHub audits with 0% PII bias.',
                  bar: 'bg-violet-300 dark:bg-violet-500',
                  bg: 'bg-violet-50/95 border-violet-200 dark:bg-slate-800 dark:border-violet-800/50',
                },
                {
                  num: '02',
                  title: 'Anti-Hallucination Tailor',
                  body: 'Highlight weak resume bullets, insert real [X%] metric placeholders via Groq AI, and export a 1-page ATS PDF.',
                  bar: 'bg-emerald-300 dark:bg-emerald-500',
                  bg: 'bg-emerald-50/95 border-emerald-200 dark:bg-slate-800 dark:border-emerald-800/50',
                },
                {
                  num: '03',
                  title: 'Our Impact',
                  body: `${activeJobs.length}+ live partner roles, ${Math.max(recruiters.length, new Set(activeJobs.map((j) => j.companyName)).size)}+ registered companies, ${offersSentCount} offers sent, and automated 5-round hiring tracking.`,
                  bar: 'bg-amber-300 dark:bg-amber-500',
                  bg: 'bg-white border-slate-200 dark:bg-slate-900 dark:border-slate-700',
                },
              ].map((card, i) => {
                const pos = (i - impactIdx + 3) % 3;
                const posClasses =
                  pos === 0 && isFlippingOut
                    ? 'z-40 -translate-x-12 -translate-y-4 -rotate-6 scale-95 opacity-0 shadow-xl'
                    : pos === 0
                    ? 'z-30 translate-x-0 translate-y-6 rotate-0 scale-100 opacity-100 shadow-lg'
                    : pos === 1
                    ? 'z-20 translate-x-4 translate-y-3 rotate-1 scale-[0.985] opacity-95 shadow-md'
                    : 'z-10 translate-x-8 translate-y-0 rotate-2 scale-[0.97] opacity-90 shadow-sm';
                return (
                  <button
                    key={card.num}
                    type="button"
                    onClick={() => cycleImpactDeck()}
                    title="Click to flip card"
                    className={`absolute left-0 right-6 top-0 rounded-2xl border p-5 text-left transition-all duration-500 ease-out ${card.bg} ${posClasses}`}
                  >
                    <div className="flex items-center gap-2 border-b border-slate-200/70 pb-3 dark:border-slate-700/70">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                      <div className={`ml-2 h-2 flex-1 rounded-full ${card.bar}`} />
                    </div>
                    <p className="mt-4 font-mono text-xs font-bold text-amber-600 dark:text-amber-400">
                      {card.num}
                    </p>
                    <h3 className="mt-1 text-xl font-bold text-slate-900 dark:text-white">
                      {card.title}
                    </h3>
                    <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">
                      {card.body}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex w-full max-w-[430px] items-center justify-center gap-2 pr-6">
              {['01', '02', '03'].map((label, idx) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => cycleImpactDeck(idx)}
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold transition ${
                    impactIdx === idx
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white/80 text-slate-500 hover:text-slate-800 dark:bg-slate-800 dark:text-slate-400'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* STRUCTURED MULTI-COLUMN FOOTER */}
      <footer className="border-t border-slate-200 bg-white py-10 dark:border-slate-800 dark:bg-[#0f1216]">
        <div className="mx-auto w-full max-w-[1680px] px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            <div className="md:col-span-5">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                  <Briefcase className="h-4 w-4" />
                </span>
                <span className="text-[17px] font-bold text-slate-900 dark:text-white">
                  Let&apos;s Get Placed
                </span>
              </div>
              <p className="mt-3 max-w-sm text-[13.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                AI-powered placement readiness ecosystem bridging students, verified recruiting
                teams, and campus administrators with transparent fit scoring.
              </p>
            </div>

            <div className="md:col-span-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Student Portal
              </h4>
              <ul className="mt-3 space-y-2 text-[13.5px] text-slate-600 dark:text-slate-400">
                <li>
                  <button type="button" onClick={() => openModal('create')} className="hover:text-emerald-600">
                    Upload PDF &amp; Chunks
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openModal('signup')} className="hover:text-emerald-600">
                    1-Page ATS Tailor
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openModal('signup')} className="hover:text-emerald-600">
                    1-Week Interview Prep
                  </button>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Company Recruiting
              </h4>
              <ul className="mt-3 space-y-2 text-[13.5px] text-slate-600 dark:text-slate-400">
                <li>
                  <button type="button" onClick={() => openModal('create')} className="hover:text-emerald-600">
                    Register Company Account
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => openModal('signup')} className="hover:text-emerald-600">
                    Groq + LangChain AI Agent
                  </button>
                </li>
                <li>
                  <a href="#jobs-section" className="hover:text-emerald-600">
                    Browse Featured Roles ({activeJobs.length})
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
                Platform Stack
              </h4>
              <ul className="mt-3 space-y-2 text-[13.5px] text-slate-600 dark:text-slate-400">
                <li>Neon PostgreSQL Sync</li>
                <li>Groq Inference + RAG</li>
                <li>SMTP Offer Dispatch</li>
              </ul>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-5 text-[13px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>&copy; 2026 Let&apos;s Get Placed. Built for transparent campus placements.</span>
            <span>Role-Isolated Portals: Student • Company • Admin</span>
          </div>
        </div>
      </footer>

      {/* AUTHENTICATION MODAL (Only "Sign up" and "Create an account" for Student or Company) */}
      <Modal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title={mode === 'signup' ? 'Sign up to Let’s Get Placed' : 'Create an account'}
        subtitle="AI-based resume matching platform"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'create' && (
            <>
              <div>
                <span className="block text-[13.5px] font-medium text-slate-700 dark:text-slate-300">
                  Account for
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountFor('student');
                      setError('');
                    }}
                    className={`rounded-lg py-2 text-[14px] font-semibold transition ${
                      accountFor === 'student'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Student
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountFor('company');
                      setError('');
                    }}
                    className={`rounded-lg py-2 text-[14px] font-semibold transition ${
                      accountFor === 'company'
                        ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    Company
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="modal-auth-name"
                  className="block text-[14px] font-medium text-slate-700 dark:text-slate-300"
                >
                  Full Name
                </label>
                <input
                  id="modal-auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {accountFor === 'student' && (
                <div>
                  <label
                    htmlFor="modal-auth-phone"
                    className="block text-[14px] font-medium text-slate-700 dark:text-slate-300"
                  >
                    Phone Number (India)
                  </label>
                  <div className="mt-1.5 flex overflow-hidden rounded-xl border border-slate-300 bg-white focus-within:border-emerald-600 dark:border-slate-700 dark:bg-slate-950">
                    <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-[14px] font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200">
                      +91
                    </span>
                    <input
                      id="modal-auth-phone"
                      type="tel"
                      inputMode="numeric"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="98765 43210"
                      maxLength={16}
                      required
                      className="w-full bg-transparent px-3.5 py-2.5 text-[15px] text-slate-900 outline-none dark:text-white"
                    />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    10-digit Indian mobile number starting with 6–9 (saved as +91 XXXXX XXXXX).
                  </p>
                </div>
              )}

              {accountFor === 'company' && (
                <div>
                  <label
                    htmlFor="modal-auth-company"
                    className="block text-[14px] font-medium text-slate-700 dark:text-slate-300"
                  >
                    Company Name
                  </label>
                  <input
                    id="modal-auth-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Enter your company name"
                    className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}
            </>
          )}

          <div>
            <label
              htmlFor="modal-auth-email"
              className="block text-[14px] font-medium text-slate-700 dark:text-slate-300"
            >
              Email
            </label>
            <input
              id="modal-auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@college.edu"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="modal-auth-password"
              className="block text-[14px] font-medium text-slate-700 dark:text-slate-300"
            >
              Password
            </label>
            <input
              id="modal-auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[15px] text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            {mode === 'signup' && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Demo accounts (Aarav, Razorpay, Meera): password{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  demo1234
                </code>
              </p>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[13.5px] font-medium text-rose-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[13.5px] font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full rounded-xl bg-emerald-600 py-2.5 text-[15px] font-semibold text-white transition hover:bg-emerald-700"
          >
            {isSubmitting
              ? 'Please wait...'
              : mode === 'signup'
              ? 'Sign up'
              : 'Create an account'}
          </button>

          <div className="pt-2 text-center text-[14px] text-slate-500">
            {mode === 'signup' ? (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => openModal('create')}
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => openModal('signup')}
                  className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
                >
                  Sign up
                </button>
              </>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}
