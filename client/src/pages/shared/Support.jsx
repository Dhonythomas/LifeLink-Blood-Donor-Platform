import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LifeBuoy, Send } from 'lucide-react';
import { StatusBadge } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardHeader, PageHeader } from '../../components/ui/Data.jsx';
import { Alert, EmptyState, ListSkeleton } from '../../components/ui/Feedback.jsx';
import { Input, Select, Textarea } from '../../components/ui/Form.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { formatDate, humanize } from '../../lib/format.js';

const CATEGORIES = [
  ['MISUSE', 'Misuse of the platform'],
  ['FAKE_REQUEST', 'Fake or misleading request'],
  ['FAKE_PROFILE', 'Fake or duplicate profile'],
  ['HARASSMENT', 'Harassment or unwanted contact'],
  ['PRIVACY', 'Privacy concern'],
  ['OTHER', 'Something else'],
];

/** Complaint form + history. Report buttons elsewhere link here with ?requestId= or ?donorId=. */
export default function Support() {
  const [params] = useSearchParams();
  const requestId = params.get('requestId') || '';
  const donorId = params.get('donorId') || '';
  const toast = useToast();
  const { data, loading, refetch } = useFetch('/complaints/mine');

  const [form, setForm] = useState({ category: params.get('category') || (donorId ? 'FAKE_PROFILE' : requestId ? 'FAKE_REQUEST' : 'OTHER'), subject: params.get('subject') || '', description: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      await api.post('/complaints', { ...form, requestId: requestId || undefined, donorId: donorId || undefined });
      toast.success('Thank you. Your report was sent to the LifeLink team.');
      setForm((f) => ({ ...f, subject: '', description: '' }));
      refetch();
    } catch (err) {
      setErrors(err.fieldErrors || {});
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Support and reports" description="Tell us about a problem, a suspicious request or profile, or a privacy concern. An administrator reviews every report." />
      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2 lg:self-start">
          <CardHeader title="Send a report" />
          <form onSubmit={submit} className="space-y-4 p-5" noValidate>
            {(requestId || donorId) && (
              <Alert tone="info">This report will be linked to the {donorId ? 'donor profile' : 'blood request'} you selected.</Alert>
            )}
            <Select label="What is this about?" value={form.category} onChange={set('category')} options={CATEGORIES.map(([value, label]) => ({ value, label }))} error={errors.category} />
            <Input label="Subject" value={form.subject} onChange={set('subject')} error={errors.subject} placeholder="A short summary" maxLength={120} required />
            <Textarea label="What happened?" rows={5} value={form.description} onChange={set('description')} error={errors.description} hint="Include dates, request codes or names if you can. Never share passwords." maxLength={1500} required />
            <Button type="submit" loading={saving} icon={Send} className="w-full">Send report</Button>
          </form>
        </Card>

        <div className="lg:col-span-3">
          <h2 className="mb-3 font-display text-lg font-semibold text-stone-900">Your reports</h2>
          {loading && !data ? (
            <ListSkeleton rows={2} />
          ) : data.data.length === 0 ? (
            <EmptyState icon={LifeBuoy} title="You have not sent any reports" description="If something looks wrong, use the form and we will look into it." />
          ) : (
            <ul className="space-y-3">
              {data.data.map((c) => (
                <li key={c.id}>
                  <Card className="p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900">{c.subject}</p>
                        <p className="text-[13px] text-stone-500">{humanize(c.category)} · {formatDate(c.createdAt)}{c.request?.code && ` · ${c.request.code}`}</p>
                      </div>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-stone-600">{c.description}</p>
                    {c.adminResponse && (
                      <div className="mt-3 rounded-xl bg-stone-50 p-3.5 text-sm">
                        <p className="font-semibold text-stone-800">Response from the team</p>
                        <p className="mt-0.5 leading-relaxed text-stone-600">{c.adminResponse}</p>
                      </div>
                    )}
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
