import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { HandHeart, Mail, Phone, UserPlus, UserRound } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Alert } from '../../components/ui/Feedback.jsx';
import { BloodGroupPicker, Checkbox, CityInput, Input, RadioCards, Select, Textarea, UseLocationButton } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { homeFor } from '../../lib/format.js';
import { AuthShell } from './AuthShell.jsx';

const ROLES = [
  { value: 'DONOR', label: 'I want to donate', description: 'Get alerts for compatible requests near you.', icon: HandHeart },
  { value: 'RECIPIENT', label: 'I need blood', description: 'Search donors and track requests for a patient.', icon: UserRound },
];
const RADII = [5, 10, 15, 25, 40, 60, 100].map((v) => ({ value: v, label: `${v} km` }));

export default function Register() {
  const [params] = useSearchParams();
  const { register } = useAuth();
  const meta = useMeta();
  const toast = useToast();
  const navigate = useNavigate();
  const roleParam = params.get('role')?.toUpperCase();

  const [form, setForm] = useState({
    role: ['DONOR', 'RECIPIENT'].includes(roleParam) ? roleParam : 'DONOR',
    name: '', email: '', phone: '', password: '', acceptTerms: false,
  });
  const [donor, setDonor] = useState({
    bloodGroup: params.get('bloodGroup') || '', dateOfBirth: '', weightKg: '', city: params.get('city') || '', state: '', area: '',
    latitude: null, longitude: null, travelRadiusKm: '25', lastDonationDate: '', bio: '',
  });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const setD = (k) => (e) => setDonor((d) => ({ ...d, [k]: e.target.value }));
  const isDonor = form.role === 'DONOR';
  const today = new Date().toISOString().slice(0, 10);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setFormError('');
    try {
      const payload = { ...form };
      if (isDonor) {
        payload.donor = {
          ...donor,
          weightKg: donor.weightKg === '' ? undefined : Number(donor.weightKg),
          travelRadiusKm: Number(donor.travelRadiusKm),
          latitude: donor.latitude ?? null,
          longitude: donor.longitude ?? null,
        };
      }
      const user = await register(payload);
      toast.success(isDonor ? 'Welcome to LifeLink. An administrator will verify your profile shortly.' : 'Your account is ready.');
      const next = params.get('next');
      const home = homeFor(user.role);
      navigate(next && next.startsWith(home) ? next : home, { replace: true });
    } catch (err) {
      setErrors(err.fieldErrors || {});
      setFormError(Object.keys(err.fieldErrors || {}).length ? 'Please fix the highlighted fields.' : err.message);
      setBusy(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <AuthShell wide title="Create your account" subtitle="It takes about two minutes. Donor profiles are checked by an administrator before they are matched.">
      <form onSubmit={submit} className="space-y-8" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}

        <RadioCards label="How will you use LifeLink?" columns={2} options={ROLES} value={form.role} onChange={(role) => setForm((f) => ({ ...f, role }))} error={errors.role} />

        <fieldset className="space-y-5">
          <legend className="mb-1 font-display text-lg font-semibold text-stone-900">Your details</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input label="Full name" icon={UserRound} autoComplete="name" value={form.name} onChange={setF('name')} error={errors.name} required />
            <Input label="Phone number" type="tel" icon={Phone} autoComplete="tel" value={form.phone} onChange={setF('phone')} error={errors.phone} required hint={isDonor ? 'Only shared if you choose to when accepting a request.' : undefined} />
            <Input label="Email" type="email" icon={Mail} autoComplete="email" value={form.email} onChange={setF('email')} error={errors.email} required />
            <Input label="Password" type="password" autoComplete="new-password" value={form.password} onChange={setF('password')} error={errors.password} required hint="At least 8 characters, with a letter and a number." />
          </div>
        </fieldset>

        {isDonor && (
          <fieldset className="space-y-5">
            <legend className="mb-1 font-display text-lg font-semibold text-stone-900">Donor profile</legend>
            <BloodGroupPicker value={donor.bloodGroup} onChange={(bloodGroup) => setDonor((d) => ({ ...d, bloodGroup }))} error={errors.bloodGroup} required />
            <div className="grid gap-5 sm:grid-cols-2">
              <Input label="Date of birth" type="date" max={today} value={donor.dateOfBirth} onChange={setD('dateOfBirth')} error={errors.dateOfBirth} required hint={`Donors must be ${meta.eligibility.minAge}–${meta.eligibility.maxAge} years old.`} />
              <Input label="Weight (kg)" type="number" inputMode="numeric" min="30" max="250" value={donor.weightKg} onChange={setD('weightKg')} error={errors.weightKg} required hint={`Minimum ${meta.eligibility.minWeightKg} kg to donate.`} />
              <CityInput value={donor.city} onChange={(city) => setDonor((d) => ({ ...d, city }))} onPick={(c) => setDonor((d) => ({ ...d, state: c.state }))} error={errors.city} required />
              <Input label="Neighbourhood (optional)" value={donor.area} onChange={setD('area')} error={errors.area} hint="Shown to others. Never your street address." />
              <Select label="How far can you travel?" value={donor.travelRadiusKm} onChange={setD('travelRadiusKm')} options={RADII} error={errors.travelRadiusKm} />
              <Input label="Last donation (optional)" type="date" max={today} value={donor.lastDonationDate} onChange={setD('lastDonationDate')} error={errors.lastDonationDate} hint={`We wait ${meta.eligibility.intervalDays} days between donations.`} />
            </div>
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-stone-50 p-3.5">
              <p className="min-w-0 flex-1 text-sm text-stone-600">{donor.latitude != null ? 'Approximate location saved (rounded to about 1 km).' : 'Optional: share an approximate location for more accurate distances. We round it to about 1 km.'}</p>
              <UseLocationButton located={donor.latitude != null} onLocated={(loc) => setDonor((d) => ({ ...d, ...loc }))} />
            </div>
            <Textarea label="About you (optional)" rows={2} maxLength={280} value={donor.bio} onChange={setD('bio')} error={errors.bio} />
          </fieldset>
        )}

        <div className="space-y-5">
          <Checkbox
            label={<>I agree to the terms of use and understand how LifeLink handles my data.</>}
            description="Your exact address is never shown. Your phone number is shared only with your consent. Blood compatibility must be confirmed by a licensed blood bank or healthcare professional."
            checked={form.acceptTerms}
            onChange={(e) => setForm((f) => ({ ...f, acceptTerms: e.target.checked }))}
            error={errors.acceptTerms}
          />
          <Button type="submit" size="lg" icon={UserPlus} loading={busy} className="w-full">{isDonor ? 'Create donor account' : 'Create account'}</Button>
        </div>
      </form>

      <p className="mt-6 text-center text-sm text-stone-600">Already have an account? <Link to="/login" className="font-semibold text-brand-700 hover:underline">Sign in</Link></p>
    </AuthShell>
  );
}
