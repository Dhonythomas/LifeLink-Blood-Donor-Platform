import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bell, CircleCheck, EyeOff, HandHeart, MapPin, Menu, Phone, Search, ShieldCheck, Siren, X } from 'lucide-react';
import { BloodDrop, groupLabel } from '../../components/blood.jsx';
import { Logo } from '../../components/Logo.jsx';
import { Drop3D } from '../../components/drop3d/Drop3D.jsx';
import { ScrollStory } from '../../components/drop3d/ScrollStory.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Skeleton } from '../../components/ui/Feedback.jsx';
import { BloodGroupPicker, CityInput, Input } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { cn, homeFor } from '../../lib/format.js';

const NAV = [['How it works', '#how-it-works'], ['Become a donor', '#donate'], ['Emergency', '#emergency'], ['Privacy', '#privacy']];

export default function Home() {
  return (
    <div className="min-h-screen bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:shadow-lg">Skip to content</a>
      <SiteHeader />
      <main id="main">
        <Hero />
        <Stats />
        <ScrollStory />
        <HowItWorks />
        <DonorSection />
        <EmergencySection />
        <PrivacySection />
      </main>
      <SiteFooter />
    </div>
  );
}

function SiteHeader() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-stone-200/80 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
        <Logo />
        <nav aria-label="Main" className="hidden items-center gap-7 md:flex">
          {NAV.map(([label, href]) => <a key={href} href={href} className="text-sm font-medium text-stone-600 hover:text-stone-900">{label}</a>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          {user ? (
            <Button as={Link} to={homeFor(user.role)}>Go to dashboard</Button>
          ) : (
            <>
              <Button as={Link} to="/login" variant="ghost">Sign in</Button>
              <Button as={Link} to="/register">Get started</Button>
            </>
          )}
        </div>
        <button className="grid size-10 place-items-center rounded-lg text-stone-700 hover:bg-stone-100 md:hidden" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-stone-200 bg-white px-5 py-4 md:hidden">
          <nav aria-label="Mobile" className="flex flex-col">
            {NAV.map(([label, href]) => <a key={href} href={href} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-[15px] font-medium text-stone-700 hover:bg-stone-50">{label}</a>)}
          </nav>
          <div className="mt-3 flex gap-2">
            {user ? <Button as={Link} to={homeFor(user.role)} className="flex-1">Go to dashboard</Button> : (
              <>
                <Button as={Link} to="/login" variant="secondary" className="flex-1">Sign in</Button>
                <Button as={Link} to="/register" className="flex-1">Get started</Button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

/** The hero opens with the thing people most need to know: who can give blood to whom. */
function Hero() {
  const meta = useMeta();
  const { user } = useAuth();
  const [group, setGroup] = useState('A+');
  const [bump, setBump] = useState(false);
  const donors = meta.receivesFrom[group] || [];
  const requestTo = user?.role === 'RECIPIENT' ? `/recipient/requests/new?bloodGroup=${encodeURIComponent(group)}` : `/register?role=recipient&next=${encodeURIComponent(`/recipient/requests/new?bloodGroup=${group}`)}`;

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-brand-50/70 to-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.05fr_0.95fr] lg:pb-24 lg:pt-20">
        <div>
          <h1 className="font-display text-[40px] font-semibold leading-[1.05] text-stone-900 sm:text-6xl">
            {['When someone', 'needs blood, reach', 'the donors nearby.'].map((line, i) => (
              <span key={line} className="line-mask"><span style={{ '--d': `${200 + i * 130}ms` }}>{line}</span></span>
            ))}
          </h1>
          <p className="mt-5 max-w-xl animate-rise text-lg leading-relaxed text-stone-600" style={{ '--d': '750ms' }}>
            LifeLink alerts verified donors with a compatible blood group in your city, so families spend less time searching and more time with the patient. Free to use, private by design.
          </p>
          <div className="mt-8 flex animate-rise flex-wrap gap-3" style={{ '--d': '900ms' }}>
            <Button as={Link} to={user?.role === 'RECIPIENT' ? '/recipient/requests/new' : '/register?role=recipient'} size="lg" icon={Siren}>Request blood</Button>
            <Button as={Link} to={user?.role === 'DONOR' ? '/donor' : '/register?role=donor'} size="lg" variant="secondary" icon={HandHeart}>Become a donor</Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-stone-600">
            {['Verified donors only', 'Exact addresses never shown', 'Phone shared only with consent'].map((t) => (
              <li key={t} className="flex items-center gap-1.5"><CircleCheck className="size-4 text-emerald-600" aria-hidden />{t}</li>
            ))}
          </ul>
        </div>

        <div className="relative">
         {/* Decorative 3D drop that wears the selected blood group. Desktop only: phones keep the page light. */}
         <Drop3D
           intro
           label={groupLabel(group)}
           onImpact={() => { setBump(true); setTimeout(() => setBump(false), 700); }}
           className="pointer-events-none absolute -right-10 -top-[222px] z-10 hidden h-[312px] w-[170px] lg:block"
           fallback={<BloodDrop group={group} size={76} className="mt-44" />}
         />
         <div className={cn('rounded-3xl border border-stone-200 bg-white p-5 shadow-xl shadow-stone-900/5 sm:p-7', bump && 'animate-bump')}>
          <h2 className="font-display text-xl font-semibold text-stone-900 lg:pr-28">Who can give blood to your patient?</h2>
          <p className="mt-1 text-sm text-stone-500">Pick the patient’s blood group.</p>
          <BloodGroupPicker label="Patient’s blood group" className="mt-5 [&>legend]:sr-only" value={group} onChange={setGroup} />

          <div className="mt-6 rounded-2xl bg-stone-50 p-4" aria-live="polite">
            <p className="text-sm text-stone-600">A <strong className="font-semibold text-stone-900">{groupLabel(group)}</strong> patient can receive red blood cells from:</p>
            <div key={group} className="mt-3 flex min-h-[64px] animate-pop-in flex-wrap gap-2.5">
              {donors.length === 0
                ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-14 w-11" />)
                : donors.map((g) => <BloodDrop key={g} group={g} size={44} tone={g === group ? 'solid' : 'soft'} />)}
            </div>
          </div>
          <Button as={Link} to={requestTo} className="mt-5 w-full" size="lg" iconRight={ArrowRight}>Request {groupLabel(group)} blood</Button>
          <p className="mt-3 text-xs leading-relaxed text-stone-500">General guidance only. A licensed blood bank or healthcare professional must confirm compatibility.</p>
         </div>
        </div>
      </div>
    </section>
  );
}

function Stats() {
  const { data } = useFetch('/public/stats');
  const items = [
    ['Verified donors', data?.verifiedDonors],
    ['Requests fulfilled', data?.requestsFulfilled],
    ['Donations recorded', data?.donationsRecorded],
    ['Cities covered', data?.citiesCovered],
  ];
  return (
    <section aria-label="Platform statistics" className="border-y border-stone-200 bg-white">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 divide-stone-200 px-5 py-2 md:grid-cols-4 md:divide-x">
        {items.map(([label, value]) => (
          <div key={label} className="px-4 py-5 text-center md:py-6">
            <dd className="font-display text-3xl font-semibold tabular-nums text-stone-900">{value == null ? <Skeleton className="mx-auto h-8 w-14" /> : value.toLocaleString('en-IN')}</dd>
            <dt className="mt-1 text-sm text-stone-500">{label}</dt>
          </div>
        ))}
      </dl>
    </section>
  );
}

const TRACKS = [
  {
    title: 'If you need blood',
    steps: [
      ['Describe the request', 'Enter the patient’s blood group, how many units, the hospital and how urgent it is.'],
      ['Donors are alerted', 'Verified donors with a compatible group, within their travel radius, are notified at once.'],
      ['Confirm the donation', 'See who accepted, contact them if they agreed to share a number, and mark each donation as done.'],
    ],
  },
  {
    title: 'If you want to donate',
    steps: [
      ['Create your profile', 'Add your blood group, city and a rough area. An administrator verifies the profile.'],
      ['Get matched requests', 'You only hear about requests you can safely help with and are close enough to reach.'],
      ['Accept or decline', 'Decide in your own time. Your phone number is shared only if you tick the box.'],
    ],
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-16 bg-stone-50 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-5">
        <h2 className="max-w-2xl font-display text-3xl font-semibold text-stone-900 sm:text-4xl">Three steps, whichever side you are on</h2>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {TRACKS.map((t) => (
            <div key={t.title} className="rounded-3xl border border-stone-200 bg-white p-6 sm:p-8">
              <h3 className="font-display text-xl font-semibold text-stone-900">{t.title}</h3>
              <ol className="mt-6 space-y-6">
                {t.steps.map(([title, text], i) => (
                  <li key={title} className="flex gap-4">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-600 font-display text-sm font-bold text-white">{i + 1}</span>
                    <div><p className="font-semibold text-stone-900">{title}</p><p className="mt-1 text-[15px] leading-relaxed text-stone-600">{text}</p></div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function DonorSection() {
  const meta = useMeta();
  const navigate = useNavigate();
  const [form, setForm] = useState({ bloodGroup: '', city: '' });
  const { eligibility: e } = meta;
  const go = (ev) => {
    ev.preventDefault();
    const p = new URLSearchParams({ role: 'donor' });
    if (form.bloodGroup) p.set('bloodGroup', form.bloodGroup);
    if (form.city) p.set('city', form.city);
    navigate(`/register?${p}`);
  };
  return (
    <section id="donate" className="scroll-mt-16 py-16 sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <div>
          <h2 className="font-display text-3xl font-semibold text-stone-900 sm:text-4xl">One donation can help up to three people</h2>
          <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-stone-600">Register once and we only contact you when a request matches your blood group and is within the distance you set. Pause at any time.</p>
          <ul className="mt-6 space-y-3 text-[15px] text-stone-700">
            {[
              `Aged ${e.minAge} to ${e.maxAge} and in good health`,
              `Weigh at least ${e.minWeightKg} kg`,
              `At least ${e.intervalDays} days since your last donation`,
            ].map((t) => <li key={t} className="flex items-start gap-2.5"><CircleCheck className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-hidden />{t}</li>)}
          </ul>
          <p className="mt-4 text-[13px] text-stone-500">General guidance. The blood bank’s own screening always has the final say.</p>
        </div>

        <form onSubmit={go} className="rounded-3xl border border-stone-200 bg-stone-50 p-6 sm:p-8">
          <h3 className="font-display text-xl font-semibold text-stone-900">Start your donor profile</h3>
          <p className="mt-1 text-sm text-stone-500">Two details now, the rest on the next page.</p>
          <div className="mt-6 space-y-5">
            <BloodGroupPicker value={form.bloodGroup} onChange={(bloodGroup) => setForm({ ...form, bloodGroup })} />
            <CityInput value={form.city} onChange={(city) => setForm({ ...form, city })} placeholder="e.g. Pune" />
            <Button type="submit" size="lg" icon={HandHeart} className="w-full">Continue to registration</Button>
          </div>
        </form>
      </div>
    </section>
  );
}

function EmergencySection() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ bloodGroup: '', city: '', hospitalName: '' });

  const go = (ev) => {
    ev.preventDefault();
    const p = new URLSearchParams({ urgency: 'CRITICAL' });
    Object.entries(form).forEach(([k, v]) => v && p.set(k, v));
    const target = `/recipient/requests/new?${p}`;
    if (user?.role === 'RECIPIENT') navigate(target);
    else if (user) navigate('/login'); // a donor or admin must sign in with a recipient account
    else navigate(`/register?role=recipient&next=${encodeURIComponent(target)}`);
  };

  return (
    <section id="emergency" className="scroll-mt-16 bg-wine-900 py-16 text-white sm:py-24">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 lg:grid-cols-2">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-sm font-semibold"><Siren className="size-4" aria-hidden />Emergency request</span>
          <h2 className="mt-5 font-display text-3xl font-semibold sm:text-4xl">Need blood urgently?</h2>
          <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-white/75">Critical requests go to more donors and appear first in their list. Fill in three details and we will pre-fill the rest of the form for you.</p>
          <div className="mt-8 flex items-start gap-3 rounded-2xl bg-white/10 p-4 text-sm leading-relaxed text-white/85">
            <Phone className="mt-0.5 size-5 shrink-0" aria-hidden />
            <p>If a life is at risk right now, call your local emergency number (112 in India) or go to the nearest hospital blood bank first. LifeLink helps you find additional donors. It does not replace emergency care.</p>
          </div>
        </div>

        <form onSubmit={go} className="rounded-3xl bg-white p-6 text-stone-800 sm:p-8">
          <BloodGroupPicker label="Patient’s blood group" value={form.bloodGroup} onChange={(bloodGroup) => setForm({ ...form, bloodGroup })} />
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <CityInput value={form.city} onChange={(city) => setForm({ ...form, city })} />
            <Input label="Hospital" icon={MapPin} value={form.hospitalName} onChange={(e) => setForm({ ...form, hospitalName: e.target.value })} placeholder="Hospital name" />
          </div>
          <Button type="submit" size="lg" icon={Siren} className="mt-6 w-full">Start emergency request</Button>
          <p className="mt-3 text-center text-[13px] text-stone-500">{user?.role === 'RECIPIENT' ? 'You are signed in. Your details are pre-filled.' : 'You will create a free account first. It takes under two minutes.'}</p>
        </form>
      </div>
    </section>
  );
}

const PRIVACY = [
  { icon: ShieldCheck, title: 'Every donor is reviewed', text: 'An administrator checks each profile before it appears in search or receives requests.' },
  { icon: EyeOff, title: 'No exact addresses', text: 'We store an approximate location and show only a distance range, such as “within 10 km”.' },
  { icon: Phone, title: 'Contact only with consent', text: 'A donor’s phone number reaches the recipient only when the donor ticks the box when accepting.' },
  { icon: Bell, title: 'You stay in control', text: 'Pause availability, decline any request, and report anything that looks wrong.' },
];

function PrivacySection() {
  return (
    <section id="privacy" className="scroll-mt-16 py-16 sm:py-24">
      <div className="mx-auto max-w-6xl px-5">
        <h2 className="max-w-2xl font-display text-3xl font-semibold text-stone-900 sm:text-4xl">Built so donors feel safe saying yes</h2>
        <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {PRIVACY.map((p) => (
            <div key={p.title} className="flex gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600"><p.icon className="size-5" aria-hidden /></span>
              <div><h3 className="font-display text-lg font-semibold text-stone-900">{p.title}</h3><p className="mt-1 text-[15px] leading-relaxed text-stone-600">{p.text}</p></div>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-brand-600 p-6 text-white sm:p-8">
          <p className="font-display text-2xl font-semibold">Ready to help, or to ask for help?</p>
          <div className="flex flex-wrap gap-3">
            <Button as={Link} to="/register?role=donor" variant="light" size="lg">Become a donor</Button>
            <Button as={Link} to="/register?role=recipient" variant="outlineLight" size="lg" icon={Search}>Request blood</Button>
          </div>
        </div>
      </div>
    </section>
  );
}

function SiteFooter() {
  const meta = useMeta();
  return (
    <footer className="border-t border-stone-200 bg-stone-50">
      <div className="mx-auto max-w-6xl px-5 py-10">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="max-w-sm"><Logo /><p className="mt-3 text-sm text-stone-500">A college project demonstrating a privacy-first blood donor connection platform.</p></div>
          <nav aria-label="Footer" className={cn('flex gap-8 text-sm')}>
            <div className="flex flex-col gap-2"><Link to="/register?role=donor" className="text-stone-600 hover:text-stone-900">Become a donor</Link><Link to="/register?role=recipient" className="text-stone-600 hover:text-stone-900">Request blood</Link></div>
            <div className="flex flex-col gap-2"><Link to="/login" className="text-stone-600 hover:text-stone-900">Sign in</Link><a href="#privacy" className="text-stone-600 hover:text-stone-900">Privacy</a></div>
          </nav>
        </div>
        <p className="mt-8 border-t border-stone-200 pt-6 text-xs leading-relaxed text-stone-500">{meta.disclaimer}</p>
      </div>
    </footer>
  );
}
