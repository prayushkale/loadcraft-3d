// Shared studio UI primitives: dense, sharp-edged, keyboard accessible.
import { X } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'outline';
type ButtonSize = 'xs' | 'sm' | 'md';

const VARIANT: Record<ButtonVariant, string> = {
  primary:
    'bg-cyan-400 text-cyan-950 border-cyan-300 hover:bg-cyan-300 disabled:bg-zinc-700 disabled:text-zinc-400 disabled:border-zinc-700 font-semibold',
  secondary:
    'bg-zinc-800 text-zinc-100 border-zinc-700 hover:bg-zinc-700 hover:border-zinc-600 disabled:text-zinc-500 disabled:hover:bg-zinc-800',
  outline:
    'bg-transparent text-zinc-200 border-zinc-700 hover:border-zinc-500 hover:text-white disabled:text-zinc-600',
  ghost: 'bg-transparent text-zinc-300 border-transparent hover:bg-zinc-800 hover:text-white disabled:text-zinc-600',
  danger: 'bg-transparent text-red-300 border-red-900/70 hover:bg-red-950 hover:border-red-700 disabled:text-zinc-600',
};

const SIZE: Record<ButtonSize, string> = {
  xs: 'h-6 px-1.5 text-[11px] gap-1',
  sm: 'h-7 px-2 text-xs gap-1.5',
  md: 'h-8 px-3 text-[13px] gap-2',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  testId?: string;
}

export function Button({ variant = 'secondary', size = 'md', className, testId, type = 'button', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      data-testid={testId}
      className={cx(
        'inline-flex shrink-0 items-center justify-center whitespace-nowrap border transition-colors disabled:cursor-not-allowed',
        VARIANT[variant],
        SIZE[size],
        className,
      )}
      {...rest}
    />
  );
}

export interface IconButtonProps extends Omit<ButtonProps, 'children'> {
  label: string;
  icon: ReactNode;
}

export function IconButton({ label, icon, size = 'sm', className, ...rest }: IconButtonProps) {
  const square = size === 'xs' ? 'w-6 px-0' : size === 'sm' ? 'w-7 px-0' : 'w-8 px-0';
  return (
    <Button aria-label={label} title={label} size={size} className={cx(square, className)} {...rest}>
      {icon}
    </Button>
  );
}

