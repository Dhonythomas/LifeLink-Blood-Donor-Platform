import { useState } from 'react';
import { Ban, Mail, Phone, Search, Trash2, UserCheck } from 'lucide-react';
import { BloodBadge, StatusBadge } from '../../components/blood.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Avatar, Badge, DataTable, DetailList, PageHeader, Pagination } from '../../components/ui/Data.jsx';
import { EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import { Input, Select } from '../../components/ui/Form.jsx';
import { ConfirmDialog, Modal } from '../../components/ui/Modal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { formatDate, formatDateTime, humanize, timeAgo } from '../../lib/format.js';

const ROLES = [{ value: '', label: 'All roles' }, { value: 'DONOR', label: 'Donors' }, { value: 'RECIPIENT', label: 'Recipients' }, { value: 'ADMIN', label: 'Administrators' }];
const STATUSES = [{ value: '', label: 'Any status' }, { value: 'ACTIVE', label: 'Active' }, { value: 'SUSPENDED', label: 'Suspended' }];
const roleTone = { DONOR: 'brand', RECIPIENT: 'info', ADMIN: 'neutral' };

export default function AdminUsers() {
  const [filters, setFilters] = useState({ q: '', role: '', status: '' });
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState(null);
  const q = useDebounce(filters.q);
  const { data, error, loading, refetch } = useFetch('/admin/users', { ...filters, q, page, pageSize: 10 });
  const update = (patch) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };

  const columns = [
    {
      key: 'name', header: 'User',
      render: (u) => (
        <div className="flex items-center gap-3">
          <Avatar name={u.name} size="sm" />
          <div className="min-w-0"><p className="truncate font-semibold text-stone-900">{u.name}</p><p className="truncate text-[13px] text-stone-500">{u.email}</p></div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (u) => <Badge tone={roleTone[u.role]}>{humanize(u.role)}</Badge> },
    {
      key: 'details', header: 'Details',
      render: (u) => u.donorProfile
        ? <div className="flex items-center gap-2"><BloodBadge group={u.donorProfile.bloodGroup} /><span className="text-[13px] text-stone-500">{u.donorProfile.city}</span></div>
        : u.role === 'RECIPIENT' ? <span className="text-[13px] text-stone-500">{u.requestCount} request{u.requestCount === 1 ? '' : 's'}</span> : '—',
    },
    { key: 'status', header: 'Status', render: (u) => <StatusBadge status={u.status} /> },
    { key: 'createdAt', header: 'Joined', render: (u) => <span className="whitespace-nowrap text-[13px] text-stone-500">{formatDate(u.createdAt)}</span> },
  ];

  return (
    <>
      <PageHeader title="Users" description="Search, review and manage every account on the platform." />
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_180px_180px]">
        <Input icon={Search} aria-label="Search users" placeholder="Search by name, email or phone" value={filters.q} onChange={(e) => update({ q: e.target.value })} />
        <Select aria-label="Role" value={filters.role} onChange={(e) => update({ role: e.target.value })} options={ROLES} />
        <Select aria-label="Status" value={filters.status} onChange={(e) => update({ status: e.target.value })} options={STATUSES} />
      </div>

      {error && !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={data?.data}
            loading={loading}
            onRowClick={(u) => setOpenId(u.id)}
            empty={<EmptyState icon={Search} title="No users found" description="Try a different search or clear the filters." action={<Button variant="secondary" onClick={() => update({ q: '', role: '', status: '' })}>Clear filters</Button>} />}
          />
          {data && <Pagination meta={data.meta} onPage={setPage} />}
        </>
      )}

      <UserModal id={openId} onClose={() => setOpenId(null)} onChanged={refetch} />
    </>
  );
}

