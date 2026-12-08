import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
import { cn } from '../lib/format.js';

const ToastContext = createContext(null);

const STYLES = {
  success: { icon: CheckCircle2, bar: 'bg-emerald-500', iconColor: 'text-emerald-600' },
  error: { icon: CircleAlert, bar: 'bg-brand-600', iconColor: 'text-brand-600' },
  info: { icon: Info, bar: 'bg-sky-500', iconColor: 'text-sky-600' },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (type, message) => {
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-3), { id, type, message }]);
      setTimeout(() => dismiss(id), type === 'error' ? 6500 : 4000);
    },
    [dismiss],
  );

  const api = useMemo(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      info: (m) => push('info', m),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-0 z-[100] flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6">
        {toasts.map((t) => {
          const s = STYLES[t.type];
          const Icon = s.icon;
          return (
            <div key={t.id} role="status" className="pointer-events-auto flex w-full max-w-sm animate-pop-in overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg shadow-stone-900/10">
              <span className={cn('w-1.5 shrink-0', s.bar)} />
              <Icon className={cn('mt-3.5 ml-3 size-5 shrink-0', s.iconColor)} aria-hidden />
              <p className="flex-1 px-3 py-3.5 text-sm text-stone-800">{t.message}</p>
              <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="p-3 text-stone-400 hover:text-stone-700">
                <X className="size-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
