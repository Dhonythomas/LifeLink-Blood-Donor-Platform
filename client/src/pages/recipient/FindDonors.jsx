import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarClock, Flag, HandHeart, MapPin, RotateCcw, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react';
import { BloodDrop, groupLabel } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge, Card, CardHeader, PageHeader, Pagination } from '../../components/ui/Data.jsx';
import { Alert, EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { BloodGroupPicker, Checkbox, CityInput, Select, UseLocationButton } from '../../components/ui/Form.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { cn, distanceLabel, formatDate, plural } from '../../lib/format.js';

const RADIUS = [['', 'Any distance'], ['5', 'Within 5 km'], ['10', 'Within 10 km'], ['25', 'Within 25 km'], ['50', 'Within 50 km'], ['100', 'Within 100 km']].map(([value, label]) => ({ value, label }));
const SORT = [
  { value: 'distance', label: 'Best match (closest first)' },
  { value: 'experience', label: 'Most donations' },
  { value: 'rested', label: 'Longest since last donation' },
];

const DEFAULTS = { bloodGroup: '', includeCompatible: true, city: '', radiusKm: '', lat: null, lng: null, availableOnly: true, verifiedOnly: true, eligibleOnly: false, sort: 'distance' };

export default function FindDonors() {
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ ...DEFAULTS, bloodGroup: params.get('bloodGroup') || '', city: params.get('city') || '' });
  const [page, setPage] = useState(1);
  const [inviting, setInviting] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const city = useDebounce(filters.city, 350);

  const query = {
    bloodGroup: filters.bloodGroup,
    includeCompatible: filters.includeCompatible,
    city,
    radiusKm: filters.radiusKm,
    lat: filters.lat,
    lng: filters.lng,
    availableOnly: filters.availableOnly,
    includeUnverified: !filters.verifiedOnly,
    eligibleOnly: filters.eligibleOnly,
    sort: filters.sort,
    page,
    pageSize: 9,
  };
  const { data, error, loading, refetch } = useFetch('/recipient/donors', query);
  const set = (patch) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };
  const changed = JSON.stringify({ ...filters, lat: null, lng: null }) !== JSON.stringify(DEFAULTS) || filters.lat != null;
  const radiusNeedsOrigin = filters.radiusKm && !filters.city && filters.lat == null;

  const filterPanel = (
    <Card className="lg:sticky lg:top-24">
      <CardHeader
        title="Filters"
        action={changed && <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => { setFilters(DEFAULTS); setPage(1); }}>Reset</Button>}
      />
      <div className="space-y-5 p-5">
        <BloodGroupPicker label="Patient’s blood group" allowAll value={filters.bloodGroup} onChange={(bloodGroup) => set({ bloodGroup })} />
        <Checkbox
          label="Include compatible groups"
          description="Also show donors whose blood can be given to this group."
          checked={filters.includeCompatible}
          disabled={!filters.bloodGroup}
          onChange={(e) => set({ includeCompatible: e.target.checked })}
        />
        <CityInput value={filters.city} onChange={(city) => set({ city })} placeholder="Any city" />
        <Select label="Distance" value={filters.radiusKm} onChange={(e) => set({ radiusKm: e.target.value })} options={RADIUS} hint={radiusNeedsOrigin ? 'Choose a city or use your location to apply a distance.' : undefined} />
        <UseLocationButton
          label="Use my location"
          located={filters.lat != null}
          onLocated={(loc) => set({ lat: loc.latitude, lng: loc.longitude })}
        />
        <div className="space-y-3 border-t border-stone-100 pt-4">
          <Checkbox label="Available now" checked={filters.availableOnly} onChange={(e) => set({ availableOnly: e.target.checked })} />
          <Checkbox label="Verified donors only" checked={filters.verifiedOnly} onChange={(e) => set({ verifiedOnly: e.target.checked })} />
          <Checkbox label="Eligible to donate today" description="Outside the minimum gap since their last donation." checked={filters.eligibleOnly} onChange={(e) => set({ eligibleOnly: e.target.checked })} />
        </div>
        <Select label="Sort by" value={filters.sort} onChange={(e) => set({ sort: e.target.value })} options={SORT} />
      </div>
    </Card>
  );

  return (
    <>
      <PageHeader
        title="Find donors"
        description="Search verified donors near the hospital. Exact addresses and phone numbers are never shown here."
        actions={<Button as={Link} to="/recipient/requests/new" variant="secondary" icon={HandHeart}>Send a request to all matches</Button>}
      />

      <Button variant="secondary" icon={SlidersHorizontal} className="mb-4 w-full lg:hidden" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
        {filtersOpen ? 'Hide filters' : 'Show filters'}
      </Button>

      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        <div className={cn(!filtersOpen && 'hidden lg:block')}>{filterPanel}</div>

        <div className="min-w-0">
          {data && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-stone-600" aria-live="polite">
                <span className="font-semibold text-stone-900">{plural(data.meta.total, 'donor')}</span> found
                {data.meta.compatibleGroups && filters.includeCompatible && filters.bloodGroup && (
                  <> that can give to <strong className="font-semibold text-stone-900">{groupLabel(filters.bloodGroup)}</strong> patients</>
                )}
              </p>
              {data.meta.compatibleGroups && filters.bloodGroup && filters.includeCompatible && (
                <p className="text-[13px] text-stone-500">Groups: {data.meta.compatibleGroups.map(groupLabel).join(', ')}</p>
              )}
            </div>
          )}

          {error && !data ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : loading && !data ? (
            <ListSkeleton rows={4} />
          ) : data.data.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No donors match these filters"
              description="Try a wider distance, include compatible groups, or untick “Available now”. You can also submit a request and we will alert matching donors as they become available."
              action={<div className="flex flex-wrap justify-center gap-2"><Button variant="secondary" onClick={() => { setFilters(DEFAULTS); setPage(1); }}>Reset filters</Button><Button as={Link} to={`/recipient/requests/new${filters.bloodGroup ? `?bloodGroup=${encodeURIComponent(filters.bloodGroup)}` : ''}`}>Create a request</Button></div>}
            />
          ) : (
            <div className={cn('grid gap-4 md:grid-cols-2 2xl:grid-cols-3', loading && 'opacity-60 transition-opacity')}>
              {data.data.map((d) => <DonorCard key={d.id} donor={d} onInvite={() => setInviting(d)} />)}
            </div>
          )}
          {data && <Pagination meta={data.meta} onPage={setPage} />}

          <p className="mt-6 text-xs leading-relaxed text-stone-500">Blood group compatibility shown here is general guidance. It must be confirmed by a licensed blood bank or healthcare professional before any transfusion.</p>
        </div>
      </div>

      <InviteModal donor={inviting} onClose={() => setInviting(null)} onDone={() => { setInviting(null); refetch(); }} />
    </>
  );
}

