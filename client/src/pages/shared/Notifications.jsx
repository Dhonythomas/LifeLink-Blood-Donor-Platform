import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, ClipboardCheck, Droplets, HeartHandshake, Info, MessageSquareWarning, ShieldCheck, Trash2 } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { Card, PageHeader, Pagination, Tabs } from '../../components/ui/Data.jsx';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { cn, timeAgo } from '../../lib/format.js';

const ICONS = {
  REQUEST_MATCH: Droplets,
  REQUEST_UPDATE: ClipboardCheck,
  DONOR_RESPONSE: HeartHandshake,
  VERIFICATION: ShieldCheck,
  COMPLAINT: MessageSquareWarning,
  SYSTEM: Info,
};

export default function Notifications() {
  const [tab, setTab] = useState('all');
  const [page, setPage] = useState(1);
  const navigate = useNavigate();
  const toast = useToast();
  const { data, error, loading, refetch } = useFetch('/notifications', { page, pageSize: 10, unreadOnly: tab === 'unread' });

  const open = async (n) => {
    if (!n.read) await api.patch(`/notifications/${n.id}/read`).catch(() => {});
    if (n.link) navigate(n.link);
    else refetch();
  };
  const markAll = async () => {
    await api.post('/notifications/read-all');
    toast.success('All notifications marked as read.');
    refetch();
  };
  const remove = async (id) => {
    await api.del(`/notifications/${id}`).catch((e) => toast.error(e.message));
    refetch();
  };

  const unread = data?.meta.unread ?? 0;
  return (
    <>
      <PageHeader
        title="Notifications"
        description="Updates about requests, donor responses, verification and support."
        actions={<Button variant="secondary" icon={CheckCheck} onClick={markAll} disabled={!unread}>Mark all as read</Button>}
      />
      <Tabs
        tabs={[{ key: 'all', label: 'All' }, { key: 'unread', label: 'Unread', count: unread }]}
        value={tab}
        onChange={(t) => { setTab(t); setPage(1); }}
        className="mb-5"
      />
      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading && !data ? (
        <ListSkeleton rows={4} />
      ) : data.data.length === 0 ? (
        <EmptyState icon={Bell} title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'} description="When something happens on your requests or profile, you will see it here." />
      ) : (
        <>
          <ul className="space-y-2.5">
            {data.data.map((n) => {
              const Icon = ICONS[n.type] ?? Info;
              return (
                <li key={n.id}>
                  <Card className={cn('flex items-start gap-3 p-4', !n.read && 'border-brand-200 bg-brand-50/40')}>
                    <span className={cn('mt-0.5 grid size-9 shrink-0 place-items-center rounded-[10px]', n.read ? 'bg-stone-100 text-stone-500' : 'bg-brand-100 text-brand-700')}>
                      <Icon className="size-[18px]" aria-hidden />
                    </span>
                    <button onClick={() => open(n)} className="min-w-0 flex-1 text-left">
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900">{n.title}</span>
                        {!n.read && <span className="size-2 rounded-full bg-brand-600" aria-label="Unread" />}
                      </span>
                      <span className="mt-0.5 block text-sm leading-relaxed text-stone-600">{n.message}</span>
                      <span className="mt-1.5 block text-xs text-stone-400">{timeAgo(n.createdAt)}</span>
                    </button>
                    <IconButton label="Delete notification" icon={Trash2} onClick={() => remove(n.id)} />
                  </Card>
                </li>
              );
            })}
          </ul>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
