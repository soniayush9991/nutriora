import { useMemo, useState } from 'react';
import { addDays, dateRange, parseDateKey, periodStats, summarizeDays, toDateKey, todayKey, type DaySummary } from '../domain/calc';
import { num, shortDate } from '../domain/format';
import { NUTRIENT, NUTRIENTS, type NutrientKey } from '../domain/nutrients';
import { useNutri } from '../store/local';
import { Disclaimer, Empty, Field, Icon, PageHead, Progress, Seg } from './kit';
import { go } from './router';

function BarChart({ data, target, unit, label }: { data: { label: string; value: number; muted?: boolean }[]; target?: number; unit: string; label: string }) {
  const W = 340, H = 170, pl = 38, pr = 6, pt = 10, pb = 22;
  const max = Math.max(1, ...data.map((d) => d.value), target ?? 0) * 1.1; const iw = W - pl - pr, ih = H - pt - pb; const slot = iw / Math.max(1, data.length); const bw = Math.max(2, slot - (data.length > 40 ? 1 : 4));
  const y = (v: number) => pt + ih - (v / max) * ih; const every = Math.ceil(data.length / 6);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${label}. ${data.filter((d) => !d.muted).length} of ${data.length} days have data. See the table below for values.`}>
        {[0, 0.5, 1].map((t) => <g key={t}><line x1={pl} x2={W - pr} y1={y((max / 1.1) * t)} y2={y((max / 1.1) * t)} stroke="rgba(15,51,56,.15)" /><text x={pl - 4} y={y((max / 1.1) * t) + 3} textAnchor="end">{num((max / 1.1) * t)}</text></g>)}
        {data.map((d, i) => { const x = pl + slot * i + (slot - bw) / 2; return <g key={i}><rect x={x} y={y(d.value)} width={bw} height={Math.max(d.muted ? 2 : 0, pt + ih - y(d.value))} rx={Math.min(3, bw / 2)} fill={d.muted ? 'rgba(15,51,56,.18)' : '#0f766e'}><title>{`${d.label}: ${d.muted ? 'nothing logged' : `${num(d.value)} ${unit}`}`}</title></rect>{i % every === 0 && <text x={x + bw / 2} y={H - 6} textAnchor="middle">{d.label}</text>}</g>; })}
        {target ? <g><line x1={pl} x2={W - pr} y1={y(target)} y2={y(target)} stroke="#e8702a" strokeWidth="1.8" strokeDasharray="5 3" /><text x={W - pr} y={y(target) - 4} textAnchor="end" style={{ fill: '#b34f12', fontWeight: 600 }}>target {num(target)}</text></g> : null}
      </svg>
      <details><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: '.8125rem' }}>View chart data as a table</summary>
        <div className="table-wrap"><table className="table"><caption className="sr-only">{label}</caption><thead><tr><th>Day</th><th className="r">{unit}</th></tr></thead><tbody>{data.map((d, i) => <tr key={i}><td>{d.label}</td><td className="r">{d.muted ? '—' : num(d.value)}</td></tr>)}</tbody></table></div></details>
    </>
  );
}

type View = 'days' | 'calendar' | 'weeks' | 'months' | 'nutrient';
export function History() {
  const [view, setView] = useState<View>('days');
  return (
    <div className="page">
      <PageHead eyebrow="Progress" title="History & trends" />
      <div className="seg" role="tablist" aria-label="History view">
        {([['days', '14 days'], ['calendar', 'Calendar'], ['weeks', 'Weeks'], ['months', 'Months'], ['nutrient', 'Nutrient']] as const).map(([id, l]) => <button key={id} role="tab" aria-selected={view === id} onClick={() => setView(id)}>{l}</button>)}
      </div>
      {view === 'days' && <Days />}{view === 'calendar' && <Calendar />}{view === 'weeks' && <Periods kind="week" />}{view === 'months' && <Periods kind="month" />}{view === 'nutrient' && <NutrientTrend />}
      <p className="tiny muted" style={{ textAlign: 'center' }}>“Goal met” means calories within 90–110% of the target that applied on that day. Averages use days you logged. These are descriptions of your own tracking — not medical advice.</p>
      <Disclaimer />
    </div>
  );
}
function useDays(from: string, to: string): DaySummary[] {
  const { state } = useNutri();
  return useMemo(() => summarizeDays(dateRange(from, to), state.logs.filter((l) => l.date >= from && l.date <= to), state.targetsHistory), [from, to, state.logs, state.targetsHistory]);
}
const StatCards = ({ days }: { days: DaySummary[] }) => { const s = periodStats(days); return (
  <div className="grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
    <div className="glass macro-card"><span className="small muted">Days logged</span><b className="big-num" style={{ fontSize: '1.375rem' }}>{s.loggedDays}<span className="small muted">/{s.days}</span></b></div>
    <div className="glass macro-card"><span className="small muted">Avg calories</span><b className="big-num" style={{ fontSize: '1.375rem' }}>{s.loggedDays ? num(s.avg.kcal) : '—'}</b></div>
    <div className="glass macro-card"><span className="small muted">Goals met</span><b className="big-num" style={{ fontSize: '1.375rem' }}>{s.kcalMetDays}</b></div>
  </div>); };

function Days() {
  const to = todayKey(); const from = addDays(to, -13); const days = useDays(from, to); const { targets } = useNutri();
  const s = periodStats(days);
  if (s.loggedDays === 0) return <Empty icon="chart" title="No history yet" text="Log a few meals and your last 14 days will appear here." action={<button className="btn primary" onClick={() => go('/add')}>Add food</button>} />;
  return (
    <div className="cols">
      <div className="stack-lg"><StatCards days={days} />
        <section className="glass card"><h2>Calories, last 14 days</h2><BarChart unit="kcal" target={targets.kcal} label="Calories per day for the last 14 days" data={days.map((d) => ({ label: shortDate(d.date), value: d.totals.values.kcal, muted: !d.logged }))} /></section>
        <Patterns days={days} /></div>
      <ul className="list">{[...days].reverse().map((d) => (
        <li key={d.date}><button className="item-btn glass" style={{ borderRadius: 22 }} onClick={() => go(`/diary/${d.date}`)}>
          <span className="item-main"><b>{shortDate(d.date)}{d.date === to ? ' · Today' : ''}</b>{d.logged ? <span className="small muted">P {num(d.totals.values.protein)} · C {num(d.totals.values.carbs)} · F {num(d.totals.values.fat)} g</span> : <span className="small muted">Nothing logged</span>}
            {d.logged && <Progress value={d.totals.values.kcal} max={d.targets.kcal} label={`Calories ${shortDate(d.date)}`} cls="thin" />}</span>
          <span className="item-end">{d.logged ? num(d.totals.values.kcal) : '—'}<small>{d.kcalMet ? '✓ goal met' : 'kcal'}</small></span></button></li>))}</ul>
    </div>
  );
}
function Patterns({ days }: { days: DaySummary[] }) {
  const s = periodStats(days); const nm = (k: NutrientKey) => NUTRIENT[k].name;
  return (
    <section className="glass card"><h2>Patterns</h2>
      {s.loggedDays < 3 ? <p className="small muted">Log at least 3 days to see patterns.</p> : <>
        <p><b>Often below your target:</b> {s.below.length ? s.below.map(nm).join(', ') : 'none'}</p>
        <p><b>Often above your target:</b> {s.above.length ? s.above.map(nm).join(', ') : 'none'}</p>
        <p className="tiny muted">“Often” = on 70%+ of days with complete data (below 70% or above 110% of that day’s target). It describes your tracking against targets you set; it is not a health finding.</p>
        {s.unjudged.length > 0 && <p className="tiny muted">Not judged — too few days where every logged food had data: {s.unjudged.map(nm).join(', ')}.</p>}</>}
      {s.incomplete.length > 0 && <p className="tiny muted">* Some foods had no data for: {s.incomplete.map(nm).join(', ')} — averages for those may be low.</p>}
    </section>);
}
function Calendar() {
  const { state } = useNutri(); const today = todayKey(); const [month, setMonth] = useState(today.slice(0, 7));
  const [y, m] = month.split('-').map(Number); const first = `${month}-01`; const last = toDateKey(new Date(y, m, 0));
  const days = useDays(first, last); const lead = (parseDateKey(first).getDay() + 6) % 7;
  const label = new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  void state;
  return (
    <div className="cols">
      <section className="glass card"><div className="row between"><button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}><Icon name="left" /></button><h2>{label}</h2><button className="icon-btn" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => shift(1)}><Icon name="right" /></button></div>
        <div className="cal" role="grid" aria-label={`Calendar for ${label}`}>
          {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} className="cal-h" role="columnheader">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
          {days.map((d) => <button key={d.date} role="gridcell" disabled={d.date > today} className={`cal-d ${d.logged ? 'logged' : ''} ${d.kcalMet ? 'met' : ''} ${d.date === today ? 'today' : ''}`} onClick={() => go(`/diary/${d.date}`)} aria-label={`${shortDate(d.date)}: ${d.logged ? `${Math.round(d.totals.values.kcal)} kilocalories${d.kcalMet ? ', calorie goal met' : ''}` : 'nothing logged'}`}>
            <span>{Number(d.date.slice(8))}</span>{d.logged && <small>{d.kcalMet ? '✓' : Math.round(d.totals.values.kcal)}</small>}</button>)}
        </div>
        <p className="tiny muted">Shaded = something logged. Outlined with ✓ = calories within 90–110% of that day’s target. Today has an orange inner ring.</p></section>
      <div className="stack-lg"><StatCards days={days.filter((d) => d.date <= today)} /><Patterns days={days.filter((d) => d.date <= today)} /></div>
    </div>
  );
}
const weekStart = (d: string) => { const dt = parseDateKey(d); return addDays(d, -((dt.getDay() + 6) % 7)); };
function Periods({ kind }: { kind: 'week' | 'month' }) {
  const today = todayKey(); const { targets } = useNutri();
  const buckets = useMemo(() => {
    const out: { label: string; from: string; to: string }[] = [];
    if (kind === 'week') { let s = weekStart(today); for (let i = 0; i < 8; i++) { out.unshift({ label: `Week of ${shortDate(s)}`, from: s, to: addDays(s, 6) > today ? today : addDays(s, 6) }); s = addDays(s, -7); } }
    else { const t = parseDateKey(today); for (let i = 0; i < 6; i++) { const d = new Date(t.getFullYear(), t.getMonth() - i, 1); const e = new Date(d.getFullYear(), d.getMonth() + 1, 0); out.unshift({ label: d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }), from: toDateKey(d), to: toDateKey(e) > today ? today : toDateKey(e) }); } }
    return out;
  }, [kind, today]);
  const days = useDays(buckets[0].from, today);
  const rows = buckets.map((b) => { const ds = days.filter((d) => d.date >= b.from && d.date <= b.to); return { ...b, ds, s: periodStats(ds) }; });
  if (rows.every((r) => r.s.loggedDays === 0)) return <Empty icon="chart" title={`No ${kind === 'week' ? 'weekly' : 'monthly'} data yet`} text="Reports appear once you’ve logged some days." />;
  const latest = rows[rows.length - 1];
  return (
    <div className="cols">
      <div className="stack-lg">
        <section className="glass card"><h2>Average calories per logged day</h2><BarChart unit="kcal" target={targets.kcal} label={`Average calories by ${kind}`} data={rows.map((r) => ({ label: kind === 'week' ? shortDate(r.from) : r.label, value: r.s.avg.kcal, muted: r.s.loggedDays === 0 }))} /></section>
        <Patterns days={latest.ds} /><p className="tiny muted">Patterns above use the latest {kind}.</p></div>
      <div className="table-wrap glass card"><table className="table"><caption className="sr-only">{kind === 'week' ? 'Weekly' : 'Monthly'} averages</caption><thead><tr><th>{kind === 'week' ? 'Week' : 'Month'}</th><th className="r">Days</th><th className="r">kcal</th><th className="r">P / C / F g</th><th className="r">Goals met</th></tr></thead>
        <tbody>{[...rows].reverse().map((r) => <tr key={r.from}><td>{r.label}</td><td className="r">{r.s.loggedDays}/{r.s.days}</td><td className="r">{r.s.loggedDays ? num(r.s.avg.kcal) : '—'}</td><td className="r">{r.s.loggedDays ? `${num(r.s.avg.protein)} / ${num(r.s.avg.carbs)} / ${num(r.s.avg.fat)}` : '—'}</td><td className="r">{r.s.kcalMetDays}</td></tr>)}</tbody></table></div>
    </div>
  );
}
function NutrientTrend() {
  const { state } = useNutri(); const today = todayKey(); const [k, setK] = useState<NutrientKey>('protein'); const [span, setSpan] = useState<'30' | '90'>('30');
  const from = addDays(today, -(Number(span) - 1)); const days = useDays(from, today); const n = NUTRIENT[k]; const logged = days.filter((d) => d.logged);
  const target = state.targetsHistory.length ? days[days.length - 1].targets[k] : n.defaultTarget; const avg = logged.length ? logged.reduce((s, d) => s + d.totals.values[k], 0) / logged.length : 0;
  const incomplete = logged.some((d) => d.totals.incomplete[k] > 0);
  return (
    <div className="cols">
      <div className="stack-lg">
        <Field label="Nutrient">{(p) => <select {...p} className="input" value={k} onChange={(e) => setK(e.target.value as NutrientKey)}>{NUTRIENTS.map((x) => <option key={x.key} value={x.key}>{x.name} ({x.unit})</option>)}</select>}</Field>
        <Seg label="Range" value={span} onChange={setSpan} options={[{ id: '30', label: '30 days' }, { id: '90', label: '90 days' }]} />
        {logged.length === 0 ? <Empty icon="chart" title="No data in this range" /> : <section className="glass card"><h2>{n.name} per day</h2><BarChart unit={n.unit} target={target} label={`${n.name} per day over ${span} days`} data={days.map((d) => ({ label: shortDate(d.date), value: d.totals.values[k], muted: !d.logged }))} /></section>}
      </div>
      {logged.length > 0 && <div className="grid2"><div className="glass macro-card"><span className="small muted">Average per logged day{incomplete ? ' *' : ''}</span><b className="big-num" style={{ fontSize: '1.375rem' }}>{num(avg)} <span className="small muted">{n.unit}</span></b></div><div className="glass macro-card"><span className="small muted">Current target{n.kind === 'limit' ? ' (limit)' : ''}</span><b className="big-num" style={{ fontSize: '1.375rem' }}>{num(target)} <span className="small muted">{n.unit}</span></b></div>
        <div className="glass macro-card"><span className="small muted">Lowest – highest</span><b>{num(Math.min(...logged.map((d) => d.totals.values[k])))} – {num(Math.max(...logged.map((d) => d.totals.values[k])))} {n.unit}</b></div><div className="glass macro-card"><span className="small muted">Days logged</span><b>{logged.length}/{days.length}</b></div>
        {incomplete && <p className="tiny muted span" style={{ gridColumn: '1 / -1' }}>* Some foods have no data for this nutrient, so totals may be low.</p>}</div>}
    </div>
  );
}