function DonorCard({ donor: d, onInvite }) {
  const distance = distanceLabel(d.distanceBand);
  return (
    <Card as="article" className="flex flex-col p-5">
      <div className="flex items-start gap-4">
        <BloodDrop group={d.bloodGroup} size={46} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-display text-[17px] font-semibold text-stone-900">{d.displayName}</h3>
          <p className="mt-0.5 flex items-center gap-1 text-[13px] text-stone-500"><MapPin className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{d.area ? `${d.area}, ` : ''}{d.city}</span></p>
          {distance && <p className="mt-0.5 text-[13px] font-medium text-stone-700">{distance}</p>}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {d.verified ? <Badge tone="success"><ShieldCheck className="size-3.5" aria-hidden />Verified</Badge> : <Badge tone="warning">Awaiting verification</Badge>}
        <Badge tone={d.isAvailable ? 'success' : 'neutral'} dot>{d.isAvailable ? 'Available' : 'Unavailable'}</Badge>
        {d.exactMatch === false && <Badge tone="info">Compatible group</Badge>}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
        <div><dt className="text-stone-500">Donations</dt><dd className="mt-0.5 font-semibold text-stone-900 tabular-nums">{d.totalDonations}</dd></div>
        <div><dt className="text-stone-500">Last donated</dt><dd className="mt-0.5 font-semibold text-stone-900">{d.lastDonationDate ? formatDate(d.lastDonationDate) : 'Never'}</dd></div>
      </dl>
      {!d.eligibleNow && (
        <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[13px] text-amber-900"><CalendarClock className="mt-0.5 size-3.5 shrink-0" aria-hidden />Can donate again from {formatDate(d.nextEligibleDate)}</p>
      )}

      <div className="mt-auto flex items-center gap-2 pt-5">
        <Button className="min-w-0 flex-1" icon={HandHeart} onClick={onInvite} disabled={!d.isAvailable} title={d.isAvailable ? undefined : 'This donor is not available right now'}>Request donation</Button>
        <Button as={Link} to={`/recipient/support?donorId=${d.id}`} variant="ghost" size="md" aria-label={`Report ${d.displayName}`} title="Report this profile" className="!px-2.5"><Flag className="size-4" aria-hidden /></Button>
      </div>
    </Card>
  );
}

