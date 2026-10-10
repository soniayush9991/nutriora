import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { NUTRIENT, type NutrientKey } from '../domain/nutrients';
import { num } from '../domain/format';
import type { MealType } from '../domain/types';

export const MEAL_LABEL: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };
export function suggestedMeal(d = new Date()): MealType { const h = d.getHours(); return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner'; }
export const DISCLAIMER = 'Nutriora is for general nutrition tracking. Values are approximate and vary by recipe, brand and portion. It is not a substitute for professional medical or dietary advice.';

const P: Record<string, string> = {
  menu: 'M4 7h16M4 12h16M4 17h16', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14',
  scan: 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M4 12h16',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', chart: 'M4 19V5M4 19h16M8 15l4-5 3 3 4-6', food: 'M7 3v8a2 2 0 002 2v8M7 3v6M11 3v6M9 3v6M17 3c-2 2-3 5-3 8h3v10',
  pot: 'M5 10h14v6a4 4 0 01-4 4H9a4 4 0 01-4-4zM3 10h18M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  run: 'M13 4a2 2 0 100 .01M6 20l3-5 3 2 2-5-3-3 2-3 3 2h3M9 11l-3 1', clip: 'M9 4h6l1 2h3v14H5V6h3zM9 12h6M9 16h4', mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4',
  out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10', mail: 'M4 6h16v12H4zM4 7l8 6 8-6', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  eyeoff: 'M3 3l18 18M10.6 6.2A9 9 0 0112 6c6 0 10 6 10 6a17 17 0 01-3 3.6M6.5 7.5A17 17 0 002 12s4 7 10 7a9 9 0 004-1', back: 'M15 5l-7 7 7 7', chev: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', check: 'M5 12l5 5 9-10',
  info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 100-18 9 9 0 000 18z', alert: 'M12 9v4M12 17h.01M10.3 4l-8 14a2 2 0 001.7 3h16a2 2 0 001.7-3l-8-14a2 2 0 00-3.4 0z', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4', camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z', leaf: 'M5 19c0-9 5-14 15-14 0 10-5 15-14 15M5 19c2-4 5-7 9-9', copy: 'M8 8h11v12H8zM5 16V4h11', sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14', cal: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
};
export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={P[name] ?? ''} /></svg>;
}

