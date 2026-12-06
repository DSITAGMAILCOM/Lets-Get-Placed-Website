import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Copyright-safe partner entries with original vector logo emblems, mottos,
 * taglines, and quotes. Replace `logoSvg` / `logoUrl` and copy with real
 * partner assets when connecting your live partner directory.
 */
const PARTNER_SLIDES = [
  {
    id: 'partner-1',
    name: 'Apex Horizon',
    tagline: 'Cloud Automation • Campus Cohort',
    motto: 'Engineering with clarity, hiring for curiosity.',
    quote:
      'We look for builders who understand core fundamentals and enjoy solving real customer problems together.',
    author: 'Engineering Hiring Lead',
    // REPLACE WITH REAL LOGO URL if using raster/external assets
    logoUrl:
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' fill='none'%3E%3Cdefs%3E%3ClinearGradient id='g1' x1='0' y1='0' x2='48' y2='48' gradientUnits='userSpaceOnUse'%3E%3Cstop stop-color='%234F46E5'/%3E%3Cstop offset='1' stop-color='%237C3AED'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='48' height='48' rx='12' fill='url(%23g1)'/%3E%3Cpath d='M24 12L35.5 33H12.5L24 12Z' stroke='white' stroke-width='2.6' stroke-linejoin='round'/%3E%3Ccircle cx='24' cy='26.5' r='3.5' fill='%2334D399'/%3E%3C/svg%3E",
  },
  {
    id: 'partner-2',
    name: 'Solstice Data',
    tagline: 'Applied Analytics • Early Career Track',
    motto: 'Turning complex data into dependable decisions.',
    quote:
      'Hands-on projects and clear reasoning matter far more to our team than memorized buzzwords.',
    author: 'Talent & Culture Team',
    // REPLACE WITH REAL LOGO URL
    logoUrl:
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' fill='none'%3E%3Cdefs%3E%3ClinearGradient id='g2' x1='0' y1='0' x2='48' y2='48' gradientUnits='userSpaceOnUse'%3E%3Cstop stop-color='%230284C7'/%3E%3Cstop offset='1' stop-color='%2306B6D4'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='48' height='48' rx='12' fill='url(%23g2)'/%3E%3Ccircle cx='24' cy='24' r='10.5' stroke='white' stroke-width='2.6'/%3E%3Ccircle cx='24' cy='24' r='4.2' fill='white'/%3E%3C/svg%3E",
  },
  {
    id: 'partner-3',
    name: 'Meridian Cloud',
    tagline: 'Distributed Systems • Hybrid Roles',
    motto: 'Reliable software built by curious minds.',
    quote:
      'Show us what you built, what broke along the way, and how you improved it.',
    author: 'Platform Engineering Panel',
    // REPLACE WITH REAL LOGO URL
    logoUrl:
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' fill='none'%3E%3Cdefs%3E%3ClinearGradient id='g3' x1='0' y1='0' x2='48' y2='48' gradientUnits='userSpaceOnUse'%3E%3Cstop stop-color='%23059669'/%3E%3Cstop offset='1' stop-color='%2310B981'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='48' height='48' rx='12' fill='url(%23g3)'/%3E%3Crect x='13' y='13' width='9' height='22' rx='3' fill='white'/%3E%3Crect x='26' y='19' width='9' height='16' rx='3' fill='%23D1FAE5'/%3E%3C/svg%3E",
  },
  {
    id: 'partner-4',
    name: 'Lumen Works',
    tagline: 'Product Engineering • Graduate Program',
    motto: 'Thoughtful products designed for everyone.',
    quote:
      'Great teammates ask clear questions and write code that others enjoy maintaining.',
    author: 'Campus Recruiting Lead',
    // REPLACE WITH REAL LOGO URL
    logoUrl:
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 48' fill='none'%3E%3Cdefs%3E%3ClinearGradient id='g4' x1='0' y1='0' x2='48' y2='48' gradientUnits='userSpaceOnUse'%3E%3Cstop stop-color='%23D97706'/%3E%3Cstop offset='1' stop-color='%23F59E0B'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='48' height='48' rx='12' fill='url(%23g4)'/%3E%3Cpath d='M16 24H32M24 16V32' stroke='white' stroke-width='3' stroke-linecap='round'/%3E%3Ccircle cx='24' cy='24' r='12' stroke='white' stroke-opacity='0.35' stroke-width='2'/%3E%3C/svg%3E",
  },
];

export function RecruiterSlider({ items = PARTNER_SLIDES, intervalMs = 5000 }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const count = items.length;

  useEffect(() => {
    if (isPaused || count <= 1) return undefined;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % count);
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [isPaused, count, intervalMs]);

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % count);

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  return (
    <section
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured hiring partners"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      className="w-full rounded-2xl border border-white/80 bg-white/92 p-7 text-slate-900 shadow-2xl backdrop-blur-xl outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <span className="inline-flex items-center gap-2 text-[12.5px] font-semibold uppercase tracking-wider text-indigo-600">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Hiring Partner Spotlight
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous company slide"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next company slide"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-indigo-300 hover:text-indigo-600"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Sliding Track */}
      <div className="mt-5 overflow-hidden" aria-live="polite">
        <div
          className="flex transition-transform duration-500 ease-out"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
        >
          {items.map((item) => (
            <article key={item.id} className="w-full shrink-0 pr-1">
              <div className="flex items-center gap-3.5">
                <img
                  src={item.logoUrl}
                  alt={`${item.name} logo`}
                  className="h-12 w-12 shrink-0 rounded-xl shadow-xs"
                />
                <div className="min-w-0">
                  <h2 className="truncate text-[17px] font-bold text-slate-900">
                    {item.name}
                  </h2>
                  <p className="truncate text-[13.5px] font-medium text-indigo-600">
                    {item.tagline}
                  </p>
                </div>
              </div>

              <p className="mt-5 text-[19px] font-semibold leading-snug tracking-tight text-slate-900">
                {item.motto}
              </p>

              <blockquote className="mt-4 rounded-xl border-l-4 border-indigo-600 bg-slate-50/90 p-4">
                <p className="text-[14.5px] leading-relaxed text-slate-700">
                  &ldquo;{item.quote}&rdquo;
                </p>
                <footer className="mt-2.5 text-[12.5px] font-semibold text-slate-500">
                  — {item.author}, {item.name}
                </footer>
              </blockquote>
            </article>
          ))}
        </div>
      </div>

      {/* Dots */}
      <div className="mt-5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveIndex(idx)}
              aria-label={`Show slide ${idx + 1}: ${item.name}`}
              aria-current={idx === activeIndex ? 'true' : 'false'}
              className={`h-2 rounded-full transition-all ${
                idx === activeIndex
                  ? 'w-7 bg-indigo-600'
                  : 'w-2 bg-slate-300 hover:bg-slate-400'
              }`}
            />
          ))}
        </div>
        <span className="font-mono text-[12px] text-slate-400">
          {activeIndex + 1} / {count}
        </span>
      </div>
    </section>
  );
}
