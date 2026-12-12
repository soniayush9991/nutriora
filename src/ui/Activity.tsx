import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { addDays, isValidDateKey, sumLogs, todayKey } from '../domain/calc';
import { longDate, num, shortDate } from '../domain/format';
import { ACTIVITY_TYPES, estimateBurn, type ActivityRecord } from '../domain/wellness';
import { errMsg } from '../store/api';
import { useNutri } from '../store/local';
import { useWellness } from '../store/wellness';
import { Dialog, Empty, Field, Icon, Notice, PageHead, Spinner, useToast } from './kit';

const SAMPLES = [
  { from: 'Strava' as const, name: 'Morning run', type: 'run', minutes: 30, kcal: 240 },
  { from: 'Nike' as const, name: 'Evening walk', type: 'walk', minutes: 25, kcal: 95 },
];

export function Activity() {
  const w = useWellness(); const { state } = useNutri(); const toast = useToast();
  const [date, setDate] = useState(todayKey()); const [items, setItems] = useState<ActivityRecord[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const [all, setAll] = useState(false); const [menu, setMenu] = useState<ActivityRecord | null>(null);
  const load = useCallback(() => { setErr(null); w.listActivities().then(setItems).catch((e) => { setErr(errMsg(e)); setItems([]); }); }, [w]);
  useEffect(load, [load]);
  const day = useMemo(() => (items ?? []).filter((a) => a.date === date), [items, date]);
  const list = all ? items ?? [] : day;
  const burn = day.reduce((s, a) => s + a.kcal, 0);
  const intake = useMemo(() => sumLogs(state.logs.filter((l) => l.date === date)).values.kcal, [state.logs, date]);
  const add = async (a: Omit<ActivityRecord, 'id'>) => { try { const r = await w.addActivity(a); setItems((x) => [r, ...(x ?? [])]); toast.show('Activity saved'); return true; } catch (e) { toast.show(errMsg(e), { kind: 'error' }); return false; } };
  const del = async (a: ActivityRecord) => { try { await w.deleteActivity(a.id); setItems((x) => (x ?? []).filter((r) => r.id !== a.id)); toast.show('Activity removed'); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } };
  const label = new Date(date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  return (
    <div className="page narrow">
      <PageHead eyebrow="Movement" title="Physical activity" sub="Log your activity and see estimated calories burned." right={<span style={{ color: 'var(--green)' }} aria-hidden="true"><Icon name="run" size={40} /></span>} />
      <div className="row nowrap">
        <button className="icon-btn frost" style={{ width: 48, height: 48 }} aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="left" /></button>
        <label className="glass grow row nowrap" style={{ borderRadius: 999, justifyContent: 'center', minHeight: 48, padding: '0 12px', position: 'relative' }}>
          <Icon name="cal" size={18} /><b>{label}</b>
          <input type="date" aria-label="Choose date" max={todayKey()} value={date} onChange={(e) => isValidDateKey(e.target.value) && setDate(e.target.value)} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
        </label>
        <button className="icon-btn frost" style={{ width: 48, height: 48 }} aria-label="Next day" disabled={date >= todayKey()} onClick={() => setDate(addDays(date, 1))}><Icon name="right" /></button>
      </div>
      <div className="grid2">
        <div className="glass tile"><span className="row nowrap" style={{ gap: 6 }}><span style={{ color: '#ef6c2d' }}><Icon name="flame" size={20} /></span><span className="label">Food intake</span></span><span className="val">{num(intake)} kcal</span></div>
        <div className="glass tile"><span className="row nowrap" style={{ gap: 6 }}><span style={{ color: 'var(--green)' }}><Icon name="run" size={20} /></span><span className="label">Activity (est.)</span></span><span className="val">{num(burn)} kcal</span></div>
      </div>
      <div className="glass card tight row nowrap" style={{ alignItems: 'flex-start' }}><span style={{ color: 'var(--green)' }}><Icon name="info" size={20} /></span><p className="small">Exercise is shown separately; your food targets aren’t increased automatically, because they already allow for your usual activity level.</p></div>
      {w.demo && <Notice kind="info">Demo records live in this tab only and disappear on reload.</Notice>}
      <LogForm date={date} weight={state.profile.weightKg} onAdd={add} />
      <section className="stack">
        <div className="row between"><h2>Your activities</h2><button className="btn link" onClick={() => setAll(!all)}>{all ? `Only ${shortDate(date)}` : 'View all'} <Icon name="arrow" size={16} /></button></div>
        {err && <Notice kind="error">{err} <button className="btn link" onClick={load}>Try again</button></Notice>}
        {items === null ? <Spinner label="Loading activity…" /> : list.length === 0 ? <Empty icon="run" title={all ? 'No activity yet' : `Nothing logged for ${shortDate(date)}`} /> : (
          <ul className="list">{list.map((a) => (
            <li key={a.id} className="item-btn glass">
              <span className="thumb sm" style={{ color: 'var(--green)' }} aria-hidden="true"><Icon name="run" size={22} /></span>
              <span className="item-main"><b>{a.name}</b><span className="small muted">{all ? `${shortDate(a.date)} · ` : ''}{a.minutes} min · {num(a.kcal)} kcal</span>{a.source === 'sample' && <span><span className="pill amber">Sample · {a.sampleFrom} demo, not imported</span></span>}</span>
              <button className="icon-btn plain" aria-label={`Options for ${a.name}`} onClick={() => setMenu(a)}><Icon name="dots" /></button>
            </li>))}</ul>)}
      </section>
      <details className="glass card tight"><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontWeight: 700, cursor: 'pointer' }}>Sample workouts (demo — not connected)</summary>
        <p className="small muted">These add clearly labelled sample entries so you can see how imported workouts would look. Nothing is connected to Strava or Nike.</p>
        {SAMPLES.map((s) => <button key={s.from} className="btn secondary sm" onClick={() => add({ date, name: s.name, type: s.type, minutes: s.minutes, kcal: s.kcal, source: 'sample', sampleFrom: s.from })}>Add {s.from} sample: {s.name}, {s.minutes} min</button>)}
      </details>
      {menu && <Dialog title={menu.name} description={`${longDate(menu.date)} · ${menu.minutes} min · ≈ ${num(menu.kcal)} kcal`} onClose={() => setMenu(null)}><button className="btn danger-outline" onClick={() => { void del(menu); setMenu(null); }}><Icon name="trash" size={18} /> Delete activity</button></Dialog>}
    </div>
  );
}

