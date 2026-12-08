import { useState } from 'react';
import { CalendarClock, Droplets, HandHeart, History, Plus, Trash2 } from 'lucide-react';
import { Badge, Card, DataTable, PageHeader, Pagination, StatCard } from '../../components/ui/Data.jsx';
import { BloodBadge } from '../../components/blood.jsx';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { EmptyState, ErrorState } from '../../components/ui/Feedback.jsx';
import { Input, Textarea } from '../../components/ui/Form.jsx';
import { ConfirmDialog, Modal } from '../../components/ui/Modal.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { formatDate, toInputDate } from '../../lib/format.js';

export default function Donations() {
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState(null);
  const [form, setForm] = useState({ donatedAt: toInputDate(new Date()), location: '', notes: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const { data, error, loading, refetch } = useFetch('/donor/donations', { page, pageSize: 8 });
  const dash = useFetch('/donor/dashboard');

  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      await api.post('/donor/donations', form);
      toast.success('Donation added to your history.');
      setAdding(false);
      setForm({ donatedAt: toInputDate(new Date()), location: '', notes: '' });
      refetch();
      dash.refetch();
    } catch (e) {
      setErrors(e.fieldErrors || {});
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await api.del(`/donor/donations/${removing.id}`);
      toast.success('Entry removed.');
      setRemoving(null);
      refetch();
      dash.refetch();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const elig = dash.data?.profile.eligibility;
  const columns = [
    { key: 'donatedAt', header: 'Date', render: (d) => <span className="font-medium text-stone-900">{formatDate(d.donatedAt)}</span> },
    { key: 'location', header: 'Where', render: (d) => d.location || '—' },
    { key: 'bloodGroup', header: 'Group', render: (d) => <BloodBadge group={d.bloodGroup} /> },
    { key: 'units', header: 'Units', className: 'tabular-nums' },
    { key: 'source', header: 'Recorded', render: (d) => (d.source === 'REQUEST' ? <span>Via request <span className="text-stone-400">{d.requestCode}</span></span> : 'Added by you') },
    { key: 'confirmed', header: 'Status', render: (d) => (d.confirmed ? <Badge tone="success" dot>Confirmed by recipient</Badge> : <Badge>Self-reported</Badge>) },
    { key: 'actions', header: <span className="sr-only">Actions</span>, className: 'text-right', render: (d) => d.source === 'MANUAL' && <IconButton label="Remove entry" icon={Trash2} onClick={() => setRemoving(d)} /> },
  ];

  return (
    <>
      <PageHeader title="Donation history" description="Every donation you have made through LifeLink or added yourself." actions={<Button icon={Plus} onClick={() => setAdding(true)}>Add a past donation</Button>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Units donated" value={data?.meta.totalUnits ?? 0} icon={Droplets} loading={!data} />
        <StatCard label="People helped (estimate)" value={`Up to ${data?.meta.livesImpacted ?? 0}`} icon={HandHeart} tone="success" loading={!data} hint="Up to 3 patients per donation" />
        <StatCard label="Next eligible date" value={elig ? (elig.eligible ? 'Now' : formatDate(elig.nextEligibleDate)) : '—'} icon={CalendarClock} tone="neutral" loading={!dash.data} hint="After a donation, a rest period is recommended" />
      </div>

      <div className="mt-6">
        {error && !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data?.data}
              loading={loading}
              empty={<EmptyState icon={History} title="No donations recorded yet" description="Donations confirmed by recipients appear automatically. You can also add past donations yourself." action={<Button icon={Plus} onClick={() => setAdding(true)}>Add a past donation</Button>} />}
            />
            <Pagination meta={data?.meta} onPage={setPage} />
          </>
        )}
      </div>

      <Modal
        open={adding}
        onClose={() => !busy && setAdding(false)}
        title="Add a past donation"
        description="This updates your eligibility date. It is marked as self-reported."
        footer={<><Button variant="secondary" onClick={() => setAdding(false)} disabled={busy}>Cancel</Button><Button onClick={save} loading={busy}>Save donation</Button></>}
      >
        <div className="space-y-4">
          <Input label="Date of donation" type="date" max={toInputDate(new Date())} value={form.donatedAt} onChange={(e) => setForm({ ...form, donatedAt: e.target.value })} error={errors.donatedAt} required />
          <Input label="Where" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} error={errors.location} placeholder="Hospital, blood bank or camp" />
          <Textarea label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} error={errors.notes} rows={2} />
        </div>
      </Modal>

      <ConfirmDialog open={Boolean(removing)} onClose={() => setRemoving(null)} onConfirm={remove} loading={busy} tone="danger" title="Remove this entry?" message="Your last donation date will be recalculated from the remaining entries." confirmLabel="Remove" />
    </>
  );
}