function UserModal({ id, onClose, onChanged }) {
  const { user: me } = useAuth();
  const toast = useToast();
  const { data, error, refetch } = useFetch(`/admin/users/${id}`, undefined, { enabled: Boolean(id) });
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const u = data?.user?.id === id ? data.user : null;
  const protectedUser = u && (u.role === 'ADMIN' || u.id === me.id);

  const act = async (fn, message) => {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
      setConfirm(null);
      onChanged();
      if (confirm === 'delete') onClose(); else refetch();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        open={Boolean(id)}
        onClose={onClose}
        size="lg"
        title={u?.name ?? 'User'}
        description={u ? `${humanize(u.role)} · joined ${formatDate(u.createdAt)}` : undefined}
        footer={u && !protectedUser && (
          <>
            <Button variant="danger" icon={Trash2} onClick={() => setConfirm('delete')}>Delete account</Button>
            {u.status === 'ACTIVE'
              ? <Button variant="dangerSolid" icon={Ban} onClick={() => setConfirm('suspend')}>Suspend</Button>
              : <Button icon={UserCheck} onClick={() => act(() => api.patch(`/admin/users/${u.id}/status`, { status: 'ACTIVE' }), 'Account reactivated.')} loading={busy}>Reactivate</Button>}
          </>
        )}
      >
        {error && !u ? <ErrorState error={error} /> : !u ? <PageLoader /> : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2"><StatusBadge status={u.status} /><Badge>{humanize(u.role)}</Badge></div>
            <DetailList items={[
              ['Email', <span className="inline-flex items-center gap-1.5"><Mail className="size-3.5 text-stone-400" aria-hidden />{u.email}</span>],
              ['Phone', u.phone ? <span className="inline-flex items-center gap-1.5"><Phone className="size-3.5 text-stone-400" aria-hidden />{u.phone}</span> : null],
              ['Last signed in', u.lastLoginAt ? `${formatDateTime(u.lastLoginAt)} (${timeAgo(u.lastLoginAt)})` : 'Never'],
              protectedUser ? ['Note', u.id === me.id ? 'This is your account.' : 'Administrator accounts are protected.'] : null,
            ]} />

            {u.donorProfile && (
              <section>
                <h3 className="mb-2 font-display text-base font-semibold text-stone-900">Donor profile</h3>
                <DetailList items={[
                  ['Blood group', u.donorProfile.bloodGroup],
                  ['Location', `${u.donorProfile.area ? `${u.donorProfile.area}, ` : ''}${u.donorProfile.city}`],
                  ['Verification', <StatusBadge status={u.donorProfile.verificationStatus} />],
                  ['Available', u.donorProfile.isAvailable ? 'Yes' : 'No'],
                  ['Weight', u.donorProfile.weightKg ? `${u.donorProfile.weightKg} kg` : null],
                  ['Last donation', formatDate(u.donorProfile.lastDonationDate)],
                  ['Eligible to donate', u.donorProfile.eligibility?.eligible ? 'Yes' : u.donorProfile.eligibility?.reasons?.[0] || 'Not yet'],
                  ['Donations recorded', u.donations.length ? `${u.donations.length}${u.donations.length === 10 ? '+' : ''}` : '0'],
                ]} />
              </section>
            )}

            {u.requests.length > 0 && (
              <section>
                <h3 className="mb-2 font-display text-base font-semibold text-stone-900">Recent requests</h3>
                <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                  {u.requests.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-2 px-3.5 py-2.5 text-sm">
                      <BloodBadge group={r.bloodGroup} /><span className="font-medium text-stone-900">{r.code}</span>
                      <span className="text-stone-500">{r.hospitalName}</span>
                      <span className="ml-auto"><StatusBadge status={r.status} /></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {u.complaintsAgainst.length > 0 && (
              <section>
                <h3 className="mb-2 font-display text-base font-semibold text-stone-900">Complaints against this user</h3>
                <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                  {u.complaintsAgainst.map((c) => (
                    <li key={c.id} className="flex items-center gap-2 px-3.5 py-2.5 text-sm"><span className="min-w-0 flex-1 truncate text-stone-800">{c.subject}</span><StatusBadge status={c.status} /></li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <h3 className="mb-2 font-display text-base font-semibold text-stone-900">Recent activity</h3>
              {u.activities.length === 0 ? <p className="text-sm text-stone-500">No activity recorded.</p> : (
                <ul className="space-y-1.5 text-sm">
                  {u.activities.map((a) => <li key={a.id} className="flex gap-2"><span className="w-24 shrink-0 text-[13px] text-stone-500">{timeAgo(a.createdAt)}</span><span className="text-stone-700">{humanize(a.action)}{a.detail ? ` · ${a.detail}` : ''}</span></li>)}
                </ul>
              )}
            </section>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirm === 'suspend'}
        onClose={() => setConfirm(null)}
        loading={busy}
        tone="danger"
        title={`Suspend ${u?.name ?? 'this user'}?`}
        message="They will be signed out and unable to use LifeLink. Donors are also removed from search results. You can reactivate the account at any time."
        confirmLabel="Suspend account"
        onConfirm={() => act(() => api.patch(`/admin/users/${u.id}/status`, { status: 'SUSPENDED' }), 'Account suspended.')}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        loading={busy}
        tone="danger"
        title={`Delete ${u?.name ?? 'this user'} permanently?`}
        message="Their profile, requests, donation history and notifications are removed. This cannot be undone. Consider suspending the account instead."
        confirmLabel="Delete permanently"
        onConfirm={() => act(() => api.del(`/admin/users/${u.id}`), 'Account deleted.')}
      />
    </>
  );
}
