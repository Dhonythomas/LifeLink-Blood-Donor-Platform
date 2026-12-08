import { Link } from 'react-router-dom';
import { EyeOff, HandHeart, ShieldCheck } from 'lucide-react';
import { Drop3D } from '../../components/drop3d/Drop3D.jsx';
import { Logo, LogoMark } from '../../components/Logo.jsx';
import { cn } from '../../lib/format.js';

const POINTS = [
  { icon: ShieldCheck, title: 'Verified donors only', text: 'Every donor profile is reviewed before they can be matched.' },
  { icon: EyeOff, title: 'Your privacy comes first', text: 'Exact addresses are never shown. Phone numbers are shared only with consent.' },
  { icon: HandHeart, title: 'Free, for everyone', text: 'No fees, no middlemen. Donors and families connect directly.' },
];

/** Two-column frame shared by sign in and register. */
export function AuthShell({ title, subtitle, children, wide = false }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
      <main id="main" className="flex flex-col px-5 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <Logo />
          <Link to="/" className="text-sm font-semibold text-stone-600 hover:text-stone-900">Back to home</Link>
        </header>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className={cn('w-full', wide ? 'max-w-2xl' : 'max-w-md')}>
            <h1 className="font-display text-3xl font-semibold text-stone-900">{title}</h1>
            {subtitle && <p className="mt-2 text-[15px] text-stone-600">{subtitle}</p>}
            <div className="mt-8">{children}</div>
          </div>
        </div>
      </main>

      <aside className="relative hidden overflow-hidden bg-wine-900 text-white lg:block">
        {/* Pinned to the window so the drop stays in view even beside a long form. */}
        <div className="sticky top-0 flex h-screen flex-col px-12 pb-12 pt-8">
          <div className="relative mb-8 min-h-[120px] flex-1">
            <div className="pointer-events-none absolute left-1/2 top-1/2 size-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-600/25 blur-3xl" aria-hidden />
            <Drop3D mark="pulse" className="absolute inset-0" fallback={<LogoMark className="size-28 drop-shadow-[0_12px_24px_rgba(200,16,46,0.35)]" />} />
          </div>
          <div>
            <p className="font-display text-[28px] font-semibold leading-snug">When a patient needs blood, the first hour matters.</p>
            <p className="mt-3 max-w-sm text-[15px] leading-relaxed text-white/70">LifeLink alerts compatible, verified donors nearby, so families spend less time searching and more time with the patient.</p>
            <ul className="mt-8 space-y-6">
              {POINTS.map((p) => (
                <li key={p.title} className="flex gap-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10"><p.icon className="size-5" aria-hidden /></span>
                  <div><p className="font-semibold">{p.title}</p><p className="mt-0.5 text-sm leading-relaxed text-white/65">{p.text}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
    </div>
  );
}
