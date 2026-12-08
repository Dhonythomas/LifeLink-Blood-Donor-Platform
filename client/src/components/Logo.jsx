import { Link } from 'react-router-dom';
import { cn } from '../lib/format.js';

export function LogoMark({ className }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <path d="M16 2.5c-1 0-9 9.2-9 16a9 9 0 0 0 18 0c0-6.8-8-16-9-16Z" fill="#c8102e" />
      <path d="M10.5 19.5h3l1.5-3 2.5 6 1.5-3h2.5" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ to = '/', light = false, className }) {
  return (
    <Link to={to} className={cn('inline-flex items-center gap-2', className)} aria-label="LifeLink home">
      <LogoMark />
      <span className={cn('font-display text-[22px] font-bold tracking-tight', light ? 'text-white' : 'text-stone-900')}>LifeLink</span>
    </Link>
  );
}
