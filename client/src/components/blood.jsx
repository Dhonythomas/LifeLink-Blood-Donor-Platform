import { Check } from 'lucide-react';
import { cn, formatDate, plural } from '../lib/format.js';
import { Badge } from './ui/Data.jsx';

/** "O-" -> "O−" (a real minus sign reads better next to a "+"). */
export const groupLabel = (g) => (g ? g.replace(/-$/, '−') : '');

/** Blood-drop shaped badge – the visual signature of the app. */
export function BloodDrop({ group, size = 44, tone = 'solid', className }) {
  const solid = tone === 'solid';
  return (
    <svg width={size} height={size * 1.22} viewBox="0 0 48 58" role="img" aria-label={`Blood group ${group}`} className={cn('shrink-0', className)}>
      <path
        d="M24 2.5C22.2 2.5 5 23 5 36.5a19 19 0 0 0 38 0C43 23 25.8 2.5 24 2.5Z"
        fill={solid ? '#c8102e' : '#fff1f2'}
        stroke={solid ? '#c8102e' : '#ffc8ce'}
        strokeWidth="1.5"
      />
      <text
        x="24"
        y={group?.length > 2 ? 42 : 43}
        textAnchor="middle"
        fontFamily="var(--font-display)"
        fontWeight="700"
        fontSize={group?.length > 2 ? 15 : 18}
        fill={solid ? '#fff' : '#a50c26'}
      >
        {groupLabel(group)}
      </text>
    </svg>
  );
}

export const BloodBadge = ({ group, className }) => (
  <span className={cn('inline-flex min-w-9 items-center justify-center rounded-md border border-brand-100 bg-brand-50 px-2 py-0.5 font-display text-sm font-bold text-brand-700', className)}>
    {groupLabel(group)}
  </span>
);

const STATUS = {
  OPEN: ['info', 'Open'],
  IN_PROGRESS: ['warning', 'In progress'],
  FULFILLED: ['success', 'Fulfilled'],
  CANCELLED: ['neutral', 'Cancelled'],
  EXPIRED: ['neutral', 'Expired'],
  PENDING: ['warning', 'Pending'],
  ACCEPTED: ['success', 'Accepted'],
  DECLINED: ['neutral', 'Declined'],
  COMPLETED: ['success', 'Donated'],
  VERIFIED: ['success', 'Verified'],
  REJECTED: ['brand', 'Rejected'],
  ACTIVE: ['success', 'Active'],
  SUSPENDED: ['brand', 'Suspended'],
  IN_REVIEW: ['info', 'In review'],
  RESOLVED: ['success', 'Resolved'],
  DISMISSED: ['neutral', 'Dismissed'],
};

export function StatusBadge({ status, labels }) {
  const [tone, label] = STATUS[status] ?? ['neutral', status];
  return <Badge tone={tone} dot>{labels?.[status] ?? label}</Badge>;
}

export function UrgencyBadge({ urgency }) {
  const map = { CRITICAL: ['danger', 'Critical'], URGENT: ['warning', 'Urgent'], NORMAL: ['neutral', 'Normal'] };
  const [tone, label] = map[urgency] ?? ['neutral', urgency];
  return <Badge tone={tone}>{label}</Badge>;
}

const STEPS = ['Submitted', 'Donors notified', 'Donor accepted', 'Fulfilled'];

/** Four-step tracker for a blood request. `stage` is 0-3 (computed by the API). */
export function RequestProgress({ request }) {
  const { stage, status, matchCounts: c = {}, createdAt } = request;
  const closed = ['CANCELLED', 'EXPIRED'].includes(status);
  const details = [
    formatDate(createdAt),
    c.total ? plural(c.total, 'donor') + ' notified' : 'Searching for donors',
    c.accepted + c.completed ? `${c.accepted + c.completed} accepted` : 'Waiting for a response',
    status === 'FULFILLED' ? formatDate(request.fulfilledAt) : 'Not yet',
  ];
  return (
    <ol className="grid grid-cols-2 gap-y-5 sm:grid-cols-4" aria-label="Request progress">
      {STEPS.map((label, i) => {
        const done = !closed && i <= stage;
        const current = !closed && i === stage && status !== 'FULFILLED';
        return (
          <li key={label} className="relative flex gap-3 sm:block">
            {i < STEPS.length - 1 && (
              <span aria-hidden className={cn('absolute left-4 top-8 hidden h-0.5 w-[calc(100%-1.5rem)] translate-x-6 sm:block', !closed && i < stage ? 'bg-brand-600' : 'bg-stone-200')} />
            )}
            <span
              className={cn(
                'relative z-10 grid size-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold',
                done ? 'border-brand-600 bg-brand-600 text-white' : 'border-stone-300 bg-white text-stone-400',
                current && 'ring-4 ring-brand-600/15',
              )}
            >
              {done && !current ? <Check className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <div className="sm:mt-2.5">
              <p className={cn('text-sm font-semibold', done ? 'text-stone-900' : 'text-stone-500')}>{label}</p>
              <p className="text-[13px] text-stone-500">{details[i]}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
