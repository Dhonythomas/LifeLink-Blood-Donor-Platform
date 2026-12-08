import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Table2, ChartColumn } from 'lucide-react';
import { cn } from '../../lib/format.js';
import { Card, CardHeader } from '../ui/Data.jsx';

// Categorical slots validated for colour-blind separation on a white surface
// (crimson ↔ blue ΔE 20.9, adding teal/amber still passes; amber relies on labels).
export const SERIES = ['#c8102e', '#2a6fb0', '#0f8a6f', '#d99a00'];
const GRID = '#eeeceb';
const TICK = { fontSize: 12, fill: '#78716c' };

export function Legend({ items }) {
  if (!items || items.length < 2) return null;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-stone-600">
      {items.map((s) => (
        <li key={s.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: s.color }} aria-hidden />
          {s.label}
        </li>
      ))}
    </ul>
  );
}

function TooltipCard({ active, payload, label, series }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-[13px] shadow-lg shadow-stone-900/10">
      {label != null && <p className="mb-1 font-semibold text-stone-900">{label}</p>}
      {payload.map((p) => {
        const meta = series?.find((s) => s.key === p.dataKey);
        return (
          <p key={p.dataKey} className="flex items-center gap-2 text-stone-600">
            <span className="size-2 rounded-full" style={{ background: p.color || p.fill || p.stroke }} aria-hidden />
            {meta?.label ?? p.name}: <span className="font-semibold tabular-nums text-stone-900">{p.value}</span>
          </p>
        );
      })}
    </div>
  );
}

/** Card with a chart on top and an accessible table view behind a toggle. */
export function ChartCard({ title, description, series, table, children, className, height = 260 }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card className={className}>
      <CardHeader
        title={title}
        description={description}
        action={
          table && (
            <button
              onClick={() => setAsTable((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-semibold text-stone-500 hover:bg-stone-100 hover:text-stone-800"
              aria-pressed={asTable}
            >
              {asTable ? <ChartColumn className="size-4" /> : <Table2 className="size-4" />}
              {asTable ? 'Chart view' : 'Table view'}
            </button>
          )
        }
      />
      <div className="px-5 pb-5 pt-4">
        {series && <Legend items={series} />}
        <div className={cn(series?.length > 1 && 'mt-3')} style={{ minHeight: height }}>
          {asTable && table ? (
            <div className="scroll-thin max-h-[300px] overflow-auto rounded-lg border border-stone-200">
              <table className="w-full text-left text-[13px]">
                <thead className="sticky top-0 bg-stone-50 text-stone-500">
                  <tr>{table.headers.map((h) => <th key={h} className="px-3 py-2 font-semibold">{h}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {table.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="px-3 py-1.5 tabular-nums text-stone-700">{c}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          ) : (
            children
          )}
        </div>
      </div>
    </Card>
  );
}

const axes = (xKey, interval) => (
  <>
    <CartesianGrid vertical={false} stroke={GRID} />
    <XAxis dataKey={xKey} tick={TICK} tickLine={false} axisLine={{ stroke: '#d6d3d1' }} interval={interval ?? 'preserveStartEnd'} minTickGap={24} />
    <YAxis tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
  </>
);

/** Time series. type="area" (optionally stacked) or "line". */
export function TrendChart({ data, series, xKey = 'label', type = 'area', stacked = false, height = 260 }) {
  const common = { data, margin: { top: 8, right: 8, left: -8, bottom: 0 } };
  return (
    <ResponsiveContainer width="100%" height={height}>
      {type === 'line' ? (
        <LineChart {...common}>
          {axes(xKey)}
          <Tooltip content={<TooltipCard series={series} />} cursor={{ stroke: '#a8a29e', strokeDasharray: '3 3' }} />
          {series.map((s) => (
            <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2} dot={false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
          ))}
        </LineChart>
      ) : (
        <AreaChart {...common}>
          {axes(xKey)}
          <Tooltip content={<TooltipCard series={series} />} cursor={{ stroke: '#a8a29e', strokeDasharray: '3 3' }} />
          {series.map((s) => (
            <Area key={s.key} type="monotone" dataKey={s.key} name={s.label} stackId={stacked ? 'a' : undefined} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={stacked ? 0.85 : 0.14} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} />
          ))}
        </AreaChart>
      )}
    </ResponsiveContainer>
  );
}

/** Vertical grouped bars with rounded tops. */
export function ColumnChart({ data, series, xKey = 'label', height = 260 }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} barCategoryGap="22%" barGap={2}>
        {axes(xKey, 0)}
        <Tooltip content={<TooltipCard series={series} />} cursor={{ fill: '#f5f5f4' }} />
        {series.map((s) => (
          <Bar key={s.key} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={26} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/**
 * Horizontal ranked bars drawn in HTML (crisp, accessible, no chart library needed).
 * rows: [{ label, value, color?, note? }]
 */
export function RankedBars({ rows, color = SERIES[0], max, format = (v) => v }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[minmax(84px,32%)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate text-stone-700" title={r.label}>{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-stone-100" role="img" aria-label={`${r.label}: ${r.value}`}>
            <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (r.value / top) * 100)}%`, background: r.color ?? color }} />
          </span>
          <span className="w-12 text-right font-semibold tabular-nums text-stone-900">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}
