// Grocery agent screens: setup, home (briefing · mode · approvals · orders · card · log), staples, rules.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { agentApi, type AgentView } from '../ai/agentClient';
import { STARTER_STAPLES, CATEGORIES } from '../data/sandboxStores';
import { DIET_RULES, MODES, SOFT_PREFS, type AgentPrefs, type AutonomyMode, type DietRule, type Slot, type SoftPref } from '../domain/agent';
import { addDays, dateRange, periodStats, summarizeDays, todayKey } from '../domain/calc';
import { NUTRIENT, type NutrientKey } from '../domain/nutrients';
import { errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { ConfirmDialog, Dialog, Empty, Field, Icon, Notice, PageHead, Progress, Seg, Spinner, useToast } from './kit';
import { PHOTOS, PhotoBanner } from './media';
import { go, useRoute } from './router';

const RULE_BLOCKS: Record<DietRule, string[]> = { vegetarian: ['meat', 'fish', 'egg'], eggetarian: ['meat', 'fish'], vegan: ['meat', 'fish', 'egg', 'dairy', 'honey'], jain: ['meat', 'fish', 'egg', 'root_veg'], gluten_free: ['gluten'], dairy_free: ['dairy'], nut_free: ['nuts'], no_seed_oils: ['seed_oil'] };
/** The rule that rules out a whole staple category, if any. */
const blockedBy = (category: string, rules: DietRule[]) => { const c = CATEGORIES.find((x) => x.id === category); return c ? rules.find((r) => RULE_BLOCKS[r].some((t) => c.tags.includes(t))) ?? null : null; };
const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const ago = (iso: string, now: string) => { const m = Math.round((Date.parse(now) - Date.parse(iso)) / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const KIND_LABEL = { routine: 'Usual pick', new_choice: 'New pick', price_change: 'Price went up', substitution: 'Out of stock — swap', discovery: 'Try something new' } as const;

/** Nutrients often under target in the last 14 days of the diary (shared with the agent only as names, never your diary). */
function useGaps(): NutrientKey[] {
  const { state } = useNutri();
  return useMemo(() => {
    const to = todayKey(); const from = addDays(to, -13);
    const days = summarizeDays(dateRange(from, to), state.logs.filter((l) => l.date >= from), state.targetsHistory);
    return periodStats(days).below.filter((k) => k !== 'sodium' && k !== 'sugar').slice(0, 4);
  }, [state.logs, state.targetsHistory]);
}
function useAgent() {
  const [v, setV] = useState<AgentView | null>(null); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const toast = useToast();
  const load = useCallback(() => agentApi.get().then((x) => { setV(x); setErr(null); }).catch((e) => setErr(errMsg(e))), []);
  useEffect(() => { void load(); const h = window.setInterval(() => { if (!document.hidden) void load(); }, 30_000); return () => window.clearInterval(h); }, [load]);
  const act = async (fn: () => Promise<AgentView>, done?: string) => {
    setBusy(true);
    try { setV(await fn()); if (done) toast.show(done); return true; } catch (e) { toast.show(errMsg(e), { kind: 'error' }); return false; } finally { setBusy(false); }
  };
  return { v, err, busy, act, load };
}

export function AgentPage() {
  const { isDemo, logout } = useAuth(); const { path } = useRoute();
  if (isDemo) return (
    <div className="page narrow">
      <PageHead eyebrow="Smart grocery" title="Grocery agent" sub="Keeps your staples stocked, within your diet rules and budget." />
      <PhotoBanner photo={PHOTOS.breakfastSpread} height={150} />
      <Notice kind="info">The grocery agent needs a real account, because it keeps your pantry, rules and card limits on the server. Nothing here would spend real money — it shops in a sandbox.</Notice>
      <button className="btn primary" onClick={() => void logout()}>Sign in or create an account</button>
    </div>);
  return path === '/agent/pantry' ? <Pantry /> : path === '/agent/settings' ? <AgentSettings /> : <AgentHome />;
}

function SandboxBanner() {
  return <div className="notice warn" role="note"><Icon name="info" size={18} /><div><b>Sandbox.</b> Stores, prices and the virtual card are simulated — no real orders are placed and no money moves.</div></div>;
}

// ───────── home ─────────
function AgentHome() {
  const { v, err, busy, act } = useAgent(); const gaps = useGaps();
  const [review, setReview] = useState<string | null>(null); const [orderId, setOrderId] = useState<string | null>(null); const [showLog, setShowLog] = useState(false);
  if (err && !v) return <div className="page narrow"><PageHead title="Grocery agent" /><Notice kind="error">{err}</Notice></div>;
  if (!v) return <div className="page narrow"><Spinner label="Loading your agent…" /></div>;
  if (!v.enabled) return <Setup onDone={(nv) => void act(async () => nv)} />;
  const p = v.prefs; const mode = MODES.find((m) => m.id === p.mode)!;
  const pct = p.weeklyBudget ? (v.spend.week / p.weeklyBudget) * 100 : 0;
  const active = v.orders.filter((o) => !o.settled); const recent = v.orders.filter((o) => o.settled).slice(0, 3);
  const low = v.pantry.filter((x) => x.daysLeft !== null && x.daysLeft <= p.leadDays + 1).length;
  return (
    <div className="page narrow">
      <PageHead eyebrow="Smart grocery" title="Grocery agent" right={<button className="btn secondary sm" onClick={() => go('/agent/settings')}><Icon name="sliders" size={16} /> Rules</button>} />
      <SandboxBanner />
      <section className="glass glass-green card" aria-live="polite">
        <div className="row between"><div className="row nowrap" style={{ gap: 8 }}><Icon name="sun" size={20} /><h2>Morning briefing</h2></div>{p.paused && <span className="pill amber">Paused</span>}</div>
        <p>{v.briefing ?? 'Run the agent to get your first briefing.'}</p>
        <div className="row">
          <button className="btn secondary sm" disabled={busy} onClick={() => void act(() => agentApi.run(gaps), 'Agent run complete')}><Icon name="refresh" size={16} /> Run now</button>
          <button className="btn ghost sm" style={{ color: '#fff' }} disabled={busy} onClick={() => void act(() => agentApi.prefs({ paused: !p.paused }), p.paused ? 'Agent resumed' : 'Agent paused')}>{p.paused ? 'Resume' : 'Pause'} agent</button>
        </div>
      </section>

      <section className="glass card">
        <h2>Autonomy</h2>
        <Seg label="Autonomy mode" value={p.mode} onChange={(m: AutonomyMode) => void act(() => agentApi.prefs({ mode: m }), `Mode: ${MODES.find((x) => x.id === m)!.label}`)} options={MODES.map((m) => ({ id: m.id, label: ({ supervised: 'Supervised', semi: 'Semi-auto', autopilot: 'Autopilot' } as const)[m.id] }))} light />
        <p className="small"><b>{mode.level}% autonomy.</b> {mode.blurb}</p>
        <p className="tiny muted">Auto-orders need ≥ {v.confidenceGate}% confidence{p.mode === 'semi' ? ` and must be under ${inr(p.autoApproveLimit)}` : ''}. Budget, card caps and your diet rules always apply.</p>
      </section>

      <div className="grid2">
        <div className="glass tile"><span className="label">This week</span><span className="val">{inr(v.spend.week)}</span><Progress value={v.spend.week} max={p.weeklyBudget} label={`Weekly budget ${Math.round(pct)}% used`} /><span className="tiny muted">of {inr(p.weeklyBudget)} budget</span></div>
        <button className="glass tile" style={{ textAlign: 'left', border: '1px solid var(--glass-edge)' }} onClick={() => go('/agent/pantry')}><span className="label">Staples</span><span className="val">{v.pantry.length}</span><span className="tiny muted">{low ? `${low} running low` : 'All stocked'} · manage <Icon name="chev" size={12} /></span></button>
      </div>

      <section className="stack" aria-labelledby="ap-h">
        <div className="row between"><h2 id="ap-h">Needs your OK{v.pending.length ? ` (${v.pending.length})` : ''}</h2>{v.pending.length > 1 && <button className="btn link" onClick={() => setReview('all')}>Review all</button>}</div>
        {v.pending.length === 0 ? <p className="small muted glass card tight">Nothing waiting. You’ll only be asked about swaps, new foods, price rises and anything over your limits.</p> : (
          <ul className="list">{v.pending.map((l) => (
            <li key={l.id}><button className="item-btn glass" onClick={() => setReview(l.id)}>
              <span className="thumb sm" aria-hidden="true">{l.kind === 'discovery' ? '✨' : l.kind === 'substitution' ? '🔁' : l.kind === 'price_change' ? '📈' : '🛒'}</span>
              <span className="item-main"><b>{l.label}</b><span className="small muted">{KIND_LABEL[l.kind]} · {l.why}</span></span>
              <span className="item-end small">{inr(l.choice.product.price * l.qty)}<small>{l.confidence}% conf.</small></span>
            </button></li>))}</ul>)}
      </section>

      <section className="stack" aria-labelledby="or-h">
        <h2 id="or-h">Deliveries</h2>
        {active.length + recent.length === 0 ? <p className="small muted glass card tight">No orders yet.</p> : (
          <ul className="list">{[...active, ...recent].map((o) => (
            <li key={o.id}><button className="item-btn glass" onClick={() => setOrderId(o.id)}>
              <span className="thumb sm" aria-hidden="true">{o.status === 'delivered' || o.status === 'resolved' ? '✅' : o.status === 'delayed' ? '⏰' : '🚚'}</span>
              <span className="item-main"><b>{o.storeName}</b><span className="small muted">{o.lines.length} item{o.lines.length === 1 ? '' : 's'} · {statusText(o.status)}{o.refunded ? ` · refunded ${inr(o.refunded)}` : ''}</span></span>
              <span className="item-end small">{inr(o.total)}<small>{ago(o.placedAt, v.now)}</small></span>
            </button></li>))}</ul>)}
      </section>

      <WalletCard v={v} busy={busy} act={act} />

      <section className="glass card">
        <button className="row between nowrap" style={{ background: 'none', border: 0, padding: 0, minHeight: 44, width: '100%' }} aria-expanded={showLog} onClick={() => setShowLog(!showLog)}><h2>Activity log</h2><Icon name={showLog ? 'minus' : 'plus'} /></button>
        <p className="tiny muted">Every decision and payment the agent makes is recorded here.</p>
        {showLog && <ul className="list small">{v.log.map((l, i) => <li key={i} className="row between nowrap" style={{ alignItems: 'flex-start' }}><span>{l.text}</span><span className="tiny muted" style={{ flex: 'none' }}>{ago(l.at, v.now)}</span></li>)}</ul>}
      </section>

      <details className="glass card tight"><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontWeight: 700, cursor: 'pointer' }}>Sandbox controls</summary>
        <p className="small muted">Move the simulated clock forward to watch deliveries, delays and refunds play out.</p>
        <div className="row"><button className="btn secondary sm" disabled={busy} onClick={() => void act(() => agentApi.advance(60), 'Clock +1 hour')}>+1 hour</button><button className="btn secondary sm" disabled={busy} onClick={() => void act(() => agentApi.advance(24 * 60), 'Clock +1 day')}>+1 day</button></div>
      </details>

      {review && <ApprovalSheet v={v} id={review} busy={busy} act={act} onClose={() => setReview(null)} />}
      {orderId && v.orders.find((o) => o.id === orderId) && <OrderSheet o={v.orders.find((o) => o.id === orderId)!} onClose={() => setOrderId(null)} />}
    </div>
  );
}
const statusText = (s: string) => ({ placed: 'Order placed', packed: 'Packed', out_for_delivery: 'Out for delivery', delivered: 'Delivered', delayed: 'Running late — agent on it', resolved: 'Resolved by agent' } as Record<string, string>)[s] ?? s;

function ApprovalSheet({ v, id, busy, act, onClose }: { v: AgentView; id: string; busy: boolean; act: (fn: () => Promise<AgentView>, done?: string) => Promise<boolean>; onClose: () => void }) {
  const lines = id === 'all' ? v.pending : v.pending.filter((l) => l.id === id);
  const [choice, setChoice] = useState<Record<string, string>>(() => Object.fromEntries(lines.map((l) => [l.id, l.choice.product.sku])));
  const store = (sid: string) => v.stores.find((s) => s.id === sid)?.name ?? sid;
  const total = lines.reduce((t, l) => t + (l.options.find((o) => o.product.sku === choice[l.id]) ?? l.choice).product.price * l.qty, 0);
  if (!lines.length) { onClose(); return null; }
  return (
    <Dialog title={id === 'all' ? 'Review everything' : lines[0].label} description="Approving pays with a single-use sandbox card. Delivery fees are added per store." onClose={onClose} wide>
      {lines.map((l) => (
        <section key={l.id} className="stack" style={{ borderBottom: '1px solid var(--line)', paddingBottom: 12 }}>
          <div className="row between"><b>{l.label}</b><span className="pill amber">{KIND_LABEL[l.kind]}</span></div>
          <p className="small muted">{l.reasons.join(' · ')} — {l.why}</p>
          <div className="stack" role="radiogroup" aria-label={`Options for ${l.label}`}>
            {l.options.map((o) => (
              <label key={o.product.sku} className="list-row frost" style={{ cursor: 'pointer', borderColor: choice[l.id] === o.product.sku ? 'var(--green)' : undefined }}>
                <input type="radio" name={`opt-${l.id}`} checked={choice[l.id] === o.product.sku} onChange={() => setChoice({ ...choice, [l.id]: o.product.sku })} style={{ width: 20, height: 20, accentColor: 'var(--green)' }} />
                <span className="txt"><b>{o.product.name} · {o.product.size}</b><span>{store(o.product.store)} · freshness {Math.round(o.product.freshness * 100)}% · score {o.score}{o.product.tags.includes('organic') ? ' · organic' : ''}{o.product.tags.includes('local') ? ' · local' : ''}</span></span>
                <span className="item-end small">{inr(o.product.price * l.qty)}{o.product.mrp > o.product.price && <small><s>{inr(o.product.mrp * l.qty)}</s></small>}</span>
              </label>))}
          </div>
          {l.kind === 'discovery' && l.choice.product.highlights.length > 0 && <p className="tiny muted">Good source of {l.choice.product.highlights.map((k) => NUTRIENT[k].name.replace(/ \(.*\)/, '')).join(', ')}.</p>}
        </section>))}
      <p className="small"><b>Items: {inr(total)}</b> <span className="muted">+ any delivery fees</span></p>
      <div className="row">
        <button className="btn secondary grow" disabled={busy} onClick={async () => { if (await act(() => agentApi.decline(lines.map((l) => l.id)), lines.length > 1 ? 'Declined' : `Skipped ${lines[0].label}`)) onClose(); }}>{lines.length > 1 ? 'Decline all' : 'Not now'}</button>
        <button className="btn primary grow" disabled={busy} onClick={async () => { if (await act(() => agentApi.approve(lines.map((l) => l.id), choice), 'Approved — order placed')) onClose(); }}>{lines.length > 1 ? `Approve ${lines.length}` : 'Approve'}</button>
      </div>
    </Dialog>
  );
}

function OrderSheet({ o, onClose }: { o: AgentView['orders'][number]; onClose: () => void }) {
  return (
    <Dialog title={o.storeName} description={`${statusText(o.status)} · card ••${o.cardLast4} (sandbox)`} onClose={onClose}>
      <ul className="list small">{o.lines.map((l) => <li key={l.sku} className="row between"><span>{l.qty} × {l.name}{l.chilled ? ' ❄︎' : ''}</span><b>{inr(l.price * l.qty)}</b></li>)}</ul>
      <p className="small">Items {inr(o.subtotal)} · delivery {o.fee ? inr(o.fee) : 'free'} · <b>total {inr(o.total)}</b>{o.refunded ? <> · <span style={{ color: 'var(--green-d)' }}>refunded {inr(o.refunded)}</span></> : null}</p>
      {o.temps && o.temps.length > 0 && <div className="glass card tight"><b className="small">Cold chain in transit</b><p className="small">{o.temps.map((t) => `${t}°C`).join(' · ')}</p><p className="tiny muted">Kept between 2 and 6 °C (sandbox readings).</p></div>}
      <ol className="list small" style={{ listStyle: 'none' }}>{o.events.map((e, i) => <li key={i} className="row nowrap" style={{ alignItems: 'flex-start', gap: 8 }}><span style={{ color: e.kind === 'refund' ? 'var(--green)' : e.kind === 'agent' ? 'var(--amber)' : 'var(--muted)' }}><Icon name={e.kind === 'refund' ? 'check' : e.kind === 'agent' ? 'sparkle' : 'clock'} size={16} /></span><span>{e.text}<span className="tiny muted" style={{ display: 'block' }}>{new Date(e.at).toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', day: 'numeric', month: 'short' })}</span></span></li>)}</ol>
    </Dialog>
  );
}

function WalletCard({ v, busy, act }: { v: AgentView; busy: boolean; act: (fn: () => Promise<AgentView>, done?: string) => Promise<boolean> }) {
  const w = v.wallet;
  return (
    <section className="stack" aria-labelledby="wal-h">
      <h2 id="wal-h">Virtual card</h2>
      <div className="glass glass-green card" style={{ background: w.frozen ? 'linear-gradient(140deg, rgba(110,120,112,.9), rgba(70,80,72,.88))' : undefined }}>
        <div className="row between"><b>Nutriora sandbox card</b><span className="pill" style={{ background: 'rgba(255,255,255,.2)', color: '#fff' }}>{w.frozen ? 'Frozen' : 'Active'}</span></div>
        <p style={{ fontSize: '1.25rem', letterSpacing: '.12em', fontWeight: 700 }}>•••• •••• •••• {w.last4}</p>
        <p className="small">A fresh single-use number is issued for every order. Allowed: grocery merchants only (MCC {w.allowedMcc.join(', ')}).</p>
        <div className="grid2 small"><span>Per order: <b>{inr(w.perOrderCap)}</b></span><span>Monthly: <b>{inr(v.spend.month)}</b> / {inr(w.monthlyCap)}</span></div>
      </div>
      <button className={`btn ${w.frozen ? 'primary' : 'danger-outline'}`} disabled={busy} onClick={() => void act(() => agentApi.wallet({ frozen: !w.frozen }), w.frozen ? 'Card unfrozen' : 'Card frozen — the agent can’t pay for anything')}>{w.frozen ? 'Unfreeze card' : 'Freeze card (stops all payments)'}</button>
    </section>
  );
}

// ───────── setup wizard ─────────
const LEVELS = [{ id: 'low', label: 'Low', days: 0.5 }, { id: 'some', label: 'Some', days: 3 }, { id: 'plenty', label: 'Plenty', days: 10 }] as const;
function Setup({ onDone }: { onDone: (v: AgentView) => void }) {
  const { state } = useNutri(); const gaps = useGaps(); const toast = useToast();
  const initialRules = useMemo<DietRule[]>(() => {
    const d = state.profile.diet; const r: DietRule[] = d === 'vegetarian' ? ['vegetarian'] : d === 'eggetarian' ? ['eggetarian'] : d === 'vegan' ? ['vegan'] : d === 'jain' ? ['jain'] : [];
    if (/peanut|nut/i.test(state.profile.allergies ?? '')) r.push('nut_free'); if (/gluten|wheat/i.test(state.profile.allergies ?? '')) r.push('gluten_free'); if (/milk|dairy|lactose/i.test(state.profile.allergies ?? '')) r.push('dairy_free');
    return r;
  }, [state.profile]);
  const [step, setStep] = useState(1); const [rules, setRules] = useState<DietRule[]>(initialRules); const [soft, setSoft] = useState<SoftPref[]>([]);
  const [picked, setPicked] = useState<Record<string, (typeof LEVELS)[number]['id']>>(() => Object.fromEntries(STARTER_STAPLES.slice(0, 6).map((s, i) => [s.category, i < 2 ? 'low' : 'some'])));
  const [mode, setMode] = useState<AutonomyMode>('semi'); const [budget, setBudget] = useState('3000'); const [limit, setLimit] = useState('1200'); const [slot, setSlot] = useState<Slot>('evening'); const [busy, setBusy] = useState(false);
  const toggle = <T,>(arr: T[], x: T) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const staples = STARTER_STAPLES.filter((s) => picked[s.category] && !blockedBy(s.category, rules));
  const b = Number(budget), lim = Number(limit);
  const moneyErr = !(b >= 200 && b <= 100000) ? 'Budget must be ₹200–₹1,00,000.' : !(lim >= 0 && lim <= 50000) ? 'Auto-approve limit must be ₹0–₹50,000.' : null;
  const start = async () => {
    setBusy(true);
    try { onDone(await agentApi.setup({ rules, soft, mode, weeklyBudget: b, autoApproveLimit: lim, slot }, staples.map((s) => ({ category: s.category, name: s.name, dailyUse: s.dailyUse, daysOnHand: LEVELS.find((l) => l.id === picked[s.category])!.days })), gaps)); toast.show('Your grocery agent is set up'); }
    catch (e) { toast.show(errMsg(e), { kind: 'error' }); } finally { setBusy(false); }
  };
  return (
    <div className="page narrow">
      <PageHead eyebrow={`Set up · step ${step} of 3`} title="Your grocery agent" sub="It watches your staples, compares stores and reorders within your rules — you stay in charge." />
      <PhotoBanner photo={PHOTOS.breakfastSpread} height={130} />
      <SandboxBanner />
      {step === 1 && (
        <section className="glass card">
          <h2>Diet rules (never broken)</h2>
          <p className="small muted">Pre-filled from your profile. The agent will never buy anything that breaks these.</p>
          <div className="row">{DIET_RULES.map((r) => <button key={r.id} type="button" className="chip" aria-pressed={rules.includes(r.id)} onClick={() => setRules(toggle(rules, r.id))}>{r.label}</button>)}</div>
          <h2>Nice to have</h2>
          <div className="row">{SOFT_PREFS.map((r) => <button key={r.id} type="button" className="chip" aria-pressed={soft.includes(r.id)} onClick={() => setSoft(toggle(soft, r.id))}>{r.label}</button>)}</div>
          <button className="btn primary block" onClick={() => setStep(2)}>Next</button>
        </section>)}
      {step === 2 && (
        <section className="glass card">
          <h2>Staples to keep stocked</h2>
          <p className="small muted">Pick what you buy regularly and roughly how much you have now. The agent learns your real pace over time.</p>
          <ul className="list">{STARTER_STAPLES.map((s) => {
            const rule = blockedBy(s.category, rules); const on = !!picked[s.category] && !rule;
            if (rule) return <li key={s.category} className="frost card tight" style={{ opacity: 0.6 }}><span className="small"><b>{s.name}</b> — not allowed by your {DIET_RULES.find((r) => r.id === rule)!.label.toLowerCase()} rule</span></li>;
            return <li key={s.category} className="frost card tight">
              <label className="check" style={{ minHeight: 0, padding: 0 }}><input type="checkbox" checked={on} onChange={(e) => { const n = { ...picked }; if (e.target.checked) n[s.category] = 'some'; else delete n[s.category]; setPicked(n); }} /><b>{s.name}</b></label>
              {on && <div className="seg" role="group" aria-label={`How much ${s.name} you have`}>{LEVELS.map((l) => <button key={l.id} type="button" aria-pressed={picked[s.category] === l.id} onClick={() => setPicked({ ...picked, [s.category]: l.id })}>{l.label}</button>)}</div>}
            </li>; })}</ul>
          <div className="row"><button className="btn secondary grow" onClick={() => setStep(1)}>Back</button><button className="btn primary grow" disabled={!staples.length} onClick={() => setStep(3)}>Next</button></div>
        </section>)}
      {step === 3 && (
        <section className="glass card">
          <h2>How much should it do on its own?</h2>
          <div className="stack">{MODES.map((m) => <label key={m.id} className="list-row frost" style={{ cursor: 'pointer', borderColor: mode === m.id ? 'var(--green)' : undefined }}><input type="radio" name="mode" checked={mode === m.id} onChange={() => setMode(m.id)} style={{ width: 20, height: 20, accentColor: 'var(--green)' }} /><span className="txt"><b>{m.label} · {m.level}%</b><span>{m.blurb}</span></span></label>)}</div>
          <div className="grid2">
            <Field label="Weekly budget (₹)" error={moneyErr && !(b >= 200 && b <= 100000) ? moneyErr : null}>{(x) => <input {...x} className="input" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
            <Field label="Auto-approve up to (₹ per order)" hint={mode === 'semi' ? 'Bigger orders ask first.' : 'Used in semi-autonomous mode.'}>{(x) => <input {...x} className="input" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} />}</Field>
          </div>
          <div className="field"><span className="label" id="slot-l">Preferred delivery</span><div role="group" aria-labelledby="slot-l"><Seg label="Delivery slot" value={slot} onChange={setSlot} options={[{ id: 'morning', label: 'Morning' }, { id: 'afternoon', label: 'Afternoon' }, { id: 'evening', label: 'Evening' }]} light /></div></div>
          {gaps.length > 0 && <p className="small muted">From your diary, {gaps.map((g) => NUTRIENT[g].name.replace(/ \(.*\)/, '')).join(', ')} {gaps.length === 1 ? 'is' : 'are'} often under target — the agent may suggest a food for {gaps.length === 1 ? 'it' : 'them'}, always asking first.</p>}
          {moneyErr && <Notice kind="error">{moneyErr}</Notice>}
          <div className="row"><button className="btn secondary grow" onClick={() => setStep(2)}>Back</button><button className="btn primary grow" disabled={busy || !!moneyErr} onClick={start}>{busy ? 'Starting…' : 'Start my agent'}</button></div>
        </section>)}
    </div>
  );
}

// ───────── staples ─────────
function Pantry() {
  const { v, err, busy, act } = useAgent(); const [adding, setAdding] = useState(false); const [del, setDel] = useState<string | null>(null);
  if (err && !v) return <div className="page narrow"><Notice kind="error">{err}</Notice></div>;
  if (!v) return <div className="page narrow"><Spinner label="Loading staples…" /></div>;
  if (!v.enabled) { go('/agent'); return null; }
  const lead = v.prefs.leadDays;
  return (
    <div className="page narrow">
      <PageHead eyebrow="Grocery agent" title="Your staples" sub="How long each staple will last at your current pace." right={<button className="btn primary sm" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> Add</button>} />
      {v.pantry.length === 0 ? <Empty icon="pot" title="No staples yet" action={<button className="btn primary" onClick={() => setAdding(true)}>Add a staple</button>} /> : (
        <ul className="list">{v.pantry.map((p) => {
          const d = p.daysLeft ?? 99; const pct = Math.min(100, (d / 14) * 100); const store = p.preferredSku?.split(':')[0];
          return <li key={p.id} className="glass card tight">
            {blockedBy(p.category, v.prefs.rules) && <Notice kind="warn">Not bought: your {DIET_RULES.find((r) => r.id === blockedBy(p.category, v.prefs.rules))!.label.toLowerCase()} rule rules this out. Remove it, or change your rules.</Notice>}
            <div className="row between nowrap"><div className="item-main"><b>{p.name}</b><span className="small muted">{d <= lead ? 'Reordering soon' : `~${Math.round(d)} day${Math.round(d) === 1 ? '' : 's'} left`} · uses {Math.round(p.dailyUse * 100) / 100} pack/day{store ? ` · usual: ${v.stores.find((s) => s.id === store)?.name}` : ''}</span></div>
              <button className="icon-btn plain" onClick={() => setDel(p.id)} aria-label={`Remove ${p.name}`}><Icon name="trash" size={18} /></button></div>
            <div className={`bar ${d <= lead ? 'fat' : ''}`} role="progressbar" aria-label={`${p.name}: about ${Math.round(d)} days left`} aria-valuemin={0} aria-valuemax={14} aria-valuenow={Math.round(Math.min(d, 14))}><i style={{ width: `${pct}%` }} /></div>
            <div className="row"><button className="btn secondary sm" disabled={busy} onClick={() => void act(() => agentApi.patchStaple(p.id, { ranOut: true }), `${p.name}: pace updated`)}>It ran out</button>
              <button className="btn ghost sm" disabled={busy} onClick={() => void act(() => agentApi.patchStaple(p.id, { daysOnHand: 10 }), `${p.name} marked as stocked`)}>I just bought some</button></div>
          </li>; })}</ul>)}
      <p className="tiny muted">“It ran out” teaches the agent your real pace (it blends the new pace with the old one so one unusual week doesn’t throw it off).</p>
      {adding && <AddStaple existing={v.pantry.map((p) => p.category)} rules={v.prefs.rules} onClose={() => setAdding(false)} onAdd={async (b) => { if (await act(() => agentApi.addStaple(b), `${b.name} added`)) setAdding(false); }} />}
      {del && <ConfirmDialog title="Stop tracking this staple?" body="The agent won’t reorder it any more. Past orders aren’t affected." confirmLabel="Remove" onClose={() => setDel(null)} onConfirm={() => { const id = del; setDel(null); void act(() => agentApi.removeStaple(id), 'Staple removed'); }} />}
    </div>
  );
}
function AddStaple({ existing, rules, onAdd, onClose }: { existing: string[]; rules: DietRule[]; onAdd: (b: { category: string; name: string; dailyUse: number; daysOnHand: number }) => void; onClose: () => void }) {
  const opts = CATEGORIES.filter((c) => !existing.includes(c.id) && !blockedBy(c.id, rules)); const [cat, setCat] = useState(opts[0]?.id ?? ''); const [days, setDays] = useState('7'); const [have, setHave] = useState('3');
  const c = CATEGORIES.find((x) => x.id === cat); const d = Number(days), h = Number(have);
  const err = !(d >= 0.5 && d <= 60) ? 'One pack should last 0.5–60 days.' : !(h >= 0 && h <= 60) ? 'Days on hand must be 0–60.' : null;
  return (
    <Dialog title="Add a staple" onClose={onClose}>
      <Field label="Staple">{(x) => <select {...x} className="input" value={cat} onChange={(e) => setCat(e.target.value)}>{opts.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.size})</option>)}</select>}</Field>
      <Field label={`One ${c?.size ?? 'pack'} lasts about (days)`}>{(x) => <input {...x} className="input" inputMode="decimal" value={days} onChange={(e) => setDays(e.target.value)} />}</Field>
      <Field label="You have enough for (days)">{(x) => <input {...x} className="input" inputMode="decimal" value={have} onChange={(e) => setHave(e.target.value)} />}</Field>
      {err && <Notice kind="error">{err}</Notice>}
      <button className="btn primary" disabled={!!err || !c} onClick={() => c && onAdd({ category: c.id, name: c.name, dailyUse: Math.round((1 / d) * 1000) / 1000, daysOnHand: h })}>Add staple</button>
    </Dialog>
  );
}

// ───────── rules & settings ─────────
function AgentSettings() {
  const { v, err, busy, act } = useAgent(); const [p, setP] = useState<AgentPrefs | null>(null); const [caps, setCaps] = useState<{ perOrderCap: string; monthlyCap: string } | null>(null); const [reset, setReset] = useState(false);
  useEffect(() => { if (v && !p) { setP(v.prefs); setCaps({ perOrderCap: String(v.wallet.perOrderCap), monthlyCap: String(v.wallet.monthlyCap) }); } }, [v, p]);
  if (err && !v) return <div className="page narrow"><Notice kind="error">{err}</Notice></div>;
  if (!v || !p || !caps) return <div className="page narrow"><Spinner label="Loading…" /></div>;
  const toggle = <T,>(arr: T[], x: T) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  const W: [keyof AgentPrefs['weights'], string][] = [['freshness', 'Freshness & origin'], ['price', 'Price & discounts'], ['delivery', 'Delivery fits my slot'], ['carbon', 'Lower carbon footprint']];
  return (
    <div className="page narrow">
      <PageHead eyebrow="Grocery agent" title="Rules & settings" />
      <section className="glass card"><h2>Diet rules (never broken)</h2>
        <div className="row">{DIET_RULES.map((r) => <button key={r.id} type="button" className="chip" aria-pressed={p.rules.includes(r.id)} onClick={() => setP({ ...p, rules: toggle(p.rules, r.id) })}>{r.label}</button>)}</div>
        <h2>Nice to have</h2><div className="row">{SOFT_PREFS.map((r) => <button key={r.id} type="button" className="chip" aria-pressed={p.soft.includes(r.id)} onClick={() => setP({ ...p, soft: toggle(p.soft, r.id) })}>{r.label}</button>)}</div>
      </section>
      <section className="glass card"><h2>Money</h2>
        <div className="grid2">
          <Field label="Weekly budget (₹)">{(x) => <input {...x} className="input" inputMode="numeric" value={p.weeklyBudget} onChange={(e) => setP({ ...p, weeklyBudget: Number(e.target.value) || 0 })} />}</Field>
          <Field label="Auto-approve up to (₹/order)">{(x) => <input {...x} className="input" inputMode="numeric" value={p.autoApproveLimit} onChange={(e) => setP({ ...p, autoApproveLimit: Number(e.target.value) || 0 })} />}</Field>
          <Field label="Card per-order cap (₹)">{(x) => <input {...x} className="input" inputMode="numeric" value={caps.perOrderCap} onChange={(e) => setCaps({ ...caps, perOrderCap: e.target.value })} />}</Field>
          <Field label="Card monthly cap (₹)">{(x) => <input {...x} className="input" inputMode="numeric" value={caps.monthlyCap} onChange={(e) => setCaps({ ...caps, monthlyCap: e.target.value })} />}</Field>
        </div>
      </section>
      <section className="glass card"><h2>Delivery & timing</h2>
        <Seg label="Delivery slot" value={p.slot} onChange={(slot: Slot) => setP({ ...p, slot })} options={[{ id: 'morning', label: 'Morning' }, { id: 'afternoon', label: 'Afternoon' }, { id: 'evening', label: 'Evening' }]} light />
        <Field label={`Reorder when a staple has ${p.leadDays} day${p.leadDays === 1 ? '' : 's'} left`}>{(x) => <input {...x} type="range" min={1} max={7} step={1} value={p.leadDays} onChange={(e) => setP({ ...p, leadDays: Number(e.target.value) })} style={{ accentColor: 'var(--green)' }} />}</Field>
      </section>
      <section className="glass card"><h2>What matters when choosing a store</h2>
        <p className="tiny muted">Score = freshness + price + delivery − carbon, each weighted by you (0–5).</p>
        {W.map(([k, label]) => <Field key={k} label={`${label}: ${p.weights[k]}`}>{(x) => <input {...x} type="range" min={0} max={5} step={1} value={p.weights[k]} onChange={(e) => setP({ ...p, weights: { ...p.weights, [k]: Number(e.target.value) } })} style={{ accentColor: 'var(--green)' }} />}</Field>)}
      </section>
      <button className="btn primary block" disabled={busy} onClick={async () => { const ok1 = await act(() => agentApi.prefs(p)); const ok2 = ok1 && await act(() => agentApi.wallet({ perOrderCap: Number(caps.perOrderCap), monthlyCap: Number(caps.monthlyCap) }), 'Settings saved'); if (ok2) go('/agent'); }}>Save settings</button>
      <button className="btn danger-outline" onClick={() => setReset(true)}>Reset the agent (clears staples, orders and log)</button>
      {reset && <ConfirmDialog title="Reset the grocery agent?" body="This clears your staples, approvals, sandbox orders and activity log. It can’t be undone." confirmLabel="Reset" onClose={() => setReset(false)} onConfirm={async () => { setReset(false); if (await act(() => agentApi.reset(), 'Agent reset')) go('/agent'); }} />}
    </div>
  );
}

/** Compact briefing card for Today. */
export function BriefingCard() {
  const { isDemo } = useAuth(); const [v, setV] = useState<AgentView | null>(null);
  useEffect(() => { if (isDemo) return; agentApi.get().then(setV).catch(() => {}); }, [isDemo]);
  if (!v || !v.enabled) return null;
  return (
    <button className="glass glass-green card" style={{ textAlign: 'left', border: '1px solid rgba(255,255,255,.35)' }} onClick={() => go('/agent')}>
      <div className="row between nowrap"><span className="row nowrap" style={{ gap: 8 }}><Icon name="sun" size={18} /><b>Grocery agent</b></span><span className="row nowrap small" style={{ gap: 4 }}>{v.pending.length ? `${v.pending.length} to review` : 'All set'} <Icon name="chev" size={14} /></span></div>
      <p className="small">{v.briefing ?? 'Tap to see your staples and deliveries.'}</p>
    </button>
  );
}
