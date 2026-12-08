import { useEffect, useState } from 'react';
import { EyeOff, Lock, MapPin, Save, ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Badge, Card, CardHeader, PageHeader } from '../../components/ui/Data.jsx';
import { Alert, ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import { BloodGroupPicker, CityInput, Input, Select, Switch, Textarea, UseLocationButton } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { formatDate, toInputDate } from '../../lib/format.js';

const RADII = [5, 10, 15, 25, 40, 60, 100].map((v) => ({ value: v, label: `${v} km` }));

export default function DonorProfile() {
  const { data, error, refetch } = useFetch('/donor/profile');
  const { refresh } = useAuth();
  const meta = useMeta();
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const p = data?.profile;
    if (!p) return;
    setForm({
      bloodGroup: p.bloodGroup, dateOfBirth: toInputDate(p.dateOfBirth), weightKg: String(p.weightKg), city: p.city, state: p.state || '',
      area: p.area || '', latitude: p.latitude, longitude: p.longitude, travelRadiusKm: String(p.travelRadiusKm),
      lastDonationDate: toInputDate(p.lastDonationDate), bio: p.bio || '', isAvailable: p.isAvailable,
    });
  }, [data]);

  if (error && !data) return <ErrorState error={error} onRetry={refetch} />;
  if (!form) return <PageLoader />;
  const profile = data.profile;
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const groupChanged = form.bloodGroup !== profile.bloodGroup;

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const res = await api.put('/donor/profile', {
        ...form,
        weightKg: Number(form.weightKg),
        travelRadiusKm: Number(form.travelRadiusKm),
        latitude: form.latitude ?? null,
        longitude: form.longitude ?? null,
      });
      toast.success(res.reverification ? 'Saved. Your profile will be reviewed again.' : 'Profile saved.');
      await refresh();
      refetch();
    } catch (err) {
      setErrors(err.fieldErrors || {});
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const v = profile.verificationStatus;
  const VIcon = v === 'VERIFIED' ? ShieldCheck : v === 'PENDING' ? ShieldQuestion : ShieldAlert;

  return (
    <>
      <PageHeader title="My donor profile" description="Keep these details accurate. They decide which requests reach you." />
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={save} className="space-y-6 lg:col-span-2" noValidate>
          <Card>
            <CardHeader title="Medical basics" description="Used for matching and the eligibility check only." />
            <div className="space-y-5 p-5">
              <BloodGroupPicker value={form.bloodGroup} onChange={(g) => setForm({ ...form, bloodGroup: g })} error={errors.bloodGroup} required />
              {groupChanged && <Alert tone="warning">Changing your blood group sends your profile back for verification until an administrator confirms it.</Alert>}
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Date of birth" type="date" value={form.dateOfBirth} onChange={set('dateOfBirth')} error={errors.dateOfBirth} required />
                <Input label="Weight (kg)" type="number" inputMode="numeric" min="30" max="250" value={form.weightKg} onChange={set('weightKg')} error={errors.weightKg} required />
                <Input label="Last donation (optional)" type="date" max={toInputDate(new Date())} value={form.lastDonationDate} onChange={set('lastDonationDate')} error={errors.lastDonationDate} hint={`A rest of ${meta.eligibility.intervalDays} days is recommended between donations.`} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Where you can help" description="Only your city and neighbourhood are ever shown to others." />
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <CityInput value={form.city} onChange={(city) => setForm((f) => ({ ...f, city }))} onPick={(c) => setForm((f) => ({ ...f, state: c.state }))} error={errors.city} required />
                <Input label="Neighbourhood" value={form.area} onChange={set('area')} error={errors.area} placeholder="e.g. Andheri" hint="Area name only – please do not enter your street address." />
                <Select label="Willing to travel" value={form.travelRadiusKm} onChange={set('travelRadiusKm')} options={RADII} error={errors.travelRadiusKm} />
              </div>
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-stone-50 p-3.5">
                <MapPin className="size-5 shrink-0 text-stone-500" aria-hidden />
                <p className="min-w-0 flex-1 text-sm text-stone-600">
                  {form.latitude != null ? 'Approximate location saved (rounded to about 1 km).' : 'No exact point saved. We use the centre of your city.'}
                </p>
                <UseLocationButton located={form.latitude != null} onLocated={(loc) => setForm((f) => ({ ...f, ...loc }))} />
              </div>
              <Textarea label="About you (optional)" rows={2} maxLength={280} value={form.bio} onChange={set('bio')} error={errors.bio} hint="Shown to recipients who search for donors. Do not include phone numbers." />
            </div>
          </Card>

          <Card className="p-5">
            <Switch label="I am available to donate" description="Turn this off to pause new requests, for example while travelling." checked={form.isAvailable} onChange={(isAvailable) => setForm({ ...form, isAvailable })} />
          </Card>

          <div className="flex justify-end">
            <Button type="submit" size="lg" icon={Save} loading={saving}>Save profile</Button>
          </div>
        </form>

        <div className="space-y-6 lg:self-start">
          <Card className="p-5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-display text-[17px] font-semibold text-stone-900">Verification</p>
              <Badge tone={v === 'VERIFIED' ? 'success' : v === 'PENDING' ? 'warning' : 'brand'} dot>{v === 'VERIFIED' ? 'Verified' : v === 'PENDING' ? 'Pending' : 'Rejected'}</Badge>
            </div>
            <div className="mt-3 flex gap-3">
              <VIcon className={`mt-0.5 size-5 shrink-0 ${v === 'VERIFIED' ? 'text-emerald-600' : v === 'PENDING' ? 'text-amber-600' : 'text-brand-600'}`} aria-hidden />
              <p className="text-sm leading-relaxed text-stone-600">
                {v === 'VERIFIED' && `Verified on ${formatDate(profile.verifiedAt)}. You receive and can accept compatible requests.`}
                {v === 'PENDING' && 'An administrator is reviewing your details. You will get a notification when it is done.'}
                {v === 'REJECTED' && (profile.verificationNote || 'Your profile was not approved. Update your details and save to request another review.')}
              </p>
            </div>
          </Card>

          <Card className="p-5">
            <p className="font-display text-[17px] font-semibold text-stone-900">What others can see</p>
            <ul className="mt-3 space-y-3 text-sm text-stone-600">
              <li className="flex gap-3"><EyeOff className="mt-0.5 size-[18px] shrink-0 text-stone-400" />First name and last initial, blood group, city, neighbourhood and a distance range.</li>
              <li className="flex gap-3"><Lock className="mt-0.5 size-[18px] shrink-0 text-stone-400" />Never your address, exact position, date of birth, weight or email.</li>
              <li className="flex gap-3"><Lock className="mt-0.5 size-[18px] shrink-0 text-stone-400" />Your phone number only when you tick the consent box on a request.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
