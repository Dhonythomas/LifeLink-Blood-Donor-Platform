import { CircleAlert, Info, LoaderCircle, TriangleAlert, CircleCheck } from 'lucide-react';
import { cn } from '../../lib/format.js';
import { Button } from './Button.jsx';

export const Spinner = ({ className }) => <LoaderCircle className={cn('size-5 animate-spin text-brand-600', className)} aria-label="Loading" />;

export const Skeleton = ({ className }) => <div className={cn('animate-pulse rounded-lg bg-stone-200/70', className)} aria-hidden />;

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="grid min-h-[40vh] place-items-center" role="status">
      <div className="flex items-center gap-3 text-stone-500">
        <Spinner />
        <span className="text-sm">{label}</span>
      </div>
    </div>
  );
}

/** Skeleton blocks shaped like a list of cards, used while data loads. */
export function ListSkeleton({ rows = 3, className }) {
  return (
    <div className={cn('space-y-3', className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-24 w-full rounded-2xl" />)}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center', className)}>
      {Icon && (
        <span className="mb-4 grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600">
          <Icon className="size-6" aria-hidden />
        </span>
      )}
      <h3 className="font-display text-lg font-semibold text-stone-900">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm leading-relaxed text-stone-500">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }) {
  return (
    <div className={cn('flex flex-col items-center rounded-2xl border border-brand-200 bg-brand-50/60 px-6 py-10 text-center', className)} role="alert">
      <CircleAlert className="mb-3 size-8 text-brand-600" aria-hidden />
      <h3 className="font-display text-lg font-semibold text-stone-900">We could not load this</h3>
      <p className="mt-1 max-w-md text-sm text-stone-600">{error?.message || 'Something went wrong.'}</p>
      {onRetry && <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

const ALERT_TONES = {
  info: { box: 'border-sky-200 bg-sky-50 text-sky-900', icon: Info, iconColor: 'text-sky-600' },
  warning: { box: 'border-amber-200 bg-amber-50 text-amber-950', icon: TriangleAlert, iconColor: 'text-amber-600' },
  danger: { box: 'border-brand-200 bg-brand-50 text-brand-900', icon: CircleAlert, iconColor: 'text-brand-600' },
  success: { box: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: CircleCheck, iconColor: 'text-emerald-600' },
};

export function Alert({ tone = 'info', title, children, action, className }) {
  const t = ALERT_TONES[tone];
  const Icon = t.icon;
  return (
    <div role={tone === 'danger' ? 'alert' : 'note'} className={cn('flex gap-3 rounded-xl border p-3.5 text-sm', t.box, className)}>
      <Icon className={cn('mt-0.5 size-[18px] shrink-0', t.iconColor)} aria-hidden />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn('leading-relaxed', title && 'mt-0.5 opacity-90')}>{children}</div>}
      </div>
      {action}
    </div>
  );
}
