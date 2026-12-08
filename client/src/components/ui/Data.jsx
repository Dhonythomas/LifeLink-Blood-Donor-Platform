import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn, initialsOf } from '../../lib/format.js';
import { Button } from './Button.jsx';
import { EmptyState, Skeleton } from './Feedback.jsx';

export const Card = ({ className, children, as: Comp = 'section', ...props }) => (
  <Comp className={cn('rounded-2xl border border-stone-200 bg-white', className)} {...props}>{children}</Comp>
);

export function CardHeader({ title, description, action, className }) {
  return (
    <div className={cn('flex flex-wrap items-start justify-between gap-3 border-b border-stone-100 px-5 py-4', className)}>
      <div className="min-w-0">
        <h2 className="font-display text-[17px] font-semibold text-stone-900">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-stone-500">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, actions }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-[26px] font-semibold leading-tight text-stone-900 sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-[15px] text-stone-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

const BADGE_TONES = {
  neutral: 'bg-stone-100 text-stone-700 border-stone-200',
  brand: 'bg-brand-50 text-brand-700 border-brand-100',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-100',
  warning: 'bg-amber-50 text-amber-900 border-amber-200',
  info: 'bg-sky-50 text-sky-800 border-sky-100',
  danger: 'bg-brand-600 text-white border-brand-600',
};
export const Badge = ({ tone = 'neutral', dot, className, children }) => (
  <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold', BADGE_TONES[tone], className)}>
    {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
    {children}
  </span>
);

export function StatCard({ label, value, icon: Icon, hint, to, tone = 'brand', loading, className }) {
  const toneIcon = { brand: 'bg-brand-50 text-brand-600', neutral: 'bg-stone-100 text-stone-600', success: 'bg-emerald-50 text-emerald-700', warning: 'bg-amber-50 text-amber-700' }[tone];
  const body = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-stone-500">{label}</p>
        {Icon && <span className={cn('grid size-9 shrink-0 place-items-center rounded-[10px]', toneIcon)}><Icon className="size-[18px]" aria-hidden /></span>}
      </div>
      {loading ? <Skeleton className="mt-3 h-9 w-20" /> : <p className="mt-2 font-display text-[34px] font-semibold leading-none tracking-tight text-stone-900 tabular-nums">{value}</p>}
      {hint && <p className="mt-2 text-[13px] text-stone-500">{hint}</p>}
    </>
  );
  const cls = cn('block rounded-2xl border border-stone-200 bg-white p-5', to && 'transition-colors hover:border-stone-300 hover:bg-stone-50/60', className);
  return to ? <Link to={to} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}

export function Avatar({ name, size = 'md', className }) {
  const sizes = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg' };
  return (
    <span className={cn('inline-grid shrink-0 place-items-center rounded-full bg-stone-200 font-display font-semibold text-stone-700', sizes[size], className)} aria-hidden>
      {initialsOf(name)}
    </span>
  );
}

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div role="tablist" className={cn('scroll-thin -mb-px flex gap-1 overflow-x-auto border-b border-stone-200', className)}>
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className={cn('relative flex shrink-0 items-center gap-2 px-3.5 py-2.5 text-sm font-semibold transition-colors', active ? 'text-brand-700' : 'text-stone-500 hover:text-stone-800')}
          >
            {t.label}
            {t.count != null && (
              <span className={cn('rounded-full px-1.5 py-px text-xs font-semibold tabular-nums', active ? 'bg-brand-100 text-brand-700' : 'bg-stone-100 text-stone-600')}>{t.count}</span>
            )}
            {active && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-600" />}
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({ meta, onPage, className }) {
  if (!meta || meta.total === 0) return null;
  const { page, pageSize, total, totalPages } = meta;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 px-1 pt-4 text-sm text-stone-500', className)}>
      <p>Showing <span className="font-semibold text-stone-800 tabular-nums">{from}–{to}</span> of <span className="font-semibold text-stone-800 tabular-nums">{total}</span></p>
      {totalPages > 1 && (
        <div className="flex items-center gap-1.5">
          <Button variant="secondary" size="sm" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page" />
          <span className="px-2 tabular-nums">Page {page} of {totalPages}</span>
          <Button variant="secondary" size="sm" icon={ChevronRight} disabled={page >= totalPages} onClick={() => onPage(page + 1)} aria-label="Next page" />
        </div>
      )}
    </div>
  );
}

/**
 * columns: [{ key, header, render?(row), className?, headerClassName? }]
 * Shows skeleton rows while the first load is in flight and an empty state when there is nothing to show.
 */
export function DataTable({ columns, rows, loading, empty, onRowClick, rowKey = (r) => r.id, className }) {
  const showSkeleton = loading && !rows?.length;
  if (!showSkeleton && !rows?.length) return empty ?? <EmptyState title="Nothing here yet" />;
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-stone-200 bg-white', className)}>
      <div className="scroll-thin overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-stone-200 bg-stone-50/80 text-[13px] text-stone-500">
              {columns.map((c) => <th key={c.key} scope="col" className={cn('px-4 py-3 font-semibold', c.headerClassName)}>{c.header}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {showSkeleton
              ? Array.from({ length: 6 }, (_, i) => (
                  <tr key={i}>{columns.map((c) => <td key={c.key} className="px-4 py-3.5"><Skeleton className="h-5 w-full max-w-[140px]" /></td>)}</tr>
                ))
              : rows.map((row) => (
                  <tr
                    key={rowKey(row)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={cn('transition-colors', onRowClick && 'cursor-pointer hover:bg-stone-50')}
                  >
                    {columns.map((c) => (
                      <td key={c.key} className={cn('px-4 py-3.5 align-middle text-stone-700', c.className)}>{c.render ? c.render(row) : row[c.key]}</td>
                    ))}
                  </tr>
                ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Label / value pairs for detail panels. */
export function DetailList({ items, className }) {
  return (
    <dl className={cn('grid gap-x-6 gap-y-3 sm:grid-cols-2', className)}>
      {items.filter(Boolean).map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-[13px] text-stone-500">{label}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-stone-900">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