function LogForm({ date, weight, onAdd }: { date: string; weight?: number; onAdd: (a: Omit<ActivityRecord, 'id'>) => Promise<boolean> }) {
  const [type, setType] = useState('walk'); const [name, setName] = useState(''); const [min, setMin] = useState('30'); const [kcal, setKcal] = useState(''); const [touched, setTouched] = useState(false); const [busy, setBusy] = useState(false);
  const m = Number(min); const est = weight && m > 0 ? estimateBurn(type, m, weight) : undefined; const k = kcal.trim() === '' ? est : Number(kcal);
  const tLabel = ACTIVITY_TYPES.find((t) => t.id === type)!.label;
  const e = { min: !(m >= 1 && m <= 1440) ? '1–1,440 minutes' : null, kcal: k === undefined ? 'Enter calories, or add your weight in Profile for an estimate' : !(k >= 0 && k <= 10000) ? '0–10,000' : null };
  const submit = async (ev: FormEvent) => { ev.preventDefault(); setTouched(true); if (e.min || e.kcal) return; setBusy(true); if (await onAdd({ date, name: name.trim() || tLabel, type, minutes: m, kcal: k!, source: 'manual' })) { setName(''); setKcal(''); setTouched(false); } setBusy(false); };
  return (
    <form className="glass card" onSubmit={submit} noValidate>
      <h2>Log activity</h2>
      <div className="row nowrap" style={{ alignItems: 'flex-end' }}>
        <span className="thumb sm" style={{ color: 'var(--green)' }} aria-hidden="true"><Icon name="run" size={22} /></span>
        <div className="grow"><Field label="Activity">{(p) => <select {...p} className="input" value={type} onChange={(x) => setType(x.target.value)}>{ACTIVITY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>}</Field></div>
      </div>
      <Field label="Name (optional)">{(p) => <input {...p} className="input" value={name} onChange={(x) => setName(x.target.value)} placeholder={`e.g. Evening ${tLabel.toLowerCase()}`} maxLength={80} />}</Field>
      <div className="grid2">
        <Field label="Duration (minutes)" error={touched ? e.min : null}>{(p) => <input {...p} className="input" inputMode="numeric" value={min} onChange={(x) => setMin(x.target.value)} />}</Field>
        <Field label="Calories burned" error={touched ? e.kcal : null}>{(p) => <input {...p} className="input" inputMode="numeric" value={kcal} placeholder={est !== undefined ? String(est) : ''} onChange={(x) => setKcal(x.target.value)} />}</Field>
      </div>
      <p className="tiny muted">{est !== undefined ? `Suggested ≈ ${est} kcal from your weight and a typical intensity — type a number to override.` : 'Add your weight in Profile to get a suggested estimate.'}</p>
      <button className="btn primary block" disabled={busy}><Icon name="plus" size={18} /> Save activity</button>
    </form>
  );
}
