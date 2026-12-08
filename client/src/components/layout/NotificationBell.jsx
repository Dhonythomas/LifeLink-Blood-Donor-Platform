import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, BellOff, CheckCheck } from 'lucide-react';
import { api } from '../../lib/api.js';
import { cn, timeAgo } from '../../lib/format.js';

/** Bell with an unread count (polled every 30 s) and a quick dropdown of the latest items. */
export default function NotificationBell({ base }) {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const box = useRef(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const loadCount = useCallback(() => api.get('/notifications/unread-count').then((d) => setUnread(d.unread)).catch(() => {}), []);

  useEffect(() => {
    loadCount();
    const t = setInterval(loadCount, 30000);
    return () => clearInterval(t);
  }, [loadCount, pathname]);

  useEffect(() => {
    if (!open) return undefined;
    api.get('/notifications', { pageSize: 6 }).then((d) => setItems(d.data)).catch(() => setItems([]));
    const onDown = (e) => !box.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.read) {
      await api.patch(`/notifications/${n.id}/read`).catch(() => {});
      loadCount();
    }
    if (n.link) navigate(n.link);
  };
  const markAll = async () => {
    await api.post('/notifications/read-all').catch(() => {});
    setItems((list) => list?.map((n) => ({ ...n, read: true })));
    setUnread(0);
  };

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="relative grid size-10 place-items-center rounded-[10px] text-stone-600 transition-colors hover:bg-stone-100"
      >
        <Bell className="size-5" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid min-w-[18px] place-items-center rounded-full bg-brand-600 px-1 text-[11px] font-bold leading-[18px] text-white">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(92vw,380px)] animate-pop-in overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xl shadow-stone-900/10">
          <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
            <p className="font-display font-semibold text-stone-900">Notifications</p>
            <button onClick={markAll} disabled={!unread} className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-700 hover:underline disabled:text-stone-400 disabled:no-underline">
              <CheckCheck className="size-4" /> Mark all read
            </button>
          </div>
          <div className="scroll-thin max-h-[22rem] overflow-y-auto">
            {items === null && <p className="px-4 py-8 text-center text-sm text-stone-500">Loading…</p>}
            {items?.length === 0 && (
              <div className="grid place-items-center gap-2 px-4 py-10 text-center text-sm text-stone-500"><BellOff className="size-6 text-stone-300" />You are all caught up.</div>
            )}
            {items?.map((n) => (
              <button key={n.id} onClick={() => openItem(n)} className={cn('flex w-full gap-3 border-b border-stone-100 px-4 py-3 text-left last:border-0 hover:bg-stone-50', !n.read && 'bg-brand-50/50')}>
                <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-brand-600')} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-stone-900">{n.title}</span>
                  <span className="mt-0.5 line-clamp-2 block text-[13px] text-stone-500">{n.message}</span>
                  <span className="mt-1 block text-xs text-stone-400">{timeAgo(n.createdAt)}</span>
                </span>
              </button>
            ))}
          </div>
          <Link to={`${base}/notifications`} onClick={() => setOpen(false)} className="block border-t border-stone-100 bg-stone-50 px-4 py-2.5 text-center text-sm font-semibold text-stone-700 hover:bg-stone-100">
            View all notifications
          </Link>
        </div>
      )}
    </div>
  );
}