/** Pick one of your open requests to send to this specific donor. */
function InviteModal({ donor, onClose, onDone }) {
  const meta = useMeta();
  const toast = useToast();
  const [selected, setSelected] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const { data, loading } = useFetch('/recipient/requests', { pageSize: 50 }, { enabled: Boolean(donor) });

  const eligible = useMemo(() => {
    if (!donor || !data) return [];
    const asked = new Set(donor.contactedRequestIds || []);
    return data.data.filter((r) => ['OPEN', 'IN_PROGRESS'].includes(r.status) && !asked.has(r.id) && (meta.receivesFrom[r.bloodGroup] || []).includes(donor.bloodGroup));
  }, [donor, data, meta]);
  const alreadyAsked = Boolean(donor?.contactedRequestIds?.length);

  const send = async () => {
    setSending(true);
    setError('');
    try {
      await api.post(`/recipient/donors/${donor.id}/invite`, { requestId: selected });
      toast.success(`${donor.displayName} has been asked to help.`);
      setSelected('');
      onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setSending(false);
    }
  };
  const close = () => { setSelected(''); setError(''); onClose(); };

  return (
    <Modal
      open={Boolean(donor)}
      onClose={close}
      title={donor ? `Ask ${donor.displayName} to donate` : ''}
      description="Choose which request this is for. They can accept or decline."
      footer={
        <>
          <Button variant="secondary" onClick={close}>Cancel</Button>
          <Button onClick={send} loading={sending} disabled={!selected}>Send request</Button>
        </>
      }
    >
      {donor && (
        <div className="space-y-3">
          {error && <Alert tone="danger">{error}</Alert>}
          {loading && !data ? (
            <ListSkeleton rows={2} />
          ) : eligible.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 p-5 text-center">
              <p className="font-semibold text-stone-900">{alreadyAsked ? `${donor.displayName} has already been asked` : `No open request fits a ${groupLabel(donor.bloodGroup)} donor`}</p>
              <p className="mt-1 text-sm text-stone-500">{alreadyAsked ? 'They were notified about your open requests that match their blood group. Check each request to see whether they responded, or create a new request.' : 'Create a request for your patient first. This donor will be alerted if they match.'}</p>
              <Button as={Link} to={`/recipient/requests/new?city=${encodeURIComponent(donor.city)}`} className="mt-4" size="sm">Create a request</Button>
            </div>
          ) : (
            <fieldset>
              <legend className="sr-only">Your open requests</legend>
              <div className="space-y-2">
                {eligible.map((r) => (
                  <label key={r.id} className={cn('flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors', selected === r.id ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/15' : 'border-stone-300 hover:border-stone-400')}>
                    <input type="radio" name="request" value={r.id} checked={selected === r.id} onChange={() => setSelected(r.id)} className="size-4 accent-brand-600" />
                    <BloodDrop group={r.bloodGroup} size={30} />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block truncate font-semibold text-stone-900">{r.patientName} · {plural(r.units, 'unit')}</span>
                      <span className="block truncate text-[13px] text-stone-500">{r.hospitalName}, {r.city} · {r.code}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      )}
    </Modal>
  );
}
