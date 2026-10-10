import { useCallback, useEffect, useMemo, useState } from 'react';
import { addDays, isValidDateKey, sumLogs, todayKey } from '../domain/calc';
import { longDate, num } from '../domain/format';
import { ACTIVITY_TYPES, estimateBurn, type ActivityRecord } from '../domain/wellness';
import { errMsg } from '../store/api';
import { useNutri } from '../store/local';
import { useWellness } from '../store/wellness';
import { Dialog, Empty, Field, Icon, Notice, PageHead, Spinner, useToast } from './kit';
import { back } from './router';

const SAMPLES = [
  { from: 'Strava' as const, name: 'Morning run', type: 'run', minutes: 30, kcal: 240 },
  { from: 'Nike' as const, name: 'Evening walk', type: 'walk', minutes: 25, kcal: 95 },
];

export function Activity() {
  const w = useWellness(); const { state } = useNutri(); const toast = useToast();
  const [date, setDate] = useState(todayKey()); const [items, setItems] = useState<ActivityRecord[] | null>(null); const [err, setErr] = useState<string | null>(null); const [adding, setAdding] = useState(false);
  const load = useCallback(() => { setErr(null); w.listActivities().then(setItems).catch((e) => { setErr(errMsg(e)); setItems([]); }); }, [w]);
  useEffect(load, [load]);
  const day = useMemo(() => (items ?? []).filter((a) => a.date === date), [items, date]);
  const mins = day.reduce((s, a) => s + a.minutes, 0), burn = day.reduce((s, a) => s + a.kcal, 0);
  const intake = useMemo(() => sumLogs(state.logs.filter((l) => l.date === date)).values.kcal, [state.logs, date]);
  const add = async (a: Omit<ActivityRecord, 'id'>) => { try { const r = await w.addActivity(a); setItems((x) => [r, ...(x ?? [])]); toast.show('Activity added'); return true; } catch (e) { toast.show(errMsg(e), { kind: 'error' }); return false; } };
  const del = async (a: ActivityRecord) => { try { await w.deleteActivity(a.id); setItems((x) => (x ?? []).filter((r) => r.id !== a.id)); toast.show('Activity removed'); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } };
  return (
    <div className="page narrow">
      <PageHead eyebrow="Movement" title="Physical activity" onBack={() => back('/')} />
      <div className="row between"><button className="icon-btn" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="left" /></button>
        <Field label="Date">{(p) => <input {...p} className="input" type="date" max={todayKey()} value={date} onChange={(e) => isValidDateKey(e.target.value) && setDate(e.target.value)} />}</Field>
        <button className="icon-btn" aria-label="Next day" disabled={date >= todayKey()} onClick={() => setDate(addDays(date, 1))}><Icon name="right" /></button></div>
      <section className="glass card" aria-label="Daily activity summary">
        <h2>{longDate(date)}</h2>
        <div className="grid2"><div><span className="big-num">{num(mins)}</span><span className="muted"> min</span></div><div><span className="big-num">{num(burn)}</span><span className="muted"> kcal burned</span></div></div>
        <p className="small muted">Food intake that day: {num(intake)} kcal. Intake and activity are shown separately — your calorie target isn’t changed, because it already allows for your usual activity level.</p>
        <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={18} /> Add activity</button>
      </section>
      {w.demo && <Notice kind="info">Demo records live in this tab only and disappear on reload.</Notice>}
      {err && <Notice kind="error">{err} <button className="btn link" onClick={load}>Try again</button></Notice>}
      {items === null ? <Spinner label="Loading activity…" /> : day.length === 0 ? <Empty icon="run" title="No activity logged" text="Add a workout or walk for this day." /> : (
        <ul className="list">{day.map((a) => (
          <li key={a.id} className="glass card tight"><div className="row between nowrap"><div className="item-main"><b>{a.name}</b><span className="small muted">{ACTIVITY_TYPES.find((t) => t.id === a.type)?.label} · {a.minutes} min · ≈ {num(a.kcal)} kcal</span><span><span className={`pill ${a.source === 'sample' ? 'warn' : 'grey'}`}>{a.source === 'sample' ? `Sample from ${a.sampleFrom} demo` : 'Entered by you'}</span></span></div>
            <button className="icon-btn plain" aria-label={`Delete ${a.name}`} onClick={() => del(a)}><Icon name="trash" /></button></div></li>))}</ul>)}
      <section className="stack" aria-label="Connected apps (demo)"><h2>Fitness apps</h2>
        <Notice kind="warn"><b>Demo — not connected.</b> Nutriora can’t import from Strava or Nike yet. These cards add clearly labelled sample workouts so you can see how it would look.</Notice>
        {SAMPLES.map((s) => (
          <div key={s.from} className="glass card tight"><div className="row between"><b>{s.from}</b><span className="pill warn">Demo — not connected</span></div><p className="small muted">Sample: {s.name}, {s.minutes} min, {s.kcal} kcal</p>
            <button className="btn secondary sm" onClick={() => add({ date, name: s.name, type: s.type, minutes: s.minutes, kcal: s.kcal, source: 'sample', sampleFrom: s.from })}>Add sample workout to {date === todayKey() ? 'today' : 'this day'}</button></div>))}
      </section>
      {adding && <AddActivity date={date} weight={state.profile.weightKg} onClose={() => setAdding(false)} onAdd={async (a) => { if (await add(a)) setAdding(false); }} />}
    </div>
  );
}
function AddActivity({ date, weight, onAdd, onClose }: { date: string; weight?: number; onAdd: (a: Omit<ActivityRecord, 'id'>) => void; onClose: () => void }) {
  const [type, setType] = useState('walk'); const [name, setName] = useState(''); const [min, setMin] = useState('30'); const [kcal, setKcal] = useState(''); const [touched, setTouched] = useState(false);
  const m = Number(min); const est = weight && m > 0 ? estimateBurn(type, m, weight) : undefined;
  const k = kcal.trim() === '' ? est : Number(kcal);
  const label = ACTIVITY_TYPES.find((t) => t.id === type)!.label;
  const e = { name: !(name.trim() || label) ? 'Enter a name.' : null, min: !(m >= 1 && m <= 1440) ? 'Duration must be 1–1,440 minutes.' : null, kcal: k === undefined ? 'Enter calories burned, or add your weight in Profile for an estimate.' : !(k >= 0 && k <= 10000) ? 'Enter 0–10,000.' : null };
  return (
    <Dialog title="Add activity" description="Calories burned are rough estimates." onClose={onClose}>
      <form className="stack-lg" noValidate onSubmit={(ev) => { ev.preventDefault(); setTouched(true); if (e.name || e.min || e.kcal) return; onAdd({ date, name: name.trim() || label, type, minutes: m, kcal: k!, source: 'manual' }); }}>
        <Field label="Type">{(p) => <select {...p} className="input" value={type} onChange={(x) => setType(x.target.value)}>{ACTIVITY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select>}</Field>
        <Field label="Name (optional)">{(p) => <input {...p} className="input" value={name} onChange={(x) => setName(x.target.value)} placeholder={label} />}</Field>
        <Field label="Duration (minutes)" error={touched ? e.min : null}>{(p) => <input {...p} className="input" inputMode="numeric" value={min} onChange={(x) => setMin(x.target.value)} />}</Field>
        <Field label="Calories burned (estimate)" error={touched ? e.kcal : null} hint={est !== undefined ? `Suggested ≈ ${est} kcal from your weight — type a number to override.` : 'Add your weight in Profile for a suggested estimate.'}>{(p) => <input {...p} className="input" inputMode="numeric" value={kcal} placeholder={est !== undefined ? String(est) : ''} onChange={(x) => setKcal(x.target.value)} />}</Field>
        <button className="btn primary block">Add activity</button>
      </form>
    </Dialog>
  );
}
