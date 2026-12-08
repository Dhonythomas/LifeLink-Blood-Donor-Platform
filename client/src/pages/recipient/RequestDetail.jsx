import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Ban, CircleCheck, Flag, HandHeart, Pencil, Phone, Search, ShieldCheck, UserRoundCheck } from 'lucide-react';
import { BloodDrop, RequestProgress, StatusBadge, UrgencyBadge, groupLabel } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Avatar, Badge, Card, CardHeader, DetailList } from '../../components/ui/Data.jsx';
import { Alert, EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import { Input, RadioCards, Textarea } from '../../components/ui/Form.jsx';
import { ConfirmDialog, Modal } from '../../components/ui/Modal.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { formatDate, formatDateTime, humanize, plural, timeAgo, timeUntil, toInputDate, toInputDateTime } from '../../lib/format.js';

const URGENCY = [
  { value: 'NORMAL', label: 'Planned', description: 'Within a few days.' },
  { value: 'URGENT', label: 'Urgent', description: 'Within about 24 hours.' },
  { value: 'CRITICAL', label: 'Critical', description: 'Needed immediately.' },
];

export default function RequestDetail() {
  const { id } = useParams();
  const toast = useToast();
  const meta = useMeta();
  const { data, error, refetch } = useFetch(`/recipient/requests/${id}`);
  const [dialog, setDialog] = useState(null); // 'cancel' | 'fulfill' | 'edit' | { donated: responder }
  const [busy, setBusy] = useState(false);

  if (error && !data) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return <PageLoader />;
  const r = data.request;
  const active = ['OPEN', 'IN_PROGRESS'].includes(r.status);
  const accepted = r.matchCounts.accepted + r.matchCounts.completed;

  const run = async (fn, success) => {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      setDialog(null);
      refetch();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Link to="/recipient/requests" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-stone-600 hover:text-stone-900">
        <ArrowLeft className="size-4" aria-hidden />All requests
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <BloodDrop group={r.bloodGroup} size={52} />
          <div>
            <h1 className="font-display text-[26px] font-semibold leading-tight text-stone-900 sm:text-3xl">{plural(r.units, 'unit')} for {r.patientName}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <StatusBadge status={r.status} />
              <UrgencyBadge urgency={r.urgency} />
              <span className="text-sm text-stone-500">{r.code} · created {timeAgo(r.createdAt)}</span>
            </div>
          </div>
        </div>
        {active && (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={Pencil} onClick={() => setDialog('edit')}>Edit</Button>
            <Button icon={CircleCheck} onClick={() => setDialog('fulfill')}>Mark as fulfilled</Button>
          </div>
        )}
      </div>

      {r.status === 'EXPIRED' && <Alert tone="warning" className="mb-5">This request passed its required-by time and was closed automatically. Create a new request if blood is still needed.</Alert>}
      {r.status === 'CANCELLED' && <Alert tone="info" className="mb-5">You cancelled this request. Donors who had accepted were told.</Alert>}
      {r.flagged && <Alert tone="warning" className="mb-5" title="Under review">An administrator flagged this request for review.{r.adminNote ? ` Note: ${r.adminNote}` : ''}</Alert>}

      <Card className="mb-6 p-5 sm:p-6">
        <RequestProgress request={r} />
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Donors" description={r.matchCounts.total ? `${plural(r.matchCounts.total, 'donor')} notified · ${accepted} accepted · ${r.matchCounts.declined} declined · ${r.matchCounts.pending} waiting` : 'Nobody has been notified yet.'} />
            {r.responders.length === 0 ? (
              <EmptyState
                className="m-5 border-0 !bg-stone-50"
                icon={UserRoundCheck}
                title="No responses yet"
                description={active ? 'Donors who accept will appear here. In the meantime you can search for more donors and ask them directly.' : 'No donor accepted this request.'}
                action={active && <Button as={Link} to={`/recipient/donors?bloodGroup=${encodeURIComponent(r.bloodGroup)}&city=${encodeURIComponent(r.city)}`} icon={Search}>Find more donors</Button>}
              />
            ) : (
              <ul className="divide-y divide-stone-100">
                {r.responders.map((m) => (
                  <li key={m.matchId} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
                    <Avatar name={m.donor.displayName} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-stone-900">{m.donor.displayName}</p>
                        <Badge tone="brand">{groupLabel(m.donor.bloodGroup)}</Badge>
                        {m.donor.verified && <Badge tone="success"><ShieldCheck className="size-3.5" aria-hidden />Verified</Badge>}
                        <StatusBadge status={m.status} />
                      </div>
                      <p className="mt-0.5 text-[13px] text-stone-500">
                        {m.donor.area ? `${m.donor.area}, ` : ''}{m.donor.city}
                        {m.source === 'DIRECT' && ' · You asked directly'}
                        {m.completedAt ? ` · Donated ${formatDate(m.completedAt)}` : m.respondedAt ? ` · Responded ${timeAgo(m.respondedAt)}` : ''}
                      </p>
                      {['ACCEPTED', 'COMPLETED'].includes(m.status) && (
                        m.phone ? (
                          <a href={`tel:${m.phone}`} className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"><Phone className="size-3.5" aria-hidden />{m.phone}</a>
                        ) : (
                          <p className="mt-1.5 text-[13px] text-stone-500">This donor chose not to share a phone number. They have your contact details and will reach out.</p>
                        )
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      {m.status === 'ACCEPTED' && active && <Button size="sm" icon={CircleCheck} onClick={() => setDialog({ donated: m })}>Mark as donated</Button>}
                      <Button as={Link} to={`/recipient/support?donorId=${m.donor.id}&requestId=${r.id}`} variant="ghost" size="sm" className="!px-2.5" aria-label={`Report ${m.donor.displayName}`} title="Report a problem"><Flag className="size-4" aria-hidden /></Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Request details" />
            <div className="p-5">
              <DetailList
                items={[
                  ['Patient', r.patientName],
                  ['Blood group', groupLabel(r.bloodGroup)],
                  ['Units needed', r.units],
                  ['Hospital', r.hospitalName],
                  ['City', r.city],
                  ['Address or ward', r.hospitalAddress],
                  ['Contact person', r.contactName],
                  ['Contact phone', r.contactPhone],
                  ['Needed by', r.neededBy ? `${formatDateTime(r.neededBy)}${active ? ` (${timeUntil(r.neededBy)})` : ''}` : 'Not specified'],
                  r.fulfilledAt ? ['Fulfilled on', formatDateTime(r.fulfilledAt)] : null,
                  ['Notes', r.notes],
                ]}
              />
            </div>
          </Card>
        </div>

        <aside className="space-y-6 lg:self-start">
          <Card className="p-5">
            <p className="font-display text-[17px] font-semibold text-stone-900">Actions</p>
            <div className="mt-4 space-y-2.5">
              {active && <Button as={Link} to={`/recipient/donors?bloodGroup=${encodeURIComponent(r.bloodGroup)}&city=${encodeURIComponent(r.city)}`} variant="secondary" icon={HandHeart} className="w-full">Find more donors</Button>}
              {active && <Button variant="danger" icon={Ban} className="w-full" onClick={() => setDialog('cancel')}>Cancel request</Button>}
              {!active && <Button as={Link} to={`/recipient/requests/new?bloodGroup=${encodeURIComponent(r.bloodGroup)}&city=${encodeURIComponent(r.city)}&hospitalName=${encodeURIComponent(r.hospitalName)}`} variant="secondary" icon={HandHeart} className="w-full">Create a similar request</Button>}
              <Button as={Link} to={`/recipient/support?requestId=${r.id}`} variant="ghost" icon={Flag} className="w-full">Report a problem</Button>
            </div>
          </Card>
          <Card className="p-5">
            <p className="font-display text-[17px] font-semibold text-stone-900">Compatible donor groups</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(meta.receivesFrom[r.bloodGroup] || []).map((g) => <span key={g} className="rounded-md border border-brand-100 bg-brand-50 px-2.5 py-1 font-display text-sm font-bold text-brand-700">{groupLabel(g)}</span>)}
            </div>
            <p className="mt-4 text-xs leading-relaxed text-stone-500">{meta.disclaimer}</p>
          </Card>
        </aside>
      </div>

      <ConfirmDialog
        open={dialog === 'fulfill'}
        onClose={() => setDialog(null)}
        loading={busy}
        title="Mark this request as fulfilled?"
        message="Use this once the patient has received the blood they needed. Donors still waiting will be told the request is closed."
        confirmLabel="Mark as fulfilled"
        onConfirm={() => run(() => api.post(`/recipient/requests/${r.id}/fulfill`), 'Request marked as fulfilled.')}
      />
      <ConfirmDialog
        open={dialog === 'cancel'}
        onClose={() => setDialog(null)}
        loading={busy}
        tone="danger"
        title="Cancel this request?"
        message="Donors who were notified or accepted will be told it is cancelled. This cannot be undone."
        confirmLabel="Cancel request"
        cancelLabel="Keep request"
        onConfirm={() => run(() => api.post(`/recipient/requests/${r.id}/cancel`), 'Request cancelled.')}
      />
      <DonatedModal responder={dialog?.donated} loading={busy} onClose={() => setDialog(null)} onConfirm={(donatedAt) => run(() => api.post(`/recipient/requests/${r.id}/matches/${dialog.donated.matchId}/donated`, { donatedAt }), 'Donation recorded. Thank you to the donor.')} />
      <EditModal open={dialog === 'edit'} request={r} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); refetch(); }} />
    </>
  );
}

function DonatedModal({ responder, loading, onClose, onConfirm }) {
  const [date, setDate] = useState(toInputDate(new Date()));
  const today = toInputDate(new Date());
  return (
    <Modal
      open={Boolean(responder)}
      onClose={onClose}
      title={responder ? `Confirm ${responder.donor.displayName}’s donation` : ''}
      description="This adds the donation to the donor’s history and starts their waiting period before they can donate again."
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button onClick={() => onConfirm(date ? new Date(`${date}T12:00:00`).toISOString() : undefined)} loading={loading}>Confirm donation</Button>
        </>
      }
    >
      <Input label="Date of donation" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
    </Modal>
  );
}

function EditModal({ open, request: r, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const current = form ?? { units: String(r.units), urgency: r.urgency, neededBy: toInputDateTime(r.neededBy), notes: r.notes || '', contactName: r.contactName, contactPhone: r.contactPhone, hospitalAddress: r.hospitalAddress || '' };
  const set = (k) => (e) => setForm({ ...current, [k]: e.target.value });
  const close = () => { setForm(null); setErrors({}); onClose(); };

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      await api.patch(`/recipient/requests/${r.id}`, {
        units: Number(current.units),
        urgency: current.urgency,
        neededBy: current.neededBy ? new Date(current.neededBy).toISOString() : undefined,
        notes: current.notes,
        contactName: current.contactName,
        contactPhone: current.contactPhone,
        hospitalAddress: current.hospitalAddress,
      });
      toast.success('Request updated.');
      setForm(null);
      onSaved();
    } catch (e) {
      setErrors(e.fieldErrors || {});
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      title="Edit request"
      description="The patient and blood group cannot be changed. Create a new request if either is wrong."
      footer={
        <>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save changes</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Units needed" type="number" min="1" max="10" value={current.units} onChange={set('units')} error={errors.units} />
          <Input label="Needed by" type="datetime-local" value={current.neededBy} onChange={set('neededBy')} error={errors.neededBy} />
        </div>
        <RadioCards label="Urgency" options={URGENCY} value={current.urgency} onChange={(urgency) => setForm({ ...current, urgency })} error={errors.urgency} />
        <Input label="Hospital address or ward" value={current.hospitalAddress} onChange={set('hospitalAddress')} error={errors.hospitalAddress} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Contact person" value={current.contactName} onChange={set('contactName')} error={errors.contactName} />
          <Input label="Contact phone" type="tel" value={current.contactPhone} onChange={set('contactPhone')} error={errors.contactPhone} />
        </div>
        <Textarea label="Notes" rows={3} maxLength={500} value={current.notes} onChange={set('notes')} error={errors.notes} />
      </div>
    </Modal>
  );
}