// ---------------------------------------------------------------------------
// Segmented / pill groups
// ---------------------------------------------------------------------------

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  testId?: string;
  title?: string;
  disabled?: boolean;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  size = 'sm',
  className,
  stretch = false,
}: {
  value: T | null;
  options: ReadonlyArray<SegmentOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'xs' | 'sm';
  className?: string;
  stretch?: boolean;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={cx('inline-flex border border-zinc-700 bg-zinc-900', stretch && 'flex w-full', className)}>
      {options.map((opt, i) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            data-testid={opt.testId}
            aria-pressed={active}
            title={opt.title}
            disabled={opt.disabled}
            onClick={() => onChange(opt.value)}
            className={cx(
              'inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-40',
              size === 'xs' ? 'h-6 px-1.5 text-[11px]' : 'h-7 px-2.5 text-xs',
              i > 0 && 'border-l border-zinc-700',
              stretch && 'flex-1',
              active ? 'bg-zinc-100 text-zinc-950 font-semibold' : 'text-zinc-300 hover:bg-zinc-800 hover:text-white',
            )}
          >
            {opt.icon}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Form controls
// ---------------------------------------------------------------------------

export function FieldLabel({ htmlFor, children, hint }: { htmlFor?: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 flex items-baseline justify-between gap-2 text-[11px] font-medium uppercase tracking-wide text-zinc-400">
      <span>{children}</span>
      {hint ? <span className="normal-case tracking-normal text-zinc-500">{hint}</span> : null}
    </label>
  );
}

const inputBase =
  'h-8 w-full border border-zinc-700 bg-zinc-950 px-2 text-[13px] text-zinc-100 placeholder:text-zinc-600 hover:border-zinc-600 focus:border-cyan-400 focus:outline-none disabled:opacity-50';

export function NumberField({
  label,
  value,
  onCommit,
  unit,
  min,
  max,
  step,
  decimals = 0,
  testId,
  disabled,
  className,
  hint,
}: {
  label: ReactNode;
  value: number;
  onCommit: (value: number) => void;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  decimals?: number;
  testId?: string;
  disabled?: boolean;
  className?: string;
  hint?: ReactNode;
}) {
  const id = useId();
  const fmt = (v: number) => (Number.isFinite(v) ? String(Number(v.toFixed(decimals))) : '');
  const [draft, setDraft] = useState(() => fmt(value));
  const [focused, setFocused] = useState(false);
  const shown = focused ? draft : fmt(value);

  const commit = () => {
    const parsed = Number(draft.replace(/,/g, ''));
    if (draft.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(fmt(value));
      return;
    }
    let next = parsed;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    if (next !== value) onCommit(next);
    setDraft(fmt(next));
  };

  return (
    <div className={className}>
      <FieldLabel htmlFor={id} hint={hint}>
        {label}
      </FieldLabel>
      <div className="relative">
        <input
          id={id}
          data-testid={testId}
          type="text"
          inputMode="decimal"
          disabled={disabled}
          value={shown}
          onFocus={() => {
            setDraft(fmt(value));
            setFocused(true);
          }}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => {
            commit();
            setFocused(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit();
            } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const base = Number(draft) || 0;
              const delta = (step ?? 1) * (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
              let next = Number((base + delta).toFixed(decimals));
              if (min !== undefined) next = Math.max(min, next);
              if (max !== undefined) next = Math.min(max, next);
              setDraft(String(next));
              onCommit(next);
            }
          }}
          className={cx(inputBase, 'lc-num text-right', unit && 'pr-9')}
        />
        {unit ? (
          <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[11px] text-zinc-500">{unit}</span>
        ) : null}
      </div>
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  testId,
  className,
  maxLength,
  mono,
}: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  testId?: string;
  className?: string;
  maxLength?: number;
  mono?: boolean;
}) {
  const id = useId();
  return (
    <div className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <input
        id={id}
        data-testid={testId}
        type="text"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={cx(inputBase, mono && 'lc-num')}
      />
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  testId,
  className,
}: {
  label: ReactNode;
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  testId?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <select
        id={id}
        data-testid={testId}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={cx(inputBase, 'pr-6')}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  testId,
  disabled,
  badge,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  testId?: string;
  disabled?: boolean;
  badge?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <label htmlFor={id} className="flex items-center gap-2 text-[13px] text-zinc-200">
          {label}
          {badge}
        </label>
        {description ? <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{description}</p> : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        data-testid={testId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          'relative mt-0.5 h-[18px] w-8 shrink-0 border transition-colors disabled:opacity-40',
          checked ? 'border-cyan-300 bg-cyan-400' : 'border-zinc-600 bg-zinc-800',
        )}
      >
        <span
          aria-hidden
          className={cx(
            'absolute top-[2px] h-3 w-3 transition-transform',
            checked ? 'translate-x-[15px] bg-zinc-950' : 'translate-x-[2px] bg-zinc-400',
          )}
        />
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Layout bits
// ---------------------------------------------------------------------------

export function Section({
  title,
  icon,
  actions,
  children,
  className,
  testId,
}: {
  title: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  return (
    <section data-testid={testId} className={cx('border-b border-zinc-800 px-3 py-3', className)}>
      <header className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">
          {icon}
          {title}
        </h3>
        {actions}
      </header>
      {children}
    </section>
  );
}

export type Tone = 'neutral' | 'safe' | 'warn' | 'danger' | 'accent';

const TONE_BADGE: Record<Tone, string> = {
  neutral: 'border-zinc-700 bg-zinc-800 text-zinc-300',
  safe: 'border-emerald-700/70 bg-emerald-950 text-emerald-300',
  warn: 'border-amber-700/70 bg-amber-950 text-amber-300',
  danger: 'border-red-700/70 bg-red-950 text-red-300',
  accent: 'border-cyan-700/70 bg-cyan-950 text-cyan-300',
};

export const TONE_FILL: Record<Tone, string> = {
  neutral: 'bg-zinc-400',
  safe: 'bg-emerald-400',
  warn: 'bg-amber-400',
  danger: 'bg-red-500',
  accent: 'bg-cyan-400',
};

export const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-zinc-300',
  safe: 'text-emerald-300',
  warn: 'text-amber-300',
  danger: 'text-red-300',
  accent: 'text-cyan-300',
};

export function Badge({ tone = 'neutral', children, className, testId }: { tone?: Tone; children: ReactNode; className?: string; testId?: string }) {
  return (
    <span
      data-testid={testId}
      className={cx('inline-flex h-5 items-center gap-1 border px-1.5 text-[10px] font-semibold uppercase tracking-wider', TONE_BADGE[tone], className)}
    >
      {children}
    </span>
  );
}

export function Meter({ pct, tone, label, className }: { pct: number; tone: Tone; label: string; className?: string }) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped)}
      className={cx('relative h-1.5 w-full bg-zinc-800', className)}
    >
      <div className={cx('absolute inset-y-0 left-0', TONE_FILL[tone])} style={{ width: `${clamped}%` }} />
      <div aria-hidden className="absolute inset-y-0 left-[90%] w-px bg-zinc-500/60" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tabs (WAI-ARIA tabs pattern with roving arrow-key focus)
// ---------------------------------------------------------------------------

export interface TabSpec<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  testId?: string;
}

