import { Link } from 'react-router-dom';
import { Calendar, ChevronRight, MapPin, Users } from 'lucide-react';
import { cn, plural, timeAgo, timeUntil } from '../lib/format.js';
import { BloodDrop, StatusBadge, UrgencyBadge } from './blood.jsx';
import { Card } from './ui/Data.jsx';

/** Compact 4-segment progress bar. */
export function MiniProgress({ stage, status }) {
  const closed = ['CANCELLED', 'EXPIRED'].includes(status);
  return (
    <div className="flex gap-1" role="img" aria-label={`Progress: step ${stage + 1} of 4`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={cn('h-1.5 w-8 rounded-full', closed ? 'bg-stone-200' : i <= stage ? 'bg-brand-600' : 'bg-stone-200')} />
      ))}
    </div>
  );
}

/** A recipient's request in a list. */
export function RequestRow({ request: r, className }) {
  const c = r.matchCounts;
  return (
    <Link to={`/recipient/requests/${r.id}`} className="block">
      <Card className={cn('flex items-center gap-4 p-4 transition-colors hover:border-stone-300 hover:bg-stone-50/60 sm:p-5', className)}>
        <BloodDrop group={r.bloodGroup} size={42} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate font-semibold text-stone-900">{plural(r.units, 'unit')} for {r.patientName}</p>
            <UrgencyBadge urgency={r.urgency} />
            <StatusBadge status={r.status} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[13px] text-stone-500">
            <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{r.hospitalName}, {r.city}</span>
            {r.neededBy && ['OPEN', 'IN_PROGRESS'].includes(r.status) && <span className="inline-flex items-center gap-1"><Calendar className="size-3.5" />Needed {timeUntil(r.neededBy)}</span>}
            <span>{r.code} · {timeAgo(r.createdAt)}</span>
          </p>
        </div>
        <div className="hidden shrink-0 flex-col items-end gap-2 sm:flex">
          <MiniProgress stage={r.stage} status={r.status} />
          <p className="inline-flex items-center gap-1.5 text-[13px] text-stone-500"><Users className="size-3.5" />{c.total} notified · {c.accepted + c.completed} accepted</p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-stone-300" aria-hidden />
      </Card>
    </Link>
  );
}
