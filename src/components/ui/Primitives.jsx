import React from 'react';
import { Check, AlertCircle, X } from 'lucide-react';

/**
 * Circular Progress Ring (Donut Gauge)
 * Clean SVG stroke animation with centered tabular value.
 */
export function CircularProgress({
  value = 0,
  size = 84,
  strokeWidth = 7,
  label,
  sublabel,
  tone = 'auto',
}) {
  const clamped = Math.min(100, Math.max(0, Number(value) || 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  let resolvedTone = tone;
  if (tone === 'auto') {
    if (clamped >= 80) resolvedTone = 'emerald';
    else if (clamped >= 60) resolvedTone = 'indigo';
    else resolvedTone = 'amber';
  }

  const strokeClasses = {
    emerald: 'stroke-emerald-500 dark:stroke-emerald-400',
    indigo: 'stroke-indigo-600 dark:stroke-indigo-400',
    amber: 'stroke-amber-500 dark:stroke-amber-400',
    sky: 'stroke-sky-500 dark:stroke-sky-400',
  };

  const textSize =
    size >= 96 ? 'text-xl' : size >= 72 ? 'text-base' : 'text-[13px]';

  return (
    <div className="inline-flex flex-col items-center text-center">
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90 transform">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-slate-200 dark:stroke-slate-800"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className={`transition-all duration-700 ease-out ${strokeClasses[resolvedTone] || strokeClasses.indigo}`}
          />
        </svg>
        <span
          className={`absolute font-mono font-semibold tracking-tight text-slate-900 tabular-nums dark:text-white ${textSize}`}
        >
          {Math.round(clamped)}%
        </span>
      </div>
      {label && (
        <span className="mt-2.5 text-[14px] font-semibold text-slate-800 dark:text-slate-100">
          {label}
        </span>
      )}
      {sublabel && (
        <span className="mt-0.5 text-[12.5px] text-slate-500 dark:text-slate-400">
          {sublabel}
        </span>
      )}
    </div>
  );
}

export function SkillChip({ label, variant = 'neutral', onRemove }) {
  const styles = {
    matched:
      'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60',
    missing:
      'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60',
    neutral:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
    indigo:
      'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] font-medium leading-none ${styles[variant]}`}
    >
      {variant === 'matched' && <Check className="h-3.5 w-3.5 shrink-0" />}
      {variant === 'missing' && <AlertCircle className="h-3.5 w-3.5 shrink-0" />}
      <span>{label}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="ml-0.5 rounded-full p-0.5 text-current opacity-60 transition hover:bg-black/10 hover:opacity-100 dark:hover:bg-white/10"
          aria-label={`Remove ${label}`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </span>
  );
}

export function StatusPill({ status }) {
  const map = {
    ACTIVE: {
      label: 'Active',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
    },
    DORMANT: {
      label: 'Dormant',
      cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/60',
    },
    PENDING_RESUME: {
      label: 'Pending Resume',
      cls: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    },
    SUSPENDED: {
      label: 'Suspended',
      cls: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
    },
  };
  const cfg = map[status] || map.ACTIVE;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[12.5px] font-medium ${cfg.cls}`}
    >
      {cfg.label}
    </span>
  );
}

export function Modal({ open, onClose, title, subtitle, children, maxWidth = 'max-w-2xl' }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-7 dark:border-slate-800 dark:bg-slate-900`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div>
            <h3 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {title}
            </h3>
            {subtitle && (
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="mt-5">{children}</div>
      </div>
    </div>
  );
}

const BRAND_LOGOS = {
  google:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23ffffff'/%3E%3Cpath d='M30.5 20.2c0-.7-.1-1.4-.2-2.1H20v4.1h5.9c-.3 1.4-1.1 2.6-2.2 3.4v2.8h3.6c2.1-1.9 3.2-4.8 3.2-8.2z' fill='%234285F4'/%3E%3Cpath d='M20 31c3 0 5.5-1 7.3-2.6l-3.6-2.8c-1 .7-2.2 1.1-3.7 1.1-2.8 0-5.2-1.9-6.1-4.5h-3.7v2.9C12 28.6 15.7 31 20 31z' fill='%2334A853'/%3E%3Cpath d='M13.9 22.2c-.2-.7-.3-1.4-.3-2.2s.1-1.5.3-2.2v-2.9h-3.7C9.4 16.5 9 18.2 9 20s.4 3.5 1.2 5.1l3.7-2.9z' fill='%23FBBC05'/%3E%3Cpath d='M20 13.3c1.6 0 3.1.6 4.2 1.7l3.2-3.2C25.5 10 23 9 20 9c-4.3 0-8 2.4-9.8 5.9l3.7 2.9c.9-2.6 3.3-4.5 6.1-4.5z' fill='%23EA4335'/%3E%3C/svg%3E",
  microsoft:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23ffffff'/%3E%3Crect x='9' y='9' width='10' height='10' fill='%23F25022'/%3E%3Crect x='21' y='9' width='10' height='10' fill='%237FBA00'/%3E%3Crect x='9' y='21' width='10' height='10' fill='%2300A4EF'/%3E%3Crect x='21' y='21' width='10' height='10' fill='%23FFB900'/%3E%3C/svg%3E",
  apple:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23111827'/%3E%3Cpath d='M24.6 20.6c0-2.5 2-3.7 2.1-3.8-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-2-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3.1 2.4 1.2-.1 1.7-.8 3.2-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1-.1-2.7-1-2.7-3.8zm-2.4-7.2c.7-.8 1.1-1.9 1-3-.9 0-2.1.6-2.8 1.4-.6.7-1.1 1.8-1 2.9 1.1.1 2.1-.5 2.8-1.3z' fill='%23ffffff'/%3E%3C/svg%3E",
  amazon:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23FFF7ED'/%3E%3Ctext x='20' y='23' text-anchor='middle' font-family='Arial,sans-serif' font-weight='800' font-size='18' fill='%23111827'%3Ea%3C/text%3E%3Cpath d='M11 27.5c5.5 3.2 12.5 3.2 18 0' stroke='%23FF9900' stroke-width='2.4' stroke-linecap='round' fill='none'/%3E%3Cpath d='M27.2 26.2l2.3 1.2-.8 2.4' stroke='%23FF9900' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' fill='none'/%3E%3C/svg%3E",
  razorpay:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23072654'/%3E%3Cpath d='M22 9l-8 14h6l-2 8 10-15h-6l4-7z' fill='%233395FF'/%3E%3C/svg%3E",
  atlassian:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%230052CC'/%3E%3Cpath d='M14.2 21.8c-.5-.6-1.4-.5-1.7.2l-3.3 6.6c-.3.6.1 1.4.8 1.4h6.7c.4 0 .8-.2 1-.6 1.2-2.5.4-5.7-3.5-7.6z' fill='%232684FF'/%3E%3Cpath d='M20.4 10.4c-2.2 3.5-2.5 8-.7 12.1l3.4 6.9c.2.4.6.6 1 .6h6.6c.7 0 1.2-.7.8-1.4L21.9 10.4c-.3-.7-1.2-.7-1.5 0z' fill='%23ffffff'/%3E%3C/svg%3E",
  meta:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%23EFF6FF'/%3E%3Cpath d='M10.5 23.5c0-4.2 2.4-7.5 4.8-7.5 2 0 3.3 1.7 4.7 4 1.4-2.3 2.7-4 4.7-4 2.4 0 4.8 3.3 4.8 7.5 0 2.7-1.4 4.5-3.4 4.5-1.8 0-3-1.4-4.7-4.2l-1.4-2.3-1.4 2.3c-1.7 2.8-2.9 4.2-4.7 4.2-2 0-3.4-1.8-3.4-4.5z' stroke='%230668E1' stroke-width='2.6' fill='none' stroke-linejoin='round'/%3E%3C/svg%3E",
  credflow:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%234F46E5'/%3E%3Cpath d='M20 9L30 28H10L20 9Z' fill='none' stroke='white' stroke-width='2.4'/%3E%3Ccircle cx='20' cy='22' r='3' fill='%2334D399'/%3E%3C/svg%3E",
  finstack:
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Crect width='40' height='40' rx='10' fill='%230F766E'/%3E%3Crect x='10' y='24' width='20' height='4' rx='2' fill='%2399F6E4'/%3E%3Crect x='13' y='18' width='17' height='4' rx='2' fill='%23ffffff'/%3E%3Crect x='16' y='12' width='14' height='4' rx='2' fill='%235EEAD4'/%3E%3C/svg%3E",
};

/**
 * Resolves a crisp company logo SVG or clean monogram tile for any registered company.
 */
export function CompanyLogo({ companyName = '', size = 34 }) {
  const lower = String(companyName).trim().toLowerCase();
  const matchedKey = Object.keys(BRAND_LOGOS).find((k) => lower.includes(k));
  if (matchedKey) {
    return (
      <img
        src={BRAND_LOGOS[matchedKey]}
        alt={`${companyName} logo`}
        width={size}
        height={size}
        className="shrink-0 rounded-xl border border-slate-200/80 bg-white object-contain shadow-2xs dark:border-slate-700"
        style={{ width: size, height: size }}
      />
    );
  }
  const initials = String(companyName || 'C')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  return (
    <span
      aria-label={`${companyName} monogram`}
      className="inline-flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0A65CC] to-indigo-600 font-bold text-white shadow-2xs"
      style={{ width: size, height: size, fontSize: Math.max(11, Math.round(size * 0.36)) }}
    >
      {initials || 'C'}
    </span>
  );
}
