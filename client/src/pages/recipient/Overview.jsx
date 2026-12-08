import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ClipboardList, HeartHandshake, Plus, Search, Siren, Users } from 'lucide-react';
import { RequestRow } from '../../components/RequestRow.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardHeader, PageHeader, StatCard } from '../../components/ui/Data.jsx';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { BloodGroupPicker, CityInput } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';

export default function RecipientOverview() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { data, error, refetch } = useFetch('/recipient/dashboard');
  const [search, setSearch] = useState({ bloodGroup: '', city: '' });

  if (error && !data) return <ErrorState error={error} onRetry={refetch} />;
  const s = data?.stats;

  return (
    <>
      <PageHeader
        title={`Hello, ${user.name.split(' ')[0]}`}
        description="Track your requests and find donors near the hospital."
        actions={<Button as={Link} to="/recipient/requests/new" icon={Plus}>New blood request</Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active requests" value={s ? s.open + s.inProgress : 0} icon={Siren} loading={!data} to="/recipient/requests" hint={s ? `${s.open} open · ${s.inProgress} in progress` : ''} />
        <StatCard label="Fulfilled" value={s?.fulfilled ?? 0} icon={HeartHandshake} tone="success" loading={!data} hint="Requests that received blood" />
        <StatCard label="Donors notified" value={s?.donorsNotified ?? 0} icon={Users} tone="neutral" loading={!data} hint="Compatible donors who were alerted" />
        <StatCard label="Donors who accepted" value={s?.donorsResponded ?? 0} icon={ClipboardList} tone="warning" loading={!data} hint={s ? `Across ${s.total} request${s.total === 1 ? '' : 's'}` : ''} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-stone-900">Your latest requests</h2>
            <Link to="/recipient/requests" className="text-sm font-semibold text-brand-700 hover:underline">See all</Link>
          </div>
          {!data ? (
            <ListSkeleton rows={3} />
          ) : data.recent.length === 0 ? (
            <EmptyState icon={ClipboardList} title="You have not made a request yet" description="Describe the patient and hospital. Compatible, verified donors nearby are alerted straight away." action={<Button as={Link} to="/recipient/requests/new" icon={Plus}>Create a request</Button>} />
          ) : (
            data.recent.map((r) => <RequestRow key={r.id} request={r} />)
          )}
        </div>

        <Card className="lg:self-start">
          <CardHeader title="Find a donor" description="Search verified donors by blood group and city." />
          <form
            className="space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              const p = new URLSearchParams();
              if (search.bloodGroup) p.set('bloodGroup', search.bloodGroup);
              if (search.city) p.set('city', search.city);
              navigate(`/recipient/donors?${p}`);
            }}
          >
            <BloodGroupPicker label="Patient’s blood group" value={search.bloodGroup} onChange={(bloodGroup) => setSearch({ ...search, bloodGroup })} />
            <CityInput value={search.city} onChange={(city) => setSearch({ ...search, city })} placeholder="e.g. Mumbai" />
            <Button type="submit" icon={Search} className="w-full">Search donors</Button>
          </form>
        </Card>
      </div>
    </>
  );
}
