import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { NUTRIENT, type NutrientKey } from '../domain/nutrients';
import { num } from '../domain/format';
import type { FoodCategory, MealType } from '../domain/types';

export const BRAND = 'Nutriora';
export const TAGLINE = 'Good food, tracked simply';
export const MEAL_LABEL: Record<MealType, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snacks' };
export const MEAL_EMOJI: Record<MealType, string> = { breakfast: '🥣', lunch: '🍛', snack: '🥜', dinner: '🍲' };
export const CAT_EMOJI: Record<FoodCategory, string> = { indian: '🍛', grain: '🌾', pulse: '🫘', vegetable: '🥦', fruit: '🍎', dairy: '🥛', meat_egg_fish: '🍳', nuts_seeds: '🥜', international: '🍝', packaged: '🍪', beverage: '🥤' };
export function suggestedMeal(d = new Date()): MealType { const h = d.getHours(); return h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner'; }
export const DISCLAIMER = `${BRAND} is for general nutrition tracking. Values are approximate and vary by recipe, brand and portion. It is not a substitute for professional medical or dietary advice.`;

const P: Record<string, string> = {
  menu: 'M4 7h16M4 12h16M4 17h16', x: 'M6 6l12 12M18 6L6 18', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', back: 'M15 5l-7 7 7 7', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', chev: 'M9 5l7 7-7 7', arrow: 'M5 12h14M13 6l6 6-6 6',
  scan: 'M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 12h10',
  home: 'M4 11l8-7 8 7v8a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z', chart: 'M4 20V10M9 20V6M14 20v-8M19 20V4', trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  food: 'M7 3v8a2 2 0 002 2v8M5 3v6a2 2 0 002 2M9 3v6a2 2 0 01-2 2M17 3c-2 2-3 5-3 8h3v10',
  pot: 'M5 10h14v6a4 4 0 01-4 4H9a4 4 0 01-4-4zM3 10h18M9 6c0-1 1-1 1-2M14 6c0-1 1-1 1-2', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0',
  run: 'M14 4.5a1.5 1.5 0 100 .01M7 20l3-5 3 2 2-5-3-3 2-3 3 2h3M10 11l-3 1', clip: 'M9 4h6l1 2h3v14H5V6h3zM9 12h6M9 16h4', flask: 'M9 3h6M10 3v6L4.5 18.5A1.6 1.6 0 006 21h12a1.6 1.6 0 001.5-2.5L14 9V3M7 15h10',
  mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM6 11a6 6 0 0012 0M12 17v4', out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10', mail: 'M4 6h16v12H4zM4 7l8 6 8-6', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', eyeoff: 'M3 3l18 18M10.6 6.2A9 9 0 0112 6c6 0 10 6 10 6a17 17 0 01-3 3.6M6.5 7.5A17 17 0 002 12s4 7 10 7a9 9 0 004-1',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', check: 'M5 12l5 5 9-10', dots: 'M12 6h.01M12 12h.01M12 18h.01', dotsh: 'M6 12h.01M12 12h.01M18 12h.01',
  info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 100-18 9 9 0 000 18z', alert: 'M12 9v4M12 17h.01M10.3 4l-8 14a2 2 0 001.7 3h16a2 2 0 001.7-3l-8-14a2 2 0 00-3.4 0z', search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 100-8 4 4 0 000 8z', bulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0012 3z',
  cart: 'M3 4h2l2.4 11h10.2L20 7H6M9 20h.01M17 20h.01', leaf: 'M5 19c0-9 5-14 15-14 0 10-5 15-14 15M5 19c2-4 5-7 9-9', copy: 'M8 8h11v12H8zM5 16V4h11', sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 3v4M17 5h4',
  download: 'M12 4v11M7 11l5 5 5-5M5 20h14', upload: 'M12 20V9M7 13l5-5 5 5M5 4h14', cal: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4', filter: 'M4 6h16M7 12h10M10 18h4', sliders: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M14 4v4M8 10v4M16 16v4',
  flame: 'M12 3c1 3 5 5 5 10a5 5 0 01-10 0c0-2 1-3.5 2-4.5 0 1.5 1 2.5 2 2.5 0-3-1-5 1-8z', drop: 'M12 3s6 6.5 6 11a6 6 0 01-12 0c0-4.5 6-11 6-11z', wheat: 'M12 21V9M12 9c-2-1-3-3-3-5 2 1 3 3 3 5zM12 9c2-1 3-3 3-5-2 1-3 3-3 5zM12 14c-2-1-3-3-3-5 2 1 3 3 3 5zM12 14c2-1 3-3 3-5-2 1-3 3-3 5z',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9', muscle: 'M7 14c-2-3 0-8 4-9l2 3-2 2 3 1c3-1 6 1 6 4s-3 5-7 5H9c-2 0-3-2-2-6z', target: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 16a4 4 0 100-8 4 4 0 000 8zM12 12h.01M15 9l5-5',
  apple: 'M12 7c-1-3 1-4 3-4M7 8c-3 1-4 5-2 9 1 2 3 4 5 3 1-.5 3-.5 4 0 2 1 4-1 5-3 2-4 1-8-2-9-2-.5-3 .5-5 .5s-3-1-5-.5z', medkit: 'M4 8h16v12H4zM9 8V5h6v3M12 11v6M9 14h6',
  gear: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.6 1.6 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.6 1.6 0 00-2.7 1.1V21a2 2 0 01-4 0v-.1a1.6 1.6 0 00-2.7-1.1l-.1.1a2 2 0 11-2.8-2.8l.1-.1A1.6 1.6 0 003 15.4H3a2 2 0 010-4h.1a1.6 1.6 0 001.1-2.7l-.1-.1A2 2 0 117 5.8l.1.1a1.6 1.6 0 002.7-1.1V4a2 2 0 014 0v.1a1.6 1.6 0 002.7 1.1l.1-.1a2 2 0 112.8 2.8l-.1.1A1.6 1.6 0 0020.6 11h.4a2 2 0 010 4h-.1a1.6 1.6 0 00-1.5 1z',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1', help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5M12 17h.01',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z', bookmark: 'M6 4h12v17l-6-4-6 4z', moon: 'M20 14A8 8 0 0110 4a8 8 0 1010 10z', pulse: 'M3 12h4l2-5 4 10 2-5h6',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', bone: 'M7 7a2 2 0 10-3 2l1 1 9 9 1 1a2 2 0 102-3 2 2 0 10-3-2l-6-6a2 2 0 10-2-3z',
  refresh: 'M20 11A8 8 0 006 5.3L4 7M4 3v4h4M4 13a8 8 0 0014 5.7L20 17M20 21v-4h-4', save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2', fork: 'M7 3v8a2 2 0 002 2v8M5 3v6a2 2 0 002 2M9 3v6a2 2 0 01-2 2M17 3c-2 2-3 5-3 8h3v10',
};
export function Icon({ name, size = 20, stroke = 1.8 }: { name: string; size?: number; stroke?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={P[name] ?? ''} /></svg>;
}

/** Fixed botanical backdrop that every glass surface frosts. Purely decorative. */
export function Flora() {
  const leaf = (fill: string, vein: string) => (
    <g><path d="M10 190C20 110 80 40 190 10C170 110 110 175 10 190Z" fill={fill} /><path d="M10 190C70 130 120 80 190 10" stroke={vein} strokeWidth="3" fill="none" /></g>);
  return (
    <div className="flora" aria-hidden="true">
      <span className="glow" style={{ width: 420, height: 420, top: -120, right: -80, background: 'rgba(171, 214, 140, .55)' }} />
      <span className="glow" style={{ width: 380, height: 380, bottom: -120, left: -100, background: 'rgba(160, 205, 150, .5)' }} />
      <svg className="tr" viewBox="0 0 400 400">
        <g transform="translate(160 0) rotate(20)">{leaf('#7fb35a', '#5d9440')}</g>
        <g transform="translate(60 40) rotate(-10) scale(.8)">{leaf('#98c46d', '#6f9f4c')}</g>
        <g transform="translate(220 120) rotate(55) scale(.7)">{leaf('#5f9a42', '#4a7d33')}</g>
        <g transform="translate(120 150) rotate(30) scale(.55)">{leaf('#a9cf7c', '#80ab58')}</g>
      </svg>
      <svg className="bl" viewBox="0 0 400 400"><g transform="translate(120 20) rotate(15)">{leaf('#79ad56', '#578d3b')}</g><g transform="translate(20 110) rotate(-25) scale(.8)">{leaf('#9cc673', '#75a24f')}</g></svg>
      <svg className="ml" viewBox="0 0 220 220">{leaf('#8bbd64', '#679a46')}</svg>
    </div>
  );
}

// ── toasts ──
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
      <div className="dialog frost" style={wide ? { maxWidth: 560 } : undefined} role="dialog" aria-modal="true" aria-labelledby={tid} aria-describedby={description ? did : undefined} ref={ref}>
        <div className="dialog-head"><div className="stack" style={{ gap: 4, minWidth: 0 }}><h2 id={tid}>{title}</h2>{description && <p id={did} className="small muted">{description}</p>}</div><button className="icon-btn plain" onClick={onClose} aria-label="Close dialog"><Icon name="x" /></button></div>
        <div className="dialog-body">{children}</div>
      </div>
    </div>
  );
}
export function ConfirmDialog({ title, body, confirmLabel, onConfirm, onClose }: { title: string; body: string; confirmLabel: string; onConfirm: () => void; onClose: () => void }) {
  return <Dialog title={title} description={body} onClose={onClose}><div className="row"><button className="btn secondary grow" onClick={onClose}>Cancel</button><button className="btn danger grow" onClick={onConfirm}>{confirmLabel}</button></div></Dialog>;
}

