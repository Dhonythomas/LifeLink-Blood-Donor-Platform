import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Flag, FlagOff, Phone, Search } from 'lucide-react';
import { BloodBadge, StatusBadge, UrgencyBadge } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge, DataTable, DetailList, PageHeader, Pagination } from '../../components/ui/Data.jsx';
import { Alert, EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import { Checkbox, Input, Select, Textarea } from '../../components/ui/Form.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { formatDate, formatDateTime, humanize, plural, timeAgo } from '../../lib/format.js';

const STATUS = [['', 'Any status'], ['OPEN', 'Open'], ['IN_PROGRESS', 'In progress'], ['FULFILLED', 'Fulfilled'], ['CANCELLED', 'Cancelled'], ['EXPIRED', 'Expired']].map(([value, label]) => ({ value, label }));
const URGENCY = [['', 'Any urgency'], ['CRITICAL', 'Critical'], ['URGENT', 'Urgent'], ['NORMAL', 'Normal']].map(([value, label]) => ({ value, label }));

export default function AdminRequests() {
  const meta = useMeta();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ q: '', status: params.get('status') || '', urgency: params.get('urgency') || '', bloodGroup: '', flagged: params.get('flagged') === 'true' });
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const q = useDebounce(filters.q);
  const { data, error, loading, refetch } = useFetch('/admin/requests', { ...filters, flagged: filters.flagged || undefined, q, page, pageSize: 10 });
  const update = (patch) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const clear = () => update({ q: '', status: '', urgency: '', bloodGroup: '', flagged: false });

  const columns = [
    { key: 'bloodGroup', header: 'Group', render: (r) => <BloodBadge group={r.bloodGroup} /> },
    {
      key: 'patient', header: 'Request',
      render: (r) => (
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 font-semibold text-stone-900">{r.patientName}{r.flagged && <Flag className="size-3.5 text-brand-600" aria-label="Flagged" />}</p>
          <p className="truncate text-[13px] text-stone-500">{r.code} · {plural(r.units, 'unit')}</p>
        </div>
      ),
    },
    { key: 'hospital', header: 'Hospital', render: (r) => <div className="min-w-0"><p className="truncate text-stone-800">{r.hospitalName}</p><p className="text-[13px] text-stone-500">{r.city}</p></div> },
    { key: 'urgency', header: 'Urgency', render: (r) => <UrgencyBadge urgency={r.urgency} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
    { key: 'donors', header: 'Donors', render: (r) => <span className="text-[13px] tabular-nums text-stone-600">{r.matchCounts.accepted + r.matchCounts.completed} / {r.matchCounts.total}</span>, headerClassName: 'whitespace-nowrap' },
    { key: 'createdAt', header: 'Created', render: (r) => <span className="whitespace-nowrap text-[13px] text-stone-500">{timeAgo(r.createdAt)}</span> },
  ];

  const filtered = filters.q || filters.status || filters.urgency || filters.bloodGroup || filters.flagged;

  return (
    <>
      <PageHeader title="Blood requests" description="Monitor every request, flag suspicious ones and close those that should not stay open." />
      <div className="mb-5 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_170px_170px_170px]">
          <Input icon={Search} aria-label="Search requests" placeholder="Search patient, hospital, city or code" value={filters.q} onChange={(e) => update({ q: e.target.value })} className="sm:col-span-2 lg:col-span-1" />
          <Select aria-label="Status" value={filters.status} onChange={(e) => update({ status: e.target.value })} options={STATUS} />
          <Select aria-label="Urgency" value={filters.urgency} onChange={(e) => update({ urgency: e.target.value })} options={URGENCY} />
          <Select aria-label="Blood group" value={filters.bloodGroup} onChange={(e) => update({ bloodGroup: e.target.value })} options={[{ value: '', label: 'Any blood group' }, ...meta.bloodGroups.map((g) => ({ value: g, label: g }))]} />
        </div>
        <Checkbox label="Flagged requests only" checked={filters.flagged} onChange={(e) => update({ flagged: e.target.checked })} />
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data?.data}
            loading={loading}
            onRowClick={(r) => setOpenId(r.id)}
            empty={<EmptyState icon={Search} title="No requests found" description={filtered ? 'No request matches these filters.' : 'Requests will appear here as soon as recipients submit them.'} action={filtered && <Button variant="secondary" onClick={clear}>Clear filters</Button>} />}
          />
          {data && <Pagination meta={data.meta} onPage={setPage} />}
        </>
      )}

      <RequestModal id={openId} onClose={() => setOpenId(null)} onChanged={refetch} />
    </>
  );
}

