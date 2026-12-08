import { useState } from 'react';
import { Search } from 'lucide-react';
import { Badge, DataTable, PageHeader, Pagination } from '../../components/ui/Data.jsx';
import { EmptyState, ErrorState } from '../../components/ui/Feedback.jsx';
import { Input, Select } from '../../components/ui/Form.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useFetch } from '../../hooks/useFetch.js';
import { formatDateTime, humanize, timeAgo } from '../../lib/format.js';

const GROUPS = [['', 'All activity'], ['LOGIN', 'Sign-ins'], ['REGISTER', 'Registrations'], ['REQUEST', 'Requests'], ['DONOR', 'Donor actions'], ['DONATION', 'Donations'], ['USER', 'User management'], ['COMPLAINT', 'Complaints']].map(([value, label]) => ({ value, label }));
const roleTone = { DONOR: 'brand', RECIPIENT: 'info', ADMIN: 'neutral' };

export default function AdminActivity() {
  const [filters, setFilters] = useState({ q: '', action: '' });
  const [page, setPage] = useState(1);
  const q = useDebounce(filters.q);
  const { data, error, loading, refetch } = useFetch('/admin/activity', { ...filters, q, page, pageSize: 15 });

  const columns = [
    { key: 'createdAt', header: 'When', render: (a) => <div className="whitespace-nowrap"><p className="text-stone-800">{timeAgo(a.createdAt)}</p><p className="text-[13px] text-stone-500">{formatDateTime(a.createdAt)}</p></div> },
    { key: 'user', header: 'User', render: (a) => a.user ? <div className="min-w-0"><p className="truncate font-medium text-stone-900">{a.user.name}</p><Badge tone={roleTone[a.user.role]} className="mt-0.5">{humanize(a.user.role)}</Badge></div> : <span className="text-stone-400">System</span> },
    { key: 'action', header: 'Action', render: (a) => <span className="font-medium text-stone-900">{humanize(a.action)}</span> },
    { key: 'detail', header: 'Details', render: (a) => <span className="text-stone-600">{a.detail || '—'}</span> },
    { key: 'ip', header: 'IP address', render: (a) => <span className="font-mono text-[13px] text-stone-500">{a.ip || '—'}</span> },
  ];

  return (
    <>
      <PageHeader title="Activity log" description="A record of sign-ins, requests and administrator actions for auditing." />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_220px]">
        <Input icon={Search} aria-label="Search activity" placeholder="Search by user or details" value={filters.q} onChange={(e) => { setFilters((f) => ({ ...f, q: e.target.value })); setPage(1); }} />
        <Select aria-label="Activity type" value={filters.action} onChange={(e) => { setFilters((f) => ({ ...f, action: e.target.value })); setPage(1); }} options={GROUPS} />
      </div>
      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <>
          <DataTable columns={columns} rows={data?.data} loading={loading} empty={<EmptyState icon={Search} title="No activity found" description="Nothing matches this search." />} />
          {data && <Pagination meta={data.meta} onPage={setPage} />}
        </>
      )}
    </>
  );
}