// ── building blocks ──
export function Notice({ kind = 'info', children, role }: { kind?: 'info' | 'warn' | 'error' | 'success'; children: ReactNode; role?: string }) {
  const icon = kind === 'error' || kind === 'warn' ? 'alert' : kind === 'success' ? 'check' : 'info';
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
export function Seg<T extends string>({ value, options, onChange, label, light }: { value: T; options: { id: T; label: string; icon?: string }[]; onChange: (v: T) => void; label: string; light?: boolean }) {
  return <div className={`seg glass ${light ? 'light' : ''}`} role="group" aria-label={label}>{options.map((o) => <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>{o.icon && <Icon name={o.icon} size={18} />}{o.label}</button>)}</div>;
}
export function Tabs<T extends string>({ value, options, onChange, label, light }: { value: T; options: { id: T; label: string; icon?: string }[]; onChange: (v: T) => void; label: string; light?: boolean }) {
  return <div className={`seg glass ${light ? 'light' : ''}`} role="tablist" aria-label={label}>{options.map((o) => <button key={o.id} type="button" role="tab" aria-selected={value === o.id} onClick={() => onChange(o.id)}>{o.icon && <Icon name={o.icon} size={18} />}{o.label}</button>)}</div>;
}
export function Progress({ value, max, label, cls }: { value: number; max: number; label: string; cls?: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return <div className={`bar ${cls ?? ''}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(pct))} aria-valuetext={`${Math.round(pct)}% of target`}><i style={{ width: `${Math.min(100, pct)}%` }} /></div>;
}
export function Ring({ pct, size = 120, stroke = 11, children, label }: { pct: number; size?: number; stroke?: number; children: ReactNode; label: string }) {
  const r = (size - stroke) / 2; const c = 2 * Math.PI * r; const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(19,40,26,.09)" strokeWidth={stroke} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="url(#ringg)" strokeWidth={stroke} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c - (c * p) / 100} style={{ transition: 'stroke-dashoffset .7s ease' }} />
        <defs><linearGradient id="ringg" x1="0" x2="1"><stop offset="0" stopColor="#4caf50" /><stop offset="1" stopColor="#1f5f24" /></linearGradient></defs>
      </svg>
      <div className="ring-in">{children}</div>
    </div>
  );
}
/** Page title block from the mockups: eyebrow, big title, subtitle, optional action on the right. */
export function PageHead({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <div className="row between nowrap" style={{ alignItems: 'flex-end' }}>
      <div className="title-block" style={{ minWidth: 0 }}>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {right && <div style={{ flex: 'none', whiteSpace: 'nowrap' }}>{right}</div>}
    </div>
  );
}
export function Disclaimer() { return <p className="disclaimer">{DISCLAIMER}</p>; }
export function ListRow({ icon, title, sub, onClick, href, end, emoji }: { icon?: string; emoji?: string; title: string; sub?: ReactNode; onClick?: () => void; href?: string; end?: ReactNode }) {
  const inner = <>{emoji ? <span className="thumb sm" aria-hidden="true">{emoji}</span> : icon ? <span className="ic"><Icon name={icon} size={26} stroke={1.7} /></span> : null}<span className="txt"><b>{title}</b>{sub && <span>{sub}</span>}</span>{end ?? <Icon name="chev" size={18} />}</>;
  return href ? <a className="list-row glass" href={href}>{inner}</a> : <button type="button" className="list-row glass" onClick={onClick}>{inner}</button>;
}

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
/** icon + colour per nutrient, used by target tiles and micronutrient cards */
export const NUTRIENT_ICON: Partial<Record<NutrientKey, [string, string]>> = {
  kcal: ['flame', '#ef6c2d'], protein: ['muscle', '#43a047'], carbs: ['wheat', '#e3a11a'], fat: ['drop', '#5c6bc0'], fiber: ['leaf', '#7cb342'], sugar: ['cube', '#b03a5b'],
  sodium: ['flask', '#6d7b8a'], potassium: ['star', '#e3a11a'], calcium: ['bone', '#4a72c9'], iron: ['drop', '#d84a3a'], magnesium: ['cube', '#7e57c2'], zinc: ['shield', '#e08a2a'],
  vitA: ['eye', '#ef7d2d'], vitC: ['sun', '#ef7d2d'], vitD: ['sun', '#f0a92a'], vitE: ['leaf', '#7cb342'], vitK: ['leaf', '#43a047'], b12: ['pulse', '#b03a5b'],
};