export function TabList<T extends string>({
  tabs,
  value,
  onChange,
  ariaLabel,
  idBase,
  className,
}: {
  tabs: ReadonlyArray<TabSpec<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  idBase: string;
  className?: string;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const idx = tabs.findIndex((t) => t.value === value);
    let next = -1;
    if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next >= 0) {
      e.preventDefault();
      const tab = tabs[next];
      if (tab) {
        onChange(tab.value);
        refs.current[next]?.focus();
      }
    }
  };
  return (
    <div role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown} className={cx('flex border-b border-zinc-800', className)}>
      {tabs.map((t, i) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${idBase}-tab-${t.value}`}
            aria-selected={active}
            aria-controls={`${idBase}-panel-${t.value}`}
            tabIndex={active ? 0 : -1}
            data-testid={t.testId}
            onClick={() => onChange(t.value)}
            className={cx(
              'relative flex h-9 flex-1 items-center justify-center gap-1.5 text-xs font-medium transition-colors',
              active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200',
            )}
          >
            {t.icon}
            {t.label}
            {active ? <span aria-hidden className="absolute inset-x-2 bottom-[-1px] h-[2px] bg-cyan-400" /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idBase, value, children, className }: { idBase: string; value: string; children: ReactNode; className?: string }) {
  return (
    <div role="tabpanel" id={`${idBase}-panel-${value}`} aria-labelledby={`${idBase}-tab-${value}`} className={className}>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Modal dialog (portal, Escape, focus trap, focus restore)
// ---------------------------------------------------------------------------

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Modal({
  open,
  onClose,
  title,
  description,
  icon,
  children,
  footer,
  size = 'md',
  testId,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  testId?: string;
}) {
  const titleId = useId();
  const descId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    const first = panel?.querySelector<HTMLElement>('[data-autofocus]') ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const nodes = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null);
      if (nodes.length === 0) return;
      const firstNode = nodes[0]!;
      const lastNode = nodes[nodes.length - 1]!;
      if (e.shiftKey && document.activeElement === firstNode) {
        e.preventDefault();
        lastNode.focus();
      } else if (!e.shiftKey && document.activeElement === lastNode) {
        e.preventDefault();
        firstNode.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  const width = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl', xl: 'max-w-5xl' }[size];

  return createPortal(
    <div className="lc-studio fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div aria-hidden className="absolute inset-0 bg-zinc-950/75 backdrop-blur-[2px]" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        data-testid={testId}
        className={cx('lc-pop relative flex max-h-[92dvh] w-full flex-col border border-zinc-700 bg-zinc-900 text-zinc-200 shadow-2xl shadow-black/60', width)}
      >
        <header className="flex items-start justify-between gap-3 border-b border-zinc-800 px-4 py-3">
          <div className="min-w-0">
            <h2 id={titleId} className="flex items-center gap-2 text-sm font-semibold text-white">
              {icon}
              {title}
            </h2>
            {description ? (
              <p id={descId} className="mt-0.5 text-xs text-zinc-400">
                {description}
              </p>
            ) : null}
          </div>
          <IconButton label="Close dialog" icon={<X size={15} />} variant="ghost" onClick={onClose} testId={testId ? `${testId}-close` : undefined} />
        </header>
        <div className="lc-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4">{children}</div>
        {footer ? <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-zinc-800 px-4 py-3">{footer}</footer> : null}
      </div>
    </div>,
    document.body,
  );
}

export function Notice({ tone, icon, children, action, testId }: { tone: Tone; icon?: ReactNode; children: ReactNode; action?: ReactNode; testId?: string }) {
  const border: Record<Tone, string> = {
    neutral: 'border-zinc-700 bg-zinc-900',
    safe: 'border-emerald-800 bg-emerald-950/50',
    warn: 'border-amber-800 bg-amber-950/40',
    danger: 'border-red-800 bg-red-950/40',
    accent: 'border-cyan-800 bg-cyan-950/40',
  };
  return (
    <div role={tone === 'danger' || tone === 'warn' ? 'alert' : 'status'} data-testid={testId} className={cx('flex items-start gap-2 border px-2.5 py-2 text-xs', border[tone], TONE_TEXT[tone])}>
      {icon ? <span className="mt-px shrink-0">{icon}</span> : null}
      <div className="min-w-0 flex-1 leading-snug">{children}</div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
