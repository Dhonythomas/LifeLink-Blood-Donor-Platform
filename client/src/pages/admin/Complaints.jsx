import { useState } from 'react';
import { Ban, MessageSquareWarning, Search, Send } from 'lucide-react';
import { StatusBadge } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge, Card, PageHeader, Pagination, Tabs } from '../../components/ui/Data.jsx';
import { Alert, EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { Input, Select, Textarea } from '../../components/ui/Form.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { humanize, timeAgo } from '../../lib/format.js';

const TABS = [{ key: '', label: 'All' }, { key: 'OPEN', label: 'Open' }, { key: 'IN_REVIEW', label: 'In review' }, { key: 'RESOLVED', label: 'Resolved' }, { key: 'DISMISSED', label: 'Dismissed' }];
const CATEGORIES = [['', 'All categories'], ['MISUSE', 'Misuse'], ['FAKE_REQUEST', 'Fake request'], ['FAKE_PROFILE', 'Fake profile'], ['HARASSMENT', 'Harassment'], ['PRIVACY', 'Privacy'], ['OTHER', 'Other']].map(([value, label]) => ({ value, label }));

export default function AdminComplaints() {
  const toast = useToast();
  const [tab, setTab] = useState('OPEN');
  const [filters, setFilters] = useState({ q: '', category: '' });
  const [page, setPage] = useState(1);
  const [active, setActive] = useState(null);
  const q = useDebounce(filters.q);
  const stats = useFetch('/admin/stats');
  const { data, error, loading, refetch } = useFetch('/admin/complaints', { status: tab, ...filters, q, page, pageSize: 8 });
  const c = stats.data?.complaints;

  const tabs = TABS.map((t) => ({ ...t, count: t.key === 'OPEN' ? c?.open : t.key === 'IN_REVIEW' ? c?.inReview : t.key === '' ? c?.total : undefined }));
  const done = () => { setActive(null); refetch(); stats.refetch(); };

  const suspend = async (user) => {
    try {
      await api.patch(`/admin/users/${user.id}/status`, { status: 'SUSPENDED' });
      toast.success(`${user.name} was suspended.`);
      refetch();
    } catch (e) {
      toast.error(e.message);
    }
  };

  return (
    <>
      <PageHeader title="Complaints" description="Reports from donors and recipients about misuse, fake profiles or privacy concerns." />
      <Tabs tabs={tabs} value={tab} onChange={(t) => { setTab(t); setPage(1); }} />

      <div className="my-5 grid gap-3 sm:grid-cols-[1fr_200px]">
        <Input icon={Search} aria-label="Search complaints" placeholder="Search subject or description" value={filters.q} onChange={(e) => { setFilters((f) => ({ ...f, q: e.target.value })); setPage(1); }} />
        <Select aria-label="Category" value={filters.category} onChange={(e) => { setFilters((f) => ({ ...f, category: e.target.value })); setPage(1); }} options={CATEGORIES} />
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading && !data ? (
        <ListSkeleton rows={3} />
      ) : data.data.length === 0 ? (
        <EmptyState icon={MessageSquareWarning} title={tab === 'OPEN' && !filters.q && !filters.category ? 'No open complaints' : 'No complaints found'} description="Reports from users will appear here." />
      ) : (
        <>
          <div className="space-y-4">
            {data.data.map((x) => (
              <Card as="article" key={x.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-[17px] font-semibold text-stone-900">{x.subject}</h3>
                      <StatusBadge status={x.status} />
                      <Badge>{humanize(x.category)}</Badge>
                    </div>
                    <p className="mt-1 text-[13px] text-stone-500">
                      From {x.reporter.name} ({humanize(x.reporter.role)}) · {timeAgo(x.createdAt)}
                      {x.request && <> · Request {x.request.code}</>}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {x.targetUser && x.targetUser.status === 'ACTIVE' && x.targetUser.role !== 'ADMIN' && (
                      <Button size="sm" variant="danger" icon={Ban} onClick={() => suspend(x.targetUser)}>Suspend {x.targetUser.name.split(' ')[0]}</Button>
                    )}
                    <Button size="sm" variant={['OPEN', 'IN_REVIEW'].includes(x.status) ? 'primary' : 'secondary'} icon={Send} onClick={() => setActive(x)}>{['OPEN', 'IN_REVIEW'].includes(x.status) ? 'Respond' : 'Update'}</Button>
                  </div>
                </div>
                <p className="mt-3 whitespace-pre-line text-[15px] leading-relaxed text-stone-700">{x.description}</p>
                {x.targetUser && (
                  <p className="mt-3 text-[13px] text-stone-500">Reported user: <span className="font-semibold text-stone-800">{x.targetUser.name}</span> ({x.targetUser.email}){x.targetUser.status === 'SUSPENDED' && <Badge tone="brand" className="ml-2">Suspended</Badge>}</p>
                )}
                {x.adminResponse && (
                  <div className="mt-4 rounded-xl bg-stone-50 p-3.5 text-sm"><p className="font-semibold text-stone-900">Your response</p><p className="mt-0.5 text-stone-600">{x.adminResponse}</p></div>
                )}
              </Card>
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}

      <RespondModal complaint={active} onClose={() => setActive(null)} onDone={done} />
    </>
  );
}

function RespondModal({ complaint, onClose, onDone }) {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [response, setResponse] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const statusValue = status || (complaint?.status === 'OPEN' ? 'IN_REVIEW' : complaint?.status) || 'IN_REVIEW';
  const responseValue = response ?? complaint?.adminResponse ?? '';
  const close = () => { setStatus(''); setResponse(null); setErrors({}); onClose(); };

  const submit = async () => {
    setSaving(true);
    setErrors({});
    try {
      await api.patch(`/admin/complaints/${complaint.id}`, { status: statusValue, adminResponse: responseValue || undefined });
      toast.success('Complaint updated. The reporter was notified.');
      setStatus('');
      setResponse(null);
      onDone();
    } catch (e) {
      setErrors(e.fieldErrors || {});
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(complaint)}
      onClose={close}
      title={complaint ? `Respond: ${complaint.subject}` : ''}
      description="The reporter gets a notification with your response."
      footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button onClick={submit} loading={saving}>Save and notify</Button></>}
    >
      <div className="space-y-4">
        <Select label="Status" value={statusValue} onChange={(e) => setStatus(e.target.value)} options={[{ value: 'IN_REVIEW', label: 'In review' }, { value: 'RESOLVED', label: 'Resolved' }, { value: 'DISMISSED', label: 'Dismissed (no action needed)' }]} />
        <Textarea label="Response to the reporter" rows={5} maxLength={1000} value={responseValue} onChange={(e) => setResponse(e.target.value)} error={errors.adminResponse} hint="Required when you resolve or dismiss a complaint." />
        {['RESOLVED', 'DISMISSED'].includes(statusValue) && <Alert tone="info">Closing a complaint records your name and the time in the activity log.</Alert>}
      </div>
    </Modal>
  );
}
