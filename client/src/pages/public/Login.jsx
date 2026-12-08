import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { LogIn, Mail } from 'lucide-react';
import { Button } from '../../components/ui/Button.jsx';
import { Alert } from '../../components/ui/Feedback.jsx';
import { Input } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { homeFor } from '../../lib/format.js';
import { AuthShell } from './AuthShell.jsx';

// Quick-fill buttons for the demo. Hide them in production with VITE_SHOW_DEMO_LOGINS=false.
const SHOW_DEMO = import.meta.env.VITE_SHOW_DEMO_LOGINS !== 'false';
const DEMO = [
  { label: 'Donor', email: 'donor@lifelink.test', password: 'Donor@12345' },
  { label: 'Recipient', email: 'recipient@lifelink.test', password: 'Recipient@12345' },
  { label: 'Administrator', email: 'admin@lifelink.test', password: 'Admin@12345' },
];

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setFormError('');
    try {
      const user = await login(form.email, form.password);
      const from = location.state?.from || params.get('next');
      const home = homeFor(user.role);
      navigate(from && from.startsWith(home) ? from : home, { replace: true });
    } catch (err) {
      if (err.fieldErrors && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(err.message);
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to respond to requests or track your own.">
      <form onSubmit={submit} className="space-y-5" noValidate>
        {formError && <Alert tone="danger">{formError}</Alert>}
        <Input label="Email" type="email" icon={Mail} autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} required />
        <Input label="Password" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errors.password} required />
        <Button type="submit" size="lg" icon={LogIn} loading={busy} className="w-full">Sign in</Button>
      </form>

      <p className="mt-6 text-center text-sm text-stone-600">
        New to LifeLink? <Link to={`/register${params.get('next') ? `?role=recipient&next=${encodeURIComponent(params.get('next'))}` : ''}`} className="font-semibold text-brand-700 hover:underline">Create an account</Link>
      </p>

      {SHOW_DEMO && (
        <div className="mt-8 rounded-2xl border border-dashed border-stone-300 bg-white p-4">
          <p className="text-sm font-semibold text-stone-900">Demo accounts</p>
          <p className="mt-0.5 text-[13px] text-stone-500">Fills in sample credentials from the seed data. Click Sign in afterwards.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEMO.map((d) => (
              <Button key={d.label} variant="secondary" size="sm" onClick={() => { setForm({ email: d.email, password: d.password }); setErrors({}); setFormError(''); }}>{d.label}</Button>
            ))}
          </div>
        </div>
      )}
    </AuthShell>
  );
}