function RequestModal({ id, onClose, onChanged }) {
  const toast = useToast();
  const { data, error, refetch } = useFetch(`/admin/requests/${id}`, undefined, { enabled: Boolean(id) });
  const r = data?.request?.id === id ? data.request : null;
  const [status, setStatus] = useState('');
  const [note, setNote] = useState(null);
  const [saving, setSaving] = useState(false);
  const noteValue = note ?? r?.adminNote ?? '';
  const statusValue = status || r?.status || '';
  const close = () => { setStatus(''); setNote(null); onClose(); };

  const save = async (patch, message) => {
    setSaving(true);
    try {
      await api.patch(`/admin/requests/${r.id}`, patch);
      toast.success(message);
      setStatus('');
      setNote(null);
      onChanged();
      refetch();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const dirty = r && (statusValue !== r.status || noteValue !== (r.adminNote ?? ''));

  return (
    <Modal
      open={Boolean(id)}
      onClose={close}
      size="lg"
      title={r ? `${r.code} · ${plural(r.units, 'unit')} for ${r.patientName}` : 'Request'}
      description={r ? `Submitted ${formatDateTime(r.createdAt)}` : undefined}
      footer={r && (
        <>
          <Button variant="secondary" onClick={close}>Close</Button>
          <Button variant={r.flagged ? 'secondary' : 'danger'} icon={r.flagged ? FlagOff : Flag} loading={saving} onClick={() => save({ flagged: !r.flagged, adminNote: noteValue || undefined }, r.flagged ? 'Flag removed.' : 'Request flagged for review.')}>{r.flagged ? 'Remove flag' : 'Flag request'}</Button>
          <Button disabled={!dirty} loading={saving} onClick={() => save({ ...(statusValue !== r.status ? { status: statusValue } : {}), adminNote: noteValue }, 'Request updated.')}>Save changes</Button>
        </>
      )}
    >
      {error && !r ? <ErrorState error={error} /> : !r ? <PageLoader /> : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2"><BloodBadge group={r.bloodGroup} /><StatusBadge status={r.status} /><UrgencyBadge urgency={r.urgency} />{r.flagged && <Badge tone="brand"><Flag className="size-3" aria-hidden />Flagged</Badge>}</div>

          <DetailList items={[
            ['Hospital', r.hospitalName],
            ['City', r.city],
            ['Address or ward', r.hospitalAddress],
            ['Needed by', r.neededBy ? formatDateTime(r.neededBy) : 'Not specified'],
            ['Requester', r.requester ? `${r.requester.name} (${r.requester.email})` : null],
            ['Contact on request', <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5 text-stone-400" aria-hidden />{r.contactName}, {r.contactPhone}</span>],
            r.fulfilledAt ? ['Fulfilled', formatDateTime(r.fulfilledAt)] : null,
            ['Notes', r.notes],
          ]} />

          <section>
            <h3 className="mb-2 font-display text-base font-semibold text-stone-900">Donors ({r.matchCounts.total})</h3>
            {r.matches.length === 0 ? <p className="text-sm text-stone-500">No donors were matched to this request.</p> : (
              <ul className="max-h-56 divide-y divide-stone-100 overflow-y-auto rounded-xl border border-stone-200">
                {r.matches.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 text-sm">
                    <BloodBadge group={m.donor.bloodGroup} />
                    <span className="font-medium text-stone-900">{m.donor.displayName}</span>
                    <span className="text-[13px] text-stone-500">{m.donor.city} · {humanize(m.source)}</span>
                    <span className="ml-auto"><StatusBadge status={m.status} /></span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {r.complaints.length > 0 && (
            <Alert tone="warning" title={`${plural(r.complaints.length, 'complaint')} linked to this request`}>
              {r.complaints.map((c) => <span key={c.id} className="block">{c.subject} ({humanize(c.status)})</span>)}
            </Alert>
          )}

          <section className="grid gap-4 sm:grid-cols-2">
            <Select label="Status" value={statusValue} onChange={(e) => setStatus(e.target.value)} options={STATUS.slice(1)} hint="Closing a request notifies the donors involved." />
            <Textarea label="Internal note" rows={3} maxLength={300} value={noteValue} onChange={(e) => setNote(e.target.value)} hint="Visible to the requester when the request is flagged." />
          </section>
          <p className="text-[13px] text-stone-500">Created {formatDate(r.createdAt)} · last updated {timeAgo(r.updatedAt)}</p>
        </div>
      )}
    </Modal>
  );
}
