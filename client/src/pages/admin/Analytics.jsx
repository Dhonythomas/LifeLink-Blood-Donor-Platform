import { useState } from 'react';
import { Droplets, HeartHandshake, UserPlus, Users } from 'lucide-react';
import { ChartCard, ColumnChart, RankedBars, SERIES, TrendChart } from '../../components/charts/Charts.jsx';
import { groupLabel } from '../../components/blood.jsx';
import { PageHeader, StatCard } from '../../components/ui/Data.jsx';
import { ErrorState } from '../../components/ui/Feedback.jsx';
import { Select } from '../../components/ui/Form.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { humanize } from '../../lib/format.js';

const RANGES = [{ value: '30', label: 'Last 30 days' }, { value: '90', label: 'Last 90 days' }, { value: '180', label: 'Last 6 months' }, { value: '365', label: 'Last 12 months' }];
const STATUS_COLOR = { FULFILLED: '#0f8a6f', IN_PROGRESS: '#d99a00', OPEN: '#2a6fb0', CANCELLED: '#a8a29e', EXPIRED: '#78716c' };
const URGENCY_COLOR = { CRITICAL: '#c8102e', URGENT: '#d99a00', NORMAL: '#a8a29e' };
const FUNNEL_LABEL = { 'Requests submitted': 'Submitted', 'Donor accepted': 'Accepted', Fulfilled: 'Fulfilled' };
const loading = <div className="h-[260px] animate-pulse rounded-xl bg-stone-100" />;

export default function AdminAnalytics() {
  const [days, setDays] = useState('90');
  const { data, error, refetch } = useFetch('/admin/analytics', { days });
  if (error && !data) return <ErrorState error={error} onRetry={refetch} />;
  const t = data?.totals;
  const unit = data?.range.unit ?? 'day';

  return (
    <>
      <PageHeader
        title="Analytics"
        description="How people use the platform and where blood is needed most."
        actions={<Select aria-label="Time range" value={days} onChange={(e) => setDays(e.target.value)} options={RANGES} className="w-44" />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="New users" value={t?.newUsers} icon={UserPlus} loading={!data} />
        <StatCard label="Blood requests" value={t?.requests} icon={Droplets} loading={!data} />
        <StatCard label="Fulfilled" value={t?.fulfilled} icon={HeartHandshake} tone="success" loading={!data} hint={t && t.requests ? `${Math.round((t.fulfilled / t.requests) * 100)}% of requests in this period` : undefined} />
        <StatCard label="Donations" value={t?.donations} icon={Users} tone="warning" loading={!data} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="New registrations"
          description={`Donors and recipients joining, per ${unit}`}
          series={[{ key: 'donors', label: 'Donors', color: SERIES[0] }, { key: 'recipients', label: 'Recipients', color: SERIES[1] }]}
          table={data && { headers: ['Period', 'Donors', 'Recipients'], rows: data.registrations.map((r) => [r.label, r.donors, r.recipients]) }}
        >
          {data ? <TrendChart type="area" stacked data={data.registrations} series={[{ key: 'donors', label: 'Donors', color: SERIES[0] }, { key: 'recipients', label: 'Recipients', color: SERIES[1] }]} /> : loading}
        </ChartCard>

        <ChartCard
          title="Blood requests"
          description={`Requests created per ${unit}, and how many of them were fulfilled`}
          series={[{ key: 'requests', label: 'Requests', color: SERIES[0] }, { key: 'fulfilled', label: 'Fulfilled', color: SERIES[2] }]}
          table={data && { headers: ['Period', 'Requests', 'Fulfilled'], rows: data.requestTrend.map((r) => [r.label, r.requests, r.fulfilled]) }}
        >
          {data ? <TrendChart type="line" data={data.requestTrend} series={[{ key: 'requests', label: 'Requests', color: SERIES[0] }, { key: 'fulfilled', label: 'Fulfilled', color: SERIES[2] }]} /> : loading}
        </ChartCard>

        <ChartCard
          title="Demand and supply by blood group"
          description="Requests in this period against verified, available donors today"
          series={[{ key: 'requests', label: 'Requests', color: SERIES[0] }, { key: 'donors', label: 'Available donors', color: SERIES[1] }]}
          table={data && { headers: ['Blood group', 'Requests', 'Available donors'], rows: data.demandSupply.map((r) => [groupLabel(r.group), r.requests, r.donors]) }}
        >
          {data ? <ColumnChart xKey="group" data={data.demandSupply.map((r) => ({ ...r, group: groupLabel(r.group) }))} series={[{ key: 'requests', label: 'Requests', color: SERIES[0] }, { key: 'donors', label: 'Available donors', color: SERIES[1] }]} /> : loading}
        </ChartCard>

        <ChartCard
          title="Donations recorded"
          description={`Confirmed donations per ${unit}`}
          table={data && { headers: ['Period', 'Donations'], rows: data.donationTrend.map((r) => [r.label, r.donations]) }}
        >
          {data ? <TrendChart type="area" data={data.donationTrend} series={[{ key: 'donations', label: 'Donations', color: SERIES[2] }]} /> : loading}
        </ChartCard>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <ChartCard title="Request outcomes" description="Where requests ended up" height={180} table={data && { headers: ['Status', 'Requests'], rows: data.byStatus.map((s) => [humanize(s.name), s.value]) }}>
          {data ? (data.byStatus.length ? <RankedBars rows={data.byStatus.map((s) => ({ label: humanize(s.name), value: s.value, color: STATUS_COLOR[s.name] }))} /> : <p className="text-sm text-stone-500">No requests in this period.</p>) : loading}
        </ChartCard>
        <ChartCard title="Urgency" description="How urgent requests were" height={180} table={data && { headers: ['Urgency', 'Requests'], rows: data.byUrgency.map((s) => [humanize(s.name), s.value]) }}>
          {data ? <RankedBars rows={data.byUrgency.map((s) => ({ label: humanize(s.name), value: s.value, color: URGENCY_COLOR[s.name] }))} /> : loading}
        </ChartCard>
        <ChartCard title="Request funnel" description="From submission to fulfilment" height={180} table={data && { headers: ['Stage', 'Requests'], rows: data.funnel.map((s) => [s.stage, s.value]) }}>
          {data ? <RankedBars rows={data.funnel.map((s, i) => ({ label: FUNNEL_LABEL[s.stage] ?? s.stage, value: s.value, color: SERIES[[0, 1, 2][i]] }))} /> : loading}
        </ChartCard>
      </div>

      <div className="mt-6">
        <ChartCard title="Busiest cities" description="Requests in this period, with verified donors registered in each city" height={200} table={data && { headers: ['City', 'Requests', 'Verified donors'], rows: data.topCities.map((c) => [c.city, c.requests, c.donors]) }}>
          {data ? (
            data.topCities.length ? (
              <RankedBars rows={data.topCities.map((c) => ({ label: `${c.city} · ${c.donors} donors`, value: c.requests }))} />
            ) : (
              <p className="text-sm text-stone-500">No requests in this period.</p>
            )
          ) : loading}
        </ChartCard>
      </div>
    </>
  );
}
