import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Plus, Search } from 'lucide-react';
import { RequestRow } from '../../components/RequestRow.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { PageHeader, Pagination } from '../../components/ui/Data.jsx';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { Input, Select } from '../../components/ui/Form.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useFetch } from '../../hooks/useFetch.js';

const STATUS = [['', 'All statuses'], ['OPEN', 'Open'], ['IN_PROGRESS', 'In progress'], ['FULFILLED', 'Fulfilled'], ['CANCELLED', 'Cancelled'], ['EXPIRED', 'Expired']].map(([value, label]) => ({ value, label }));
const URGENCY = [['', 'Any urgency'], ['CRITICAL', 'Critical'], ['URGENT', 'Urgent'], ['NORMAL', 'Normal']].map(([value, label]) => ({ value, label }));

export default function MyRequests() {
  const [filters, setFilters] = useState({ q: '', status: '', urgency: '' });
  const [page, setPage] = useState(1);
  const q = useDebounce(filters.q);
  const { data, error, loading, refetch } = useFetch('/recipient/requests', { ...filters, q, page, pageSize: 8 });
  const update = (patch) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const filtered = Boolean(filters.q || filters.status || filters.urgency);

  return (
    <>
      <PageHeader title="My requests" description="Follow each request from submission to donation." actions={<Button as={Link} to="/recipient/requests/new" icon={Plus}>New request</Button>} />

      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_200px_200px]">
        <Input icon={Search} aria-label="Search requests" placeholder="Search by patient, hospital or code" value={filters.q} onChange={(e) => update({ q: e.target.value })} />
        <Select aria-label="Status" value={filters.status} onChange={(e) => update({ status: e.target.value })} options={STATUS} />
        <Select aria-label="Urgency" value={filters.urgency} onChange={(e) => update({ urgency: e.target.value })} options={URGENCY} />
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading && !data ? (
        <ListSkeleton rows={4} />
      ) : data.data.length === 0 ? (
        filtered ? (
          <EmptyState icon={Search} title="No requests match these filters" description="Try a different status or clear the search." action={<Button variant="secondary" onClick={() => update({ q: '', status: '', urgency: '' })}>Clear filters</Button>} />
        ) : (
          <EmptyState icon={ClipboardList} title="No requests yet" description="Create a request and compatible donors nearby are alerted immediately." action={<Button as={Link} to="/recipient/requests/new" icon={Plus}>Create a request</Button>} />
        )
      ) : (
        <>
          <div className="space-y-3">{data.data.map((r) => <RequestRow key={r.id} request={r} />)}</div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}
    </>
  );
}
