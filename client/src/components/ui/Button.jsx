import { LoaderCircle } from 'lucide-react';
import { cn } from '../../lib/format.js';

const VARIANTS = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800 shadow-sm shadow-brand-900/20',
  secondary: 'bg-white text-stone-800 border border-stone-300 hover:bg-stone-50 hover:border-stone-400',
  ghost: 'text-stone-700 hover:bg-stone-100',
  danger: 'bg-white text-brand-700 border border-brand-200 hover:bg-brand-50',
  dangerSolid: 'bg-brand-700 text-white hover:bg-brand-800',
  dark: 'bg-stone-900 text-white hover:bg-stone-800',
  light: 'bg-white text-wine-900 hover:bg-brand-50',
  outlineLight: 'border border-white/40 text-white hover:bg-white/10',
};
const SIZES = {
  sm: 'h-8 gap-1.5 px-3 text-[13px]',
  md: 'h-10 gap-2 px-4 text-sm',
  lg: 'h-12 gap-2 px-6 text-base',
};

/** Works as <button> by default; pass as={Link} to="…" for navigation. */
export function Button({ as: Comp = 'button', variant = 'primary', size = 'md', loading = false, icon: Icon, iconRight: IconRight, className, children, disabled, ...props }) {
  const isButton = Comp === 'button';
  return (
    <Comp
      {...(isButton ? { type: props.type ?? 'button' } : {})}
      disabled={isButton ? disabled || loading : undefined}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-[10px] font-semibold transition-colors',
        'disabled:pointer-events-none disabled:opacity-55',
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    >
      {loading ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4" aria-hidden />}
      {children}
      {IconRight && !loading && <IconRight className="size-4" aria-hidden />}
    </Comp>
  );
}

export function IconButton({ label, icon: Icon, className, ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn('inline-grid size-9 place-items-center rounded-[10px] text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900', className)}
      {...props}
    >
      <Icon className="size-[18px]" aria-hidden />
    </button>
  );
}
