import { useId, useState } from 'react';
import { ChevronDown, Crosshair, Eye, EyeOff, MapPinCheck } from 'lucide-react';
import { useMeta } from '../../context/MetaContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { cn } from '../../lib/format.js';
import { getApproximateLocation } from '../../lib/geolocation.js';
import { groupLabel } from '../blood.jsx';
import { Button } from './Button.jsx';

function Shell({ id, label, hint, error, required, children, className }) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-stone-800">
          {label}
          {required && <span className="text-brand-600" aria-hidden> *</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-err`} role="alert" className="mt-1.5 text-[13px] font-medium text-brand-700">{error}</p>
      ) : (
        hint && <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-stone-500">{hint}</p>
      )}
    </div>
  );
}

const aria = (id, error, hint) => ({
  id,
  'aria-invalid': error ? 'true' : undefined,
  'aria-describedby': error ? `${id}-err` : hint ? `${id}-hint` : undefined,
});

export function Input({ label, hint, error, required, className, inputClassName, icon: Icon, type = 'text', ...props }) {
  const id = useId();
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <div className="relative">
        {Icon && <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" aria-hidden />}
        <input
          type={isPassword && show ? 'text' : type}
          required={required}
          className={cn('input', Icon && 'pl-9', isPassword && 'pr-11', inputClassName)}
          {...aria(id, error, hint)}
          {...props}
        />
        {isPassword && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-stone-500 hover:bg-stone-100">
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
    </Shell>
  );
}

export function Textarea({ label, hint, error, required, className, rows = 3, ...props }) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <textarea rows={rows} className="input resize-y" {...aria(id, error, hint)} {...props} />
    </Shell>
  );
}

export function Select({ label, hint, error, required, className, options, placeholder, children, ...props }) {
  const id = useId();
  return (
    <Shell id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <div className="relative">
        <select className="input appearance-none pr-10" {...aria(id, error, hint)} {...props}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options?.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-stone-500" aria-hidden />
      </div>
    </Shell>
  );
}

export function Checkbox({ label, description, error, className, ...props }) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-3">
        <input id={id} type="checkbox" className="mt-0.5 size-[18px] shrink-0 rounded border-stone-300 accent-brand-600" {...props} />
        <span className="text-sm">
          <span className="font-medium text-stone-800">{label}</span>
          {description && <span className="mt-0.5 block text-[13px] text-stone-500">{description}</span>}
        </span>
      </label>
      {error && <p role="alert" className="mt-1.5 text-[13px] font-medium text-brand-700">{error}</p>}
    </div>
  );
}

export function Switch({ checked, onChange, label, description, disabled, className }) {
  const id = useId();
  return (
    <div className={cn('flex items-center justify-between gap-4', className)}>
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-sm font-semibold text-stone-900">{label}</label>
        {description && <p className="mt-0.5 text-[13px] text-stone-500">{description}</p>}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-50', checked ? 'bg-emerald-600' : 'bg-stone-300')}
      >
        <span className={cn('absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
      </button>
    </div>
  );
}

/** Eight large tiles – quicker and less error-prone than a dropdown for blood groups. */
export function BloodGroupPicker({ label = 'Blood group', value, onChange, error, required, allowAll = false, className }) {
  const meta = useMeta();
  return (
    <fieldset className={className}>
      <legend className="mb-1.5 text-sm font-medium text-stone-800">
        {label}
        {required && <span className="text-brand-600" aria-hidden> *</span>}
      </legend>
      <div className="grid grid-cols-4 gap-2">
        {allowAll && (
          <button type="button" aria-pressed={value === ''} onClick={() => onChange('')} className={cn('col-span-4 h-9 rounded-[10px] border text-sm font-medium transition-colors', value === '' ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50')}>
            Any blood group
          </button>
        )}
        {meta.bloodGroups.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={value === g}
            onClick={() => onChange(g)}
            className={cn(
              'h-11 rounded-[10px] border font-display text-[17px] font-bold transition-colors',
              value === g ? 'border-brand-600 bg-brand-600 text-white shadow-sm' : 'border-stone-300 bg-white text-stone-800 hover:border-brand-300 hover:bg-brand-50',
            )}
          >
            {groupLabel(g)}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[13px] font-medium text-brand-700">{error}</p>}
    </fieldset>
  );
}

export function RadioCards({ label, options, value, onChange, error, columns = 3, className }) {
  return (
    <fieldset className={className}>
      {label && <legend className="mb-1.5 text-sm font-medium text-stone-800">{label}</legend>}
      <div className={cn('grid gap-2', columns === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}>
        {options.map((o) => {
          const active = value === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              className={cn('rounded-xl border p-3 text-left transition-colors', active ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-600/15' : 'border-stone-300 bg-white hover:border-stone-400')}
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                {o.icon && <o.icon className={cn('size-4', active ? 'text-brand-600' : 'text-stone-500')} aria-hidden />}
                {o.label}
              </span>
              {o.description && <span className="mt-1 block text-[13px] leading-snug text-stone-500">{o.description}</span>}
            </button>
          );
        })}
      </div>
      {error && <p role="alert" className="mt-1.5 text-[13px] font-medium text-brand-700">{error}</p>}
    </fieldset>
  );
}

/** Free-text city with suggestions from the known city list (any city name is accepted). */
export function CityInput({ label = 'City', value, onChange, onPick, error, required, className, ...props }) {
  const meta = useMeta();
  const listId = useId();
  return (
    <div className={className}>
      <Input
        label={label}
        required={required}
        error={error}
        list={listId}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          const match = meta.cities.find((c) => c.name.toLowerCase() === e.target.value.trim().toLowerCase());
          if (match) onPick?.(match);
        }}
        {...props}
      />
      <datalist id={listId}>
        {meta.cities.map((c) => <option key={c.name} value={c.name}>{c.state}</option>)}
      </datalist>
    </div>
  );
}

/** Browser geolocation, rounded to ~1 km before it is used anywhere. */
export function UseLocationButton({ onLocated, located = false, label = 'Use my approximate location', size = 'sm' }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      size={size}
      icon={located ? MapPinCheck : Crosshair}
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          onLocated(await getApproximateLocation());
          toast.success('Location set to within about 1 km.');
        } catch (e) {
          toast.error(e.message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {located ? 'Location set – update' : label}
    </Button>
  );
}
