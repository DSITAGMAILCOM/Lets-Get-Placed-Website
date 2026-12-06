import React from 'react';
import { Briefcase, Sun, Moon, LogOut, ShieldCheck, Sparkles } from 'lucide-react';

/**
 * Role-Isolated Portal Header
 * Renders ONLY navigation items belonging to the authenticated user's role.
 * Cross-role switching is intentionally omitted to preserve strict RBAC isolation.
 */
export function TopBar({
  role,
  currentUser,
  portalTabs = [],
  activeTab,
  onSelectTab,
  onSignOut,
  theme,
  onToggleTheme,
}) {
  const roleBadge =
    role === 'STUDENT'
      ? { label: 'Student Portal', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800' }
      : role === 'RECRUITER'
      ? { label: currentUser?.companyName ? `${currentUser.companyName} Portal` : 'Company Portal', cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800' }
      : { label: 'Admin Console', cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800' };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/95">
      <div className="flex w-full flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand + Role Identity */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0A65CC] text-white">
            <Briefcase className="h-5 w-5" />
          </div>
          <div className="flex items-center gap-2.5">
            <span className="text-[18px] font-bold tracking-tight text-slate-900 dark:text-white">
              Let&apos;s Get Placed
            </span>
            <span
              className={`hidden rounded-full border px-2.5 py-0.5 text-[12px] font-semibold sm:inline-flex ${roleBadge.cls}`}
            >
              {roleBadge.label}
            </span>
          </div>
        </div>

        {/* Role-Specific Navigation Only */}
        {portalTabs.length > 0 && (
          <nav
            aria-label={`${roleBadge.label} Navigation`}
            className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
          >
            {portalTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab?.(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13.5px] font-medium transition ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white'
                      : tab.id === 'agent'
                      ? 'text-indigo-700 hover:bg-indigo-50 dark:text-indigo-300 dark:hover:bg-indigo-950/60'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.id === 'agent' && <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />}
                  {tab.label}
                </button>
              );
            })}
          </nav>
        )}

        {/* Authenticated User + Sign Out + Theme */}
        <div className="flex items-center gap-2.5">
          {currentUser && (
            <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-[13px] lg:flex dark:border-slate-800 dark:bg-slate-900">
              {role === 'ADMIN' && <ShieldCheck className="h-3.5 w-3.5 text-amber-600" />}
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {currentUser.name}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-[13.5px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
