import { useState } from 'react';
import { CalendarDays, Check, Mail, MapPin, Phone, RotateCcw, Scale, Search, ShieldCheck, X } from 'lucide-react';
import { BloodDrop, StatusBadge } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge, Card, PageHeader, Pagination, Tabs } from '../../components/ui/Data.jsx';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { Input, Select, Textarea } from '../../components/ui/Form.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { formatDate, timeAgo } from '../../lib/format.js';

const ageOf = (dob) => (dob ? Math.floor((Date.now() - new Date(dob).getTime()) / 31_557_600_000) : null);

export default function AdminVerification() {
  const meta = useMeta();
  const toast = useToast();
  const [tab, setTab] = useState('PENDING');
  const [filters, setFilters] = useState({ q: '', bloodGroup: '' });
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const q = useDebounce(filters.q);
  const counts = useFetch('/admin/stats');
  const { data, error, loading, refetch } = useFetch('/admin/donors', { verification: tab, ...filters, q, page, pageSize: 8 });

  const d = counts.data?.donors;
  const tabs = [
    { key: 'PENDING', label: 'Pending', count: d?.pending },
    { key: 'VERIFIED', label: 'Verified', count: d?.verified },
    { key: 'REJECTED', label: 'Rejected', count: d?.rejected },
    { key: 'ALL', label: 'All donors', count: d?.total },
  ];

  const decide = async (profile, decision, note) => {
    setBusyId(profile.id);
    try {
      await api.post(`/admin/donors/${profile.id}/verify`, { decision, note: note || undefined });
      toast.success(decision === 'VERIFIED' ? `${profile.user.name} is now verified.` : decision === 'REJECTED' ? 'Profile rejected. The donor was notified.' : 'Profile moved back to pending.');
      setRejecting(null);
      refetch();
      counts.refetch();
    } catch (e) {
      toast.error(e.message);
      throw e;
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <PageHeader title="Donor verification" description="Only verified donors are matched to requests and shown in search. Review each profile before approving." />

      <Tabs tabs={tabs} value={tab} onChange={(t) => { setTab(t); setPage(1); }} />

      <div className="my-5 grid gap-3 sm:grid-cols-[1fr_200px]">
        <Input icon={Search} aria-label="Search donors" placeholder="Search by name or email" value={filters.q} onChange={(e) => { setFilters((f) => ({ ...f, q: e.target.value })); setPage(1); }} />
        <Select aria-label="Blood group" value={filters.bloodGroup} onChange={(e) => { setFilters((f) => ({ ...f, bloodGroup: e.target.value })); setPage(1); }} options={[{ value: '', label: 'All blood groups' }, ...meta.bloodGroups.map((g) => ({ value: g, label: g }))]} />
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading && !data ? (
        <ListSkeleton rows={3} />
      ) : data.data.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={tab === 'PENDING' && !filters.q && !filters.bloodGroup ? 'All caught up' : 'No donors found'}
          description={tab === 'PENDING' && !filters.q && !filters.bloodGroup ? 'There are no donor profiles waiting for review.' : 'Try another tab or clear the search.'}
        />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {data.data.map((p) => (
              <Card as="article" key={p.id} className="p-5">
                <div className="flex items-start gap-4">
                  <BloodDrop group={p.bloodGroup} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display text-[17px] font-semibold text-stone-900">{p.user.name}</h3>
                      <StatusBadge status={p.verificationStatus} />
                      {p.user.status === 'SUSPENDED' && <Badge tone="brand">Suspended</Badge>}
                    </div>
                    <p className="mt-0.5 text-[13px] text-stone-500">Registered {timeAgo(p.createdAt)}{p.totalDonations ? ` · ${p.totalDonations} donations` : ''}</p>
                  </div>
                </div>

                <dl className="mt-4 grid gap-x-4 gap-y-2.5 text-sm sm:grid-cols-2">
                  <div className="flex items-center gap-2 text-stone-700"><Mail className="size-4 shrink-0 text-stone-400" aria-hidden /><span className="truncate">{p.user.email}</span></div>
                  <div className="flex items-center gap-2 text-stone-700"><Phone className="size-4 shrink-0 text-stone-400" aria-hidden />{p.user.phone || '—'}</div>
                  <div className="flex items-center gap-2 text-stone-700"><MapPin className="size-4 shrink-0 text-stone-400" aria-hidden />{p.area ? `${p.area}, ` : ''}{p.city}</div>
                  <div className="flex items-center gap-2 text-stone-700"><CalendarDays className="size-4 shrink-0 text-stone-400" aria-hidden />{p.dateOfBirth ? `${ageOf(p.dateOfBirth)} years old` : 'Date of birth missing'}</div>
                  <div className="flex items-center gap-2 text-stone-700"><Scale className="size-4 shrink-0 text-stone-400" aria-hidden />{p.weightKg ? `${p.weightKg} kg` : 'Weight missing'}</div>
                  <div className="text-stone-700">Last donation: {p.lastDonationDate ? formatDate(p.lastDonationDate) : 'none'}</div>
                </dl>

                {!p.eligibility.eligible && p.eligibility.reasons?.length > 0 && (
                  <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{p.eligibility.reasons[0]}</p>
                )}
                {p.bio && <p className="mt-3 line-clamp-2 text-[13px] italic text-stone-500">“{p.bio}”</p>}
                {p.verificationNote && <p className="mt-3 text-[13px] text-stone-600"><span className="font-semibold">Admin note:</span> {p.verificationNote}</p>}

                <div className="mt-4 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
                  {p.verificationStatus !== 'VERIFIED' && <Button size="sm" icon={Check} loading={busyId === p.id} onClick={() => decide(p, 'VERIFIED')}>Approve</Button>}
                  {p.verificationStatus !== 'REJECTED' && <Button size="sm" variant="danger" icon={X} onClick={() => setRejecting(p)} disabled={busyId === p.id}>Reject</Button>}
                  {p.verificationStatus !== 'PENDING' && <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => decide(p, 'PENDING')} disabled={busyId === p.id}>Move to pending</Button>}
                </div>
              </Card>
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}

      <RejectModal profile={rejecting} onClose={() => setRejecting(null)} onSubmit={(note) => decide(rejecting, 'REJECTED', note)} />
    </>
  );
}

function RejectModal({ profile, onClose, onSubmit }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const close = () => { setNote(''); setError(''); onClose(); };
  const submit = async () => {
    if (note.trim().length < 5) { setError('Explain briefly what the donor needs to fix.'); return; }
    setSaving(true);
    try { await onSubmit(note.trim()); setNote(''); setError(''); } catch { /* toast shown by caller */ } finally { setSaving(false); }
  };
  return (
    <Modal
      open={Boolean(profile)}
      onClose={close}
      size="sm"
      title={profile ? `Reject ${profile.user.name}’s profile?` : ''}
      description="The donor sees your note and can update their profile for another review."
      footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button variant="dangerSolid" onClick={submit} loading={saving}>Reject profile</Button></>}
    >
      <Textarea label="Reason" rows={4} maxLength={300} value={note} onChange={(e) => { setNote(e.target.value); setError(''); }} error={error} placeholder="e.g. Weight is below the minimum for donation." />
    </Modal>
  );
}
