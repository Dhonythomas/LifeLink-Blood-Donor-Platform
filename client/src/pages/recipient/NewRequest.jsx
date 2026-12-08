import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BellRing, Hospital, MapPin, Send, UserCheck } from 'lucide-react';
import { groupLabel } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardHeader, PageHeader } from '../../components/ui/Data.jsx';
import { Alert } from '../../components/ui/Feedback.jsx';
import { BloodGroupPicker, CityInput, Input, RadioCards, Textarea, UseLocationButton } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../lib/api.js';
import { plural } from '../../lib/format.js';

const URGENCY = [
  { value: 'NORMAL', label: 'Planned', description: 'Needed within a few days, e.g. scheduled surgery.' },
  { value: 'URGENT', label: 'Urgent', description: 'Needed within about 24 hours.' },
  { value: 'CRITICAL', label: 'Critical', description: 'Life-threatening. Needed immediately.' },
];

export default function NewRequest() {
  const { user } = useAuth();
  const meta = useMeta();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({
    patientName: '', bloodGroup: params.get('bloodGroup') || '', units: '1', urgency: ['NORMAL', 'URGENT', 'CRITICAL'].includes(params.get('urgency')) ? params.get('urgency') : 'URGENT',
    hospitalName: params.get('hospitalName') || '', hospitalAddress: '', city: params.get('city') || '', latitude: null, longitude: null,
    contactName: user.name, contactPhone: user.phone || '', neededBy: '', notes: '',
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const compatible = meta.receivesFrom[form.bloodGroup];

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      const body = { ...form, units: Number(form.units), neededBy: form.neededBy ? new Date(form.neededBy).toISOString() : undefined, latitude: form.latitude ?? null, longitude: form.longitude ?? null };
      const res = await api.post('/recipient/requests', body);
      toast.success(res.matchedCount ? `Request sent. ${plural(res.matchedCount, 'compatible donor')} nearby ${res.matchedCount === 1 ? 'was' : 'were'} notified.` : 'Request created. No verified donors matched yet – try searching for donors directly.');
      navigate(`/recipient/requests/${res.request.id}`);
    } catch (err) {
      setErrors(err.fieldErrors || {});
      toast.error(err.message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="New blood request" description="Compatible, verified donors near the hospital are notified as soon as you submit." />
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={submit} className="space-y-6 lg:col-span-2" noValidate>
          <Alert tone="info" className="!mt-0">If the patient is in immediate danger, call your local emergency number or go to the nearest hospital blood bank first.</Alert>

          <Card>
            <CardHeader title="Patient" />
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Patient name" value={form.patientName} onChange={set('patientName')} error={errors.patientName} required />
                <Input label="Units of blood needed" type="number" min="1" max="10" value={form.units} onChange={set('units')} error={errors.units} required />
              </div>
              <BloodGroupPicker label="Patient’s blood group" value={form.bloodGroup} onChange={(bloodGroup) => setForm({ ...form, bloodGroup })} error={errors.bloodGroup} required />
              <RadioCards label="How urgent is it?" options={URGENCY} value={form.urgency} onChange={(urgency) => setForm({ ...form, urgency })} error={errors.urgency} />
              <Input label="Needed by (optional)" type="datetime-local" value={form.neededBy} onChange={set('neededBy')} error={errors.neededBy} hint="The request expires automatically after this time." />
            </div>
          </Card>

          <Card>
            <CardHeader title="Hospital" />
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Hospital name" icon={Hospital} value={form.hospitalName} onChange={set('hospitalName')} error={errors.hospitalName} required />
                <CityInput value={form.city} onChange={(city) => setForm((f) => ({ ...f, city }))} error={errors.city} required />
              </div>
              <Input label="Hospital address or ward (optional)" value={form.hospitalAddress} onChange={set('hospitalAddress')} error={errors.hospitalAddress} hint="Shared with donors only after they accept." />
              <div className="flex flex-wrap items-center gap-3 rounded-xl bg-stone-50 p-3.5">
                <MapPin className="size-5 shrink-0 text-stone-500" aria-hidden />
                <p className="min-w-0 flex-1 text-sm text-stone-600">{form.latitude != null ? 'Hospital location set (rounded to about 1 km).' : 'Donors are matched by city. Add your location for more accurate distances.'}</p>
                <UseLocationButton label="Use my location" located={form.latitude != null} onLocated={(loc) => setForm((f) => ({ ...f, ...loc }))} />
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader title="Contact" description="Donors who accept your request see these details so they can reach you." />
            <div className="space-y-5 p-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Input label="Contact person" value={form.contactName} onChange={set('contactName')} error={errors.contactName} required />
                <Input label="Contact phone" type="tel" value={form.contactPhone} onChange={set('contactPhone')} error={errors.contactPhone} required />
              </div>
              <Textarea label="Anything donors should know? (optional)" rows={3} maxLength={500} value={form.notes} onChange={set('notes')} error={errors.notes} hint="For example the department, ward or the best time to come." />
            </div>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" size="lg" icon={Send} loading={saving}>Submit request</Button>
          </div>
        </form>

        <aside className="space-y-6 lg:self-start">
          <Card className="p-5">
            <p className="font-display text-[17px] font-semibold text-stone-900">What happens next</p>
            <ol className="mt-3 space-y-3.5 text-sm text-stone-600">
              <li className="flex gap-3"><BellRing className="mt-0.5 size-[18px] shrink-0 text-brand-600" />Verified donors with a compatible group, within their travel radius, are notified.</li>
              <li className="flex gap-3"><UserCheck className="mt-0.5 size-[18px] shrink-0 text-brand-600" />Donors accept or decline. You see who accepted, and their phone number only if they agree to share it.</li>
              <li className="flex gap-3"><Hospital className="mt-0.5 size-[18px] shrink-0 text-brand-600" />Confirm each donation to complete the request.</li>
            </ol>
          </Card>
          <Card className="p-5">
            <p className="font-display text-[17px] font-semibold text-stone-900">Who can donate</p>
            {compatible ? (
              <>
                <p className="mt-2 text-sm text-stone-600">Donors with these groups can give red blood cells to a <strong className="font-semibold text-stone-900">{groupLabel(form.bloodGroup)}</strong> patient:</p>
                <div className="mt-3 flex flex-wrap gap-2">{compatible.map((g) => <span key={g} className="rounded-md border border-brand-100 bg-brand-50 px-2.5 py-1 font-display text-sm font-bold text-brand-700">{groupLabel(g)}</span>)}</div>
              </>
            ) : (
              <p className="mt-2 text-sm text-stone-500">Choose a blood group to see compatible donor groups.</p>
            )}
            <p className="mt-4 text-xs leading-relaxed text-stone-500">{meta.disclaimer}</p>
          </Card>
        </aside>
      </div>
    </>
  );
}