// ── toasts (top-centre, polite live region, optional undo) ──
interface ToastItem { id: number; msg: string; kind: 'ok' | 'error'; action?: { label: string; run: () => void } }
const ToastCtx = createContext<{ show: (msg: string, o?: { kind?: 'ok' | 'error'; action?: ToastItem['action'] }) => void }>({ show: () => {} });
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const show = useCallback<React.ContextType<typeof ToastCtx>['show']>((msg, o = {}) => {
    const id = Date.now() + Math.random(); setItems((s) => [...s.slice(-2), { id, msg, kind: o.kind ?? 'ok', action: o.action }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), o.action ? 7000 : 4000);
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <ToastCtx.Provider value={value}>
      {children}
      <div className="toast-wrap" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast ${t.kind === 'error' ? 'error' : ''}`}><span>{t.msg}</span>{t.action && <button onClick={() => { t.action!.run(); setItems((s) => s.filter((x) => x.id !== t.id)); }}>{t.action.label}</button>}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

// ── dialog with focus management ──
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
export function Dialog({ title, description, onClose, children, wide }: { title: string; description?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null); const tid = useId(); const did = useId();
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    const body = ref.current!; const first = body.querySelector<HTMLElement>('.dialog-body input, .dialog-body select, .dialog-body textarea, .dialog-body button') ?? body;
    first.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const els = [...body.querySelectorAll<HTMLElement>(FOCUSABLE)]; if (!els.length) return;
      const a = els[0], z = els[els.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dialog" style={wide ? { maxWidth: 560 } : undefined} role="dialog" aria-modal="true" aria-labelledby={tid} aria-describedby={description ? did : undefined} ref={ref}>
        <div className="dialog-head"><div className="stack" style={{ gap: 4, minWidth: 0 }}><h2 id={tid}>{title}</h2>{description && <p id={did} className="small muted">{description}</p>}</div><button className="icon-btn plain" onClick={onClose} aria-label="Close dialog"><Icon name="x" /></button></div>
        <div className="dialog-body">{children}</div>
      </div>
    </div>
  );
}
export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onClose }: { title: string; body: string; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  return <Dialog title={title} description={body} onClose={onClose}><div className="row"><button className="btn secondary grow" onClick={onClose}>Cancel</button><button className="btn danger grow" onClick={onConfirm}>{confirmLabel}</button></div></Dialog>;
}

// ── small building blocks ──
export function Notice({ kind = 'info', children, role }: { kind?: 'info' | 'warn' | 'error' | 'success'; children: ReactNode; role?: string }) {
  const icon = kind === 'error' ? 'alert' : kind === 'warn' ? 'alert' : kind === 'success' ? 'check' : 'info';
  const label = { info: 'Note', warn: 'Heads up', error: 'Problem', success: 'Done' }[kind];
  return <div className={`notice ${kind}`} role={role ?? (kind === 'error' ? 'alert' : undefined)}><Icon name={icon} size={18} /><div><span className="sr-only">{label}: </span>{children}</div></div>;
}
export function Spinner({ label }: { label: string }) { return <div className="row" role="status"><span className="spinner" aria-hidden="true" /><span>{label}</span></div>; }
export function Empty({ icon = 'food', title, text, action }: { icon?: string; title: string; text?: string; action?: ReactNode }) {
  return <div className="empty"><div className="ic"><Icon name={icon} size={26} /></div><h3>{title}</h3>{text && <p className="small">{text}</p>}{action}</div>;
}
export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: (p: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId(); const eid = `${id}-e`; const hid = `${id}-h`;
  const desc = [error ? eid : '', hint ? hid : ''].filter(Boolean).join(' ') || undefined;
  return <div className="field"><label htmlFor={id}>{label}</label>{children({ id, 'aria-invalid': !!error, 'aria-describedby': desc })}{hint && <span id={hid} className="hint">{hint}</span>}{error && <span id={eid} className="err"><Icon name="alert" size={14} />{error}</span>}</div>;
}
export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return <div className="seg" role="group" aria-label={label}>{options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.label}</button>)}</div>;
}
export function Progress({ value, max, label, cls }: { value: number; max: number; label: string; cls?: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return <div className={`bar ${cls ?? ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} aria-valuetext={`${Math.round(pct)}% of target`}><i style={{ width: `${Math.min(100, pct)}%` }} /></div>;
}
export function PageHead({ eyebrow, title, onBack, right }: { eyebrow?: string; title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <div className="row between nowrap">
      <div className="row nowrap" style={{ minWidth: 0 }}>
        {onBack && <button className="icon-btn" onClick={onBack} aria-label="Go back"><Icon name="back" /></button>}
        <div style={{ minWidth: 0 }}>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1></div>
      </div>
      {right}
    </div>
  );
}
export function Disclaimer() { return <p className="disclaimer">{DISCLAIMER}</p>; }

/** consumed / target row. Limit nutrients (sodium, sugar) say "limit" and use neutral wording. */
export function NutrientRow({ k, value, target, incomplete }: { k: NutrientKey; value: number; target: number; incomplete?: number }) {
  const n = NUTRIENT[k]; const pct = target > 0 ? (value / target) * 100 : 0; const left = target - value;
  const word = n.kind === 'limit' ? 'limit' : 'target';
  return (
    <div className="nrow">
      <div className="nrow-top"><b>{n.name}{incomplete ? <span title="Incomplete data" aria-label="incomplete data"> *</span> : null}{n.kind === 'limit' && <span className="pill grey" style={{ marginLeft: 6 }}>Limit</span>}</b><span><b>{num(value)}</b> / {num(target)} {n.unit}</span></div>
      <Progress value={value} max={target} label={`${n.name}: ${Math.round(pct)}% of ${word}`} cls={k === 'protein' ? 'protein' : k === 'carbs' ? 'carbs' : k === 'fat' ? 'fat' : k === 'fiber' ? 'fiber' : ''} />
      <div className="row between small muted"><span>{num(pct)}% of {word}</span><span>{left >= 0 ? `${num(left)} ${n.unit} left` : `${num(-left)} ${n.unit} over`}</span></div>
      {incomplete ? <p className="tiny muted">* Some logged foods do not have data for this nutrient, so the total may be low.</p> : null}
    </div>
  );
}
export function Plate({ size = 34 }: { size?: number }) { return <Icon name="leaf" size={size} />; }
