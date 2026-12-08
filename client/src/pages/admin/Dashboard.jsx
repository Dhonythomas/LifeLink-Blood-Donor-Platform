import { Link } from 'react-router-dom';
import { Activity, ArrowDownRight, ArrowUpRight, Droplets, HeartHandshake, MessageSquareWarning, ShieldCheck, Siren, Users } from 'lucide-react';
import { ChartCard, SERIES, TrendChart } from '../../components/charts/Charts.jsx';
import { Badge, Card, CardHeader, PageHeader, StatCard } from '../../components/ui/Data.jsx';
import { ErrorState } from '../../components/ui/Feedback.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { cn, humanize, plural, timeAgo } from '../../lib/format.js';

function Delta({ now, before, label }) {
  if (before == null) return null;
  const diff = now - before;
  const Icon = diff >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1">
      <Icon className={cn('size-3.5', diff >= 0 ? 'text-emerald-600' : 'text-brand-600')} aria-hidden />
      {diff >= 0 ? '+' : ''}{diff} {label}
    </span>
  );
}

export default function AdminDashboard() {
  const stats = useFetch('/admin/stats');
  const trend = useFetch('/admin/analytics', { days: 30 });
  if (stats.error && !stats.data) return <ErrorState error={stats.error} onRetry={stats.refetch} />;
  const s = stats.data;

  const attention = s && [
    { to: '/admin/verification', icon: ShieldCheck, count: s.donors.pending, label: 'donor profiles awaiting verification', show: s.donors.pending > 0 },
    { to: '/admin/requests?urgency=CRITICAL', icon: Siren, count: s.requests.criticalActive, label: 'critical requests still open', show: s.requests.criticalActive > 0 },
    { to: '/admin/complaints', icon: MessageSquareWarning, count: s.complaints.open + s.complaints.inReview, label: 'complaints need a response', show: s.complaints.open + s.complaints.inReview > 0 },
    { to: '/admin/requests?flagged=true', icon: Droplets, count: s.requests.flagged, label: 'flagged requests under review', show: s.requests.flagged > 0 },
  ].filter((a) => a.show);

  return (
    <>
      <PageHeader title="Platform overview" description="Everything that needs an administrator, at a glance." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered users" value={s?.users.total} icon={Users} loading={!s} to="/admin/users" hint={s && <Delta now={s.users.newThisWeek} before={s.users.newLastWeek} label="vs last week" />} />
        <StatCard label="Verified donors" value={s?.donors.verified} icon={ShieldCheck} tone="success" loading={!s} to="/admin/verification" hint={s && `${s.donors.available} available · ${s.donors.pending} pending`} />
        <StatCard label="Active requests" value={s && s.requests.open + s.requests.inProgress} icon={Droplets} loading={!s} to="/admin/requests" hint={s && <Delta now={s.requests.thisWeek} before={s.requests.lastWeek} label="new vs last week" />} />
        <StatCard label="Donations recorded" value={s?.donations.total} icon={HeartHandshake} tone="warning" loading={!s} hint={s && `${s.donations.last30Days} in the last 30 days`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1 lg:self-start">
          <CardHeader title="Needs attention" />
          {!s ? (
            <div className="p-5 text-sm text-stone-500">Loading…</div>
          ) : attention.length === 0 ? (
            <p className="p-5 text-sm text-stone-600">Nothing is waiting for you. New verifications, flags and complaints will show up here.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {attention.map((a) => (
                <li key={a.label}>
                  <Link to={a.to} className="flex items-center gap-3 px-5 py-3.5 transition-colors hover:bg-stone-50">
                    <span className="grid size-9 place-items-center rounded-[10px] bg-brand-50 text-brand-600"><a.icon className="size-[18px]" aria-hidden /></span>
                    <span className="min-w-0 flex-1 text-sm text-stone-700"><strong className="font-display text-base font-semibold text-stone-900">{a.count}</strong> {a.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {s && (
            <dl className="grid grid-cols-2 gap-4 border-t border-stone-100 p-5 text-sm">
              <div><dt className="text-stone-500">Fulfilment rate</dt><dd className="mt-0.5 font-display text-2xl font-semibold text-stone-900">{s.requests.fulfillmentRate}%</dd></div>
              <div><dt className="text-stone-500">Suspended users</dt><dd className="mt-0.5 font-display text-2xl font-semibold text-stone-900">{s.users.suspended}</dd></div>
            </dl>
          )}
        </Card>

        <ChartCard
          className="lg:col-span-2"
          title="Last 30 days"
          description="New requests and recorded donations per day"
          series={[{ key: 'requests', label: 'Requests', color: SERIES[0] }, { key: 'donations', label: 'Donations', color: SERIES[1] }]}
          table={trend.data && {
            headers: ['Day', 'Requests', 'Donations'],
            rows: trend.data.requestTrend.map((r, i) => [r.label, r.requests, trend.data.donationTrend[i]?.donations ?? 0]),
          }}
        >
          {trend.data ? (
            <TrendChart
              type="line"
              data={trend.data.requestTrend.map((r, i) => ({ label: r.label, requests: r.requests, donations: trend.data.donationTrend[i]?.donations ?? 0 }))}
              series={[{ key: 'requests', label: 'Requests', color: SERIES[0] }, { key: 'donations', label: 'Donations', color: SERIES[1] }]}
            />
          ) : (
            <div className="h-[260px] animate-pulse rounded-xl bg-stone-100" />
          )}
        </ChartCard>
      </div>

      <Card className="mt-6">
        <CardHeader title="Recent activity" action={<Link to="/admin/activity" className="text-sm font-semibold text-brand-700 hover:underline">View all</Link>} />
        {!s ? (
          <div className="p-5 text-sm text-stone-500">Loading…</div>
        ) : s.recentActivity.length === 0 ? (
          <p className="p-5 text-sm text-stone-500">No activity yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {s.recentActivity.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
                <Activity className="size-4 shrink-0 text-stone-400" aria-hidden />
                <span className="font-medium text-stone-900">{humanize(a.action)}</span>
                {a.detail && <span className="min-w-0 truncate text-stone-500">{a.detail}</span>}
                <span className="ml-auto flex items-center gap-2 text-[13px] text-stone-500">
                  {a.user && <><span>{a.user.name}</span><Badge>{humanize(a.user.role)}</Badge></>}
                  <span>{timeAgo(a.createdAt)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
