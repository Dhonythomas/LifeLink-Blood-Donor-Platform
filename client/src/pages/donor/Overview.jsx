import { Link } from 'react-router-dom';
import { CalendarCheck, Droplets, HandHeart, HeartHandshake, Hourglass, MapPin, ShieldAlert, ShieldCheck } from 'lucide-react';
import { BloodDrop, UrgencyBadge } from '../../components/blood.jsx';
import { ChartCard, SERIES, ColumnChart } from '../../components/charts/Charts.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card, CardHeader, PageHeader, StatCard } from '../../components/ui/Data.jsx';
import { Alert, EmptyState, ErrorState, PageLoader } from '../../components/ui/Feedback.jsx';
import { Switch } from '../../components/ui/Form.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { api } from '../../lib/api.js';
import { distanceLabel, formatDate, timeAgo, timeUntil } from '../../lib/format.js';

export default function DonorOverview() {
  const { user } = useAuth();
  const toast = useToast();
  const { data, error, refetch, setData } = useFetch('/donor/dashboard');

  if (error && !data) return <ErrorState error={error} onRetry={refetch} />;
  if (!data) return <PageLoader />;
  const { profile, stats, monthly, recentRequests } = data;
  const { eligibility } = profile;

  const toggleAvailability = async (next) => {
    setData((d) => ({ ...d, profile: { ...d.profile, isAvailable: next } }));
    try {
      await api.patch('/donor/availability', { isAvailable: next });
      toast.success(next ? 'You are now available for requests.' : 'You are paused – no new requests will be sent.');
    } catch (e) {
      setData((d) => ({ ...d, profile: { ...d.profile, isAvailable: !next } }));
      toast.error(e.message);
    }
  };

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]}`} description="Here is where you stand and who may need your help." />

      {profile.verificationStatus === 'PENDING' && (
        <Alert tone="warning" title="Your profile is waiting for verification" className="mb-6" action={<Button as={Link} to="/donor/profile" variant="secondary" size="sm">Review profile</Button>}>
          An administrator checks every donor before they can receive or accept requests. This usually takes a day.
        </Alert>
      )}
      {profile.verificationStatus === 'REJECTED' && (
        <Alert tone="danger" title="Your profile needs changes" className="mb-6" action={<Button as={Link} to="/donor/profile" size="sm">Update profile</Button>}>
          {profile.verificationNote || 'Please review your details and save them again to be reviewed.'}
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Donations" value={stats.totalDonations} icon={Droplets} hint={stats.lastDonationDate ? `Last on ${formatDate(stats.lastDonationDate)}` : 'No donation recorded yet'} />
        <StatCard label="People helped (estimate)" value={`Up to ${stats.livesImpacted}`} icon={HandHeart} tone="success" hint="Based on up to 3 patients per donation" />
        <StatCard label="Requests for you" value={stats.pendingRequests} icon={HeartHandshake} tone="warning" to="/donor/requests" hint="Waiting for your answer" />
        <StatCard label="Accepted, in progress" value={stats.activeCommitments} icon={CalendarCheck} tone="neutral" to="/donor/requests" hint="Requests you said yes to" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Requests waiting for you" action={<Link to="/donor/requests" className="text-sm font-semibold text-brand-700 hover:underline">See all</Link>} />
            {recentRequests.length === 0 ? (
              <EmptyState className="m-5 border-0 bg-stone-50" icon={HeartHandshake} title="No requests right now" description={profile.verificationStatus === 'VERIFIED' ? 'When a compatible patient is near you, the request appears here and you are notified.' : 'Once your profile is verified, matching requests will appear here.'} />
            ) : (
              <ul className="divide-y divide-stone-100">
                {recentRequests.map((r) => (
                  <li key={r.matchId}>
                    <Link to="/donor/requests" className="flex items-center gap-4 px-5 py-4 transition-colors hover:bg-stone-50">
                      <BloodDrop group={r.request.bloodGroup} size={38} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-stone-900">{r.request.units} unit{r.request.units > 1 ? 's' : ''} needed at {r.request.hospitalName}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-[13px] text-stone-500">
                          <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{r.request.city}{r.distanceBand ? `, ${distanceLabel(r.distanceBand).toLowerCase()}` : ''}</span>
                          <span>{timeAgo(r.receivedAt)}</span>
                          {r.request.neededBy && <span>Needed {timeUntil(r.request.neededBy)}</span>}
                        </p>
                      </div>
                      <UrgencyBadge urgency={r.request.urgency} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <ChartCard title="Your donations by month" description="Last 12 months" table={{ headers: ['Month', 'Donations'], rows: monthly.map((m) => [m.label, m.donations]) }}>
            {stats.totalDonations === 0 ? (
              <p className="grid h-[240px] place-items-center text-sm text-stone-500">Donations you record will appear here.</p>
            ) : (
              <ColumnChart data={monthly} series={[{ key: 'donations', label: 'Donations', color: SERIES[0] }]} height={240} />
            )}
          </ChartCard>
        </div>

        <div className="space-y-6">
          <Card className="p-5">
            <Switch
              label={profile.isAvailable ? 'Available to donate' : 'Paused'}
              description={profile.isAvailable ? 'Compatible nearby requests are sent to you.' : 'You will not receive new requests.'}
              checked={profile.isAvailable}
              onChange={toggleAvailability}
              disabled={profile.verificationStatus === 'REJECTED'}
            />
          </Card>

          <Card className="p-5">
            <div className="flex items-start gap-3">
              <span className={`grid size-9 shrink-0 place-items-center rounded-[10px] ${eligibility.eligible ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                {eligibility.eligible ? <ShieldCheck className="size-[18px]" /> : <Hourglass className="size-[18px]" />}
              </span>
              <div>
                <p className="font-semibold text-stone-900">{eligibility.eligible ? 'You can donate now' : 'Resting period'}</p>
                {eligibility.eligible ? (
                  <p className="mt-0.5 text-sm text-stone-500">Based on your age, weight and last donation. The blood bank does a final health screening.</p>
                ) : (
                  <>
                    <p className="mt-0.5 text-sm text-stone-500">{eligibility.reasons[0]}</p>
                    {eligibility.nextEligibleDate && <p className="mt-2 text-sm font-medium text-stone-800">Next eligible: {formatDate(eligibility.nextEligibleDate)}</p>}
                  </>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-5">
            <div className="flex items-start gap-3">
              <span className={`grid size-9 shrink-0 place-items-center rounded-[10px] ${profile.verificationStatus === 'VERIFIED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                {profile.verificationStatus === 'VERIFIED' ? <ShieldCheck className="size-[18px]" /> : <ShieldAlert className="size-[18px]" />}
              </span>
              <div>
                <p className="font-semibold text-stone-900">{profile.verificationStatus === 'VERIFIED' ? 'Verified donor' : profile.verificationStatus === 'PENDING' ? 'Verification pending' : 'Verification rejected'}</p>
                <p className="mt-0.5 text-sm text-stone-500">{profile.bloodGroup} · {profile.city}{profile.area ? `, ${profile.area}` : ''} · within {profile.travelRadiusKm} km</p>
                <Link to="/donor/profile" className="mt-2 inline-block text-sm font-semibold text-brand-700 hover:underline">Edit profile</Link>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
