import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { api } from '../../lib/api.js';
import { cn, homeFor } from '../../lib/format.js';
import { Logo } from '../Logo.jsx';
import { Avatar } from '../ui/Data.jsx';
import NotificationBell from './NotificationBell.jsx';
import { NAV } from './nav.js';

/** Small counters shown next to some menu items (pending requests, verifications, complaints). */
function useNavCounts(role, pathname) {
  const [counts, setCounts] = useState({});
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        if (role === 'DONOR') {
          const d = await api.get('/donor/requests', { scope: 'pending', pageSize: 1 });
          if (!cancelled) setCounts({ pendingRequests: d.meta.total });
        } else if (role === 'ADMIN') {
          const s = await api.get('/admin/stats');
          if (!cancelled) setCounts({ pendingVerification: s.donors.pending, openComplaints: s.complaints.open });
        }
      } catch { /* counters are optional */ }
    };
    load();
    const t = setInterval(load, 60000);
    return () => { cancelled = true; clearInterval(t); };
  }, [role, pathname]);
  return counts;
}

function SideLink({ item, count }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn('group flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-medium transition-colors', isActive ? 'bg-brand-600 text-white' : 'text-stone-300 hover:bg-white/8 hover:text-white')
      }
    >
      <item.icon className="size-[18px] shrink-0" aria-hidden />
      <span className="flex-1 truncate">{item.label}</span>
      {count > 0 && <span className="rounded-full bg-white px-1.5 py-px text-xs font-bold text-brand-700 tabular-nums">{count}</span>}
    </NavLink>
  );
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const nav = NAV[user.role];
  const counts = useNavCounts(user.role, pathname);
  const home = homeFor(user.role);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  const current = [...nav.items, ...nav.footer].filter((i) => pathname === i.to || (!i.end && pathname.startsWith(`${i.to}/`))).sort((a, b) => b.to.length - a.to.length)[0];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between px-5 pb-2 pt-5">
        <Logo to={home} light />
        <button className="grid size-9 place-items-center rounded-lg text-stone-300 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X className="size-5" /></button>
      </div>
      <p className="px-6 pb-4 text-[13px] text-stone-400">{nav.title}</p>
      <nav className="scroll-thin flex-1 space-y-1 overflow-y-auto px-3" aria-label="Main">
        {nav.items.map((i) => <SideLink key={i.to} item={i} count={counts[i.badge]} />)}
        <div className="my-3 border-t border-white/10" />
        {nav.footer.map((i) => <SideLink key={i.to} item={i} />)}
      </nav>
      <div className="m-3 flex items-center gap-3 rounded-xl bg-white/6 p-3">
        <Avatar name={user.name} size="sm" className="bg-white/15 text-white" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{user.name}</p>
          <p className="truncate text-xs text-stone-400">{user.email}</p>
        </div>
        <button
          onClick={async () => { await logout(); navigate('/login'); }}
          aria-label="Sign out"
          title="Sign out"
          className="grid size-9 place-items-center rounded-lg text-stone-300 hover:bg-white/10 hover:text-white"
        >
          <LogOut className="size-[18px]" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-stone-50 lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-wine-900 lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-stone-950/60" onClick={() => setOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-wine-900 shadow-2xl">{sidebar}</aside>
        </div>
      )}

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-stone-200 bg-white/90 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button className="grid size-10 place-items-center rounded-[10px] text-stone-700 hover:bg-stone-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="size-5" /></button>
          <p className="min-w-0 flex-1 truncate font-display text-[17px] font-semibold text-stone-900">{current?.label ?? nav.title}</p>
          <NotificationBell base={home} />
          <Link to={`${home}/settings`} aria-label="Account settings" className="rounded-full"><Avatar name={user.name} size="sm" /></Link>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
