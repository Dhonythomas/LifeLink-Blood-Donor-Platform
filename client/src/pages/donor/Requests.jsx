import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Check, Flag, HeartHandshake, MapPin, Phone, Search, X } from 'lucide-react';
import { BloodDrop, StatusBadge, UrgencyBadge } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, PageHeader, Pagination, Tabs } from '../../components/ui/Data.jsx';
import { Alert, EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { Checkbox, Switch } from '../../components/ui/Form.jsx';
import { ConfirmDialog, Modal } from '../../components/ui/Modal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { distanceLabel, formatDateTime, plural, timeAgo, timeUntil } from '../../lib/format.js';

const TABS = [
  { key: 'pending', label: 'Waiting for you' },
  { key: 'active', label: 'Accepted' },
  { key: 'feed', label: 'Nearby requests' },
  { key: 'history', label: 'History' },
];
const EMPTY = {
  pending: ['No requests waiting', 'When a compatible patient needs blood near you, it shows up here and in your notifications.'],
  active: ['Nothing accepted yet', 'Requests you accept will appear here with the recipient’s contact details.'],
  feed: ['No open requests nearby', 'There are no open requests matching your blood group within your travel radius right now.'],
  history: ['No history yet', 'Completed, declined and closed requests are listed here.'],
};

function RequestCard({ item, gate, onAccept, onDecline, onConsent, onWithdraw }) {
  const { request: r, contact } = item;
  const accepted = item.status === 'ACCEPTED';
  const open = ['OPEN', 'IN_PROGRESS'].includes(r.status);
  const canAnswer = open && (item.status === 'PENDING' || item.status === null);
  return (
    <Card className="p-5">
      <div className="flex gap-4">
        <BloodDrop group={r.bloodGroup} size={46} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-display text-[17px] font-semibold text-stone-900">{plural(r.units, 'unit')} needed at {r.hospitalName}</h3>
            <UrgencyBadge urgency={r.urgency} />
            {item.status && !['PENDING'].includes(item.status) && <StatusBadge status={item.status} />}
            {item.source === 'DIRECT' && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-xs font-semibold text-sky-800">Asked you directly</span>}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-stone-500">
            <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{r.city}{item.distanceBand ? ` · ${distanceLabel(item.distanceBand).toLowerCase()}` : ''}</span>
            {r.neededBy && <span className="inline-flex items-center gap-1"><Calendar className="size-3.5" />Needed {timeUntil(r.neededBy)} ({formatDateTime(r.neededBy)})</span>}
            <span>Posted {timeAgo(r.createdAt)}</span>
            <span>Patient {r.patientInitials} · {r.code}</span>
          </p>
          {r.notes && <p className="mt-2.5 rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-600">“{r.notes}”</p>}

          {contact && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <p className="text-sm font-semibold text-emerald-900">Recipient contact details</p>
              <dl className="mt-2 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <div><dt className="inline text-stone-500">Patient: </dt><dd className="inline font-medium text-stone-900">{contact.patientName}</dd></div>
                <div><dt className="inline text-stone-500">Contact: </dt><dd className="inline font-medium text-stone-900">{contact.contactName}</dd></div>
                <div className="sm:col-span-2"><dt className="inline text-stone-500">Hospital: </dt><dd className="inline font-medium text-stone-900">{r.hospitalName}{contact.hospitalAddress ? `, ${contact.hospitalAddress}` : ''}</dd></div>
              </dl>
              <a href={`tel:${contact.contactPhone.replace(/\s/g, '')}`} className="mt-3 inline-flex items-center gap-2 rounded-[10px] bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800">
                <Phone className="size-4" /> Call {contact.contactPhone}
              </a>
              {accepted && (
                <Switch className="mt-4 border-t border-emerald-200 pt-3" label="Share my phone number with the recipient" description="Off by default. Turn it on only if you are happy to be called." checked={item.shareContact} onChange={(v) => onConsent(item, v)} />
              )}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {canAnswer && (
              <>
                <Button icon={Check} onClick={() => onAccept(item)} disabled={Boolean(gate)} title={gate || undefined}>I can donate</Button>
                {item.status === 'PENDING' && <Button variant="secondary" icon={X} onClick={() => onDecline(item)}>Decline</Button>}
              </>
            )}
            {accepted && open && <Button variant="danger" size="sm" onClick={() => onWithdraw(item)}>Withdraw</Button>}
            <Button as={Link} to={`/donor/support?requestId=${r.id}`} variant="ghost" size="sm" icon={Flag}>Report this request</Button>
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function DonorRequests() {
  const [tab, setTab] = useState('pending');
  const [page, setPage] = useState(1);
  const [counts, setCounts] = useState({});
  const [accepting, setAccepting] = useState(null);
  const [declining, setDeclining] = useState(null);
  const [shareContact, setShareContact] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const meta = useMeta();
  const { user } = useAuth();

  const { data, error, loading, refetch } = useFetch('/donor/requests', { scope: tab, page, pageSize: 6 });
  const profile = useFetch('/donor/profile');

  const loadCounts = useCallback(async () => {
    const scopes = ['pending', 'active', 'feed'];
    const results = await Promise.all(scopes.map((s) => api.get('/donor/requests', { scope: s, pageSize: 1 }).catch(() => null)));
    setCounts(Object.fromEntries(scopes.map((s, i) => [s, results[i]?.meta.total])));
  }, []);
  useEffect(() => { loadCounts(); }, [loadCounts]);

  const refresh = () => { refetch(); loadCounts(); profile.refetch(); };

  const p = profile.data?.profile;
  const gate = !p ? null
    : p.verificationStatus !== 'VERIFIED' ? 'Your profile must be verified before you can accept requests.'
    : !p.isAvailable ? 'You are paused. Turn on availability on your overview page.'
    : !p.eligibility.eligible ? p.eligibility.reasons[0]
    : null;

  const respond = async (item, action, share = false) => {
    setBusy(true);
    try {
      await api.post(`/donor/requests/${item.request.id}/respond`, { action, shareContact: share });
      toast.success(action === 'accept' ? 'Thank you! The recipient has been told you can donate.' : 'Request declined.');
      setAccepting(null);
      setDeclining(null);
      refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const updateConsent = async (item, value) => {
    try {
      await api.patch(`/donor/matches/${item.matchId}/consent`, { shareContact: value });
      toast.success(value ? 'Your phone number is now visible to this recipient.' : 'Your phone number is hidden again.');
      refetch();
    } catch (e) {
      toast.error(e.message);
    }
  };

  const tabs = TABS.map((t) => ({ ...t, count: counts[t.key] }));
  return (
    <>
      <PageHeader title="Blood requests" description="Answer requests that match your blood group and travel radius. Your phone number is never shared unless you choose to." />
      {gate && <Alert tone="warning" className="mb-5" title="You can browse requests, but not accept them yet">{gate}</Alert>}
      <Tabs tabs={tabs} value={tab} onChange={(t) => { setTab(t); setPage(1); }} className="mb-5" />

      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : loading && !data ? (
        <ListSkeleton />
      ) : data.data.length === 0 ? (
        <EmptyState icon={tab === 'feed' ? Search : HeartHandshake} title={EMPTY[tab][0]} description={EMPTY[tab][1]} />
      ) : (
        <>
          <div className="space-y-4">
            {data.data.map((item) => (
              <RequestCard
                key={item.matchId ?? item.request.id}
                item={item}
                gate={gate}
                onAccept={(i) => { setShareContact(false); setAccepting(i); }}
                onDecline={setDeclining}
                onConsent={updateConsent}
                onWithdraw={setDeclining}
              />
            ))}
          </div>
          <Pagination meta={data.meta} onPage={setPage} />
        </>
      )}

      <Modal
        open={Boolean(accepting)}
        onClose={() => !busy && setAccepting(null)}
        title="Confirm you can donate"
        description={accepting && `${plural(accepting.request.units, 'unit')} of ${accepting.request.bloodGroup} at ${accepting.request.hospitalName}, ${accepting.request.city}`}
        footer={<><Button variant="secondary" onClick={() => setAccepting(null)} disabled={busy}>Not now</Button><Button icon={Check} loading={busy} onClick={() => respond(accepting, 'accept', shareContact)}>Yes, I can donate</Button></>}
      >
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-stone-600">After you accept, you will see the recipient’s contact details so you can arrange the visit directly.</p>
          <Checkbox
            checked={shareContact}
            onChange={(e) => setShareContact(e.target.checked)}
            label={`Also share my phone number${user.phone ? ` (${user.phone})` : ''} with the recipient`}
            description="Optional. If you leave this off, they can only wait for your call. You can change it at any time."
          />
          <Alert tone="info">{meta.disclaimer}</Alert>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(declining)}
        onClose={() => !busy && setDeclining(null)}
        onConfirm={() => respond(declining, 'decline')}
        loading={busy}
        tone="danger"
        title={declining?.status === 'ACCEPTED' ? 'Withdraw from this request?' : 'Decline this request?'}
        message={declining?.status === 'ACCEPTED' ? 'The recipient will be told you can no longer donate so they can look for someone else.' : 'It will move to your history. The recipient is not told that you declined.'}
        confirmLabel={declining?.status === 'ACCEPTED' ? 'Withdraw' : 'Decline'}
      />
    </>
  );
}
