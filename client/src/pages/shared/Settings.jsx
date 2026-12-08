import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, LogOut, Save, ShieldCheck } from 'lucide-react';
import { Badge, Card, CardHeader, PageHeader } from '../../components/ui/Data.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api } from '../../lib/api.js';
import { formatDate, humanize } from '../../lib/format.js';

const PRIVACY = {
  DONOR: [
    'Recipients only see your first name, last initial, blood group, city and neighbourhood. Never your street address.',
    'Your location is stored to roughly 1 km and shown to others only as a distance range such as “within 10 km”.',
    'Your phone number is revealed to a recipient only when you tick “Share my phone number” while accepting, and you can withdraw that at any time.',
  ],
  RECIPIENT: [
    'Your phone number is only shown to donors who have accepted one of your requests, so they can reach you.',
    'Donors’ phone numbers are never shown unless the donor agrees to share them.',
    'You can cancel a request at any time and donors are told it is closed.',
  ],
  ADMIN: [
    'Administrator actions such as verification, suspensions and complaint decisions are recorded in the activity log.',
    'Use the least access you need and never share your credentials.',
  ],
};

export default function Settings() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [account, setAccount] = useState({ name: user.name, phone: user.phone || '' });
  const [accountErrors, setAccountErrors] = useState({});
  const [savingAccount, setSavingAccount] = useState(false);

  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [savingPw, setSavingPw] = useState(false);

  const saveAccount = async (e) => {
    e.preventDefault();
    setSavingAccount(true);
    setAccountErrors({});
    try {
      const { user: updated } = await api.patch('/auth/account', account);
      setUser(updated);
      toast.success('Account details saved.');
    } catch (err) {
      setAccountErrors(err.fieldErrors || {});
      toast.error(err.message);
    } finally {
      setSavingAccount(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setSavingPw(true);
    setPwErrors({});
    try {
      await api.post('/auth/change-password', pw);
      setPw({ currentPassword: '', newPassword: '' });
      toast.success('Password changed.');
    } catch (err) {
      setPwErrors(err.fieldErrors || {});
      toast.error(err.message);
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <>
      <PageHeader title="Settings" description="Manage your account details, password and privacy." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Account" action={<Badge tone="neutral">{humanize(user.role)}</Badge>} />
          <form onSubmit={saveAccount} className="space-y-4 p-5" noValidate>
            <Input label="Full name" value={account.name} onChange={(e) => setAccount({ ...account, name: e.target.value })} error={accountErrors.name} required />
            <Input label="Email" value={user.email} disabled hint="Your email is your sign-in name and cannot be changed here." />
            <Input label="Phone number" type="tel" value={account.phone} onChange={(e) => setAccount({ ...account, phone: e.target.value })} error={accountErrors.phone} required />
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] text-stone-500">Member since {formatDate(user.createdAt)}</p>
              <Button type="submit" icon={Save} loading={savingAccount}>Save changes</Button>
            </div>
          </form>
        </Card>

        <Card>
          <CardHeader title="Change password" description="Use at least 8 characters with a letter and a number." />
          <form onSubmit={savePassword} className="space-y-4 p-5" noValidate>
            <Input label="Current password" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} error={pwErrors.currentPassword} required />
            <Input label="New password" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} error={pwErrors.newPassword} required />
            <Button type="submit" icon={KeyRound} loading={savingPw} disabled={!pw.currentPassword || !pw.newPassword}>Update password</Button>
          </form>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="How your information is protected" />
          <ul className="space-y-3 p-5">
            {PRIVACY[user.role].map((line) => (
              <li key={line} className="flex gap-3 text-sm leading-relaxed text-stone-700">
                <ShieldCheck className="mt-0.5 size-[18px] shrink-0 text-emerald-600" aria-hidden />
                {line}
              </li>
            ))}
          </ul>
          <div className="border-t border-stone-100 px-5 py-4">
            <Button variant="secondary" icon={LogOut} onClick={async () => { await logout(); navigate('/login'); }}>Sign out</Button>
          </div>
        </Card>
      </div>
    </>
  );
}
