import { useEffect, useMemo, useState } from 'react';
import { addDays, dateRange, parseDateKey, periodStats, summarizeDays, toDateKey, todayKey, type DaySummary } from '../domain/calc';
import { num, shortDate } from '../domain/format';
import { NUTRIENT, NUTRIENTS, type NutrientKey } from '../domain/nutrients';
import type { ActivityRecord } from '../domain/wellness';
import { useNutri } from '../store/local';
import { useWellness } from '../store/wellness';
import { Disclaimer, Empty, Field, Icon, PageHead, Seg, Tabs } from './kit';
import { go } from './router';

export function BarChart({ data, target, unit, label, compact }: { data: { label: string; value: number; muted?: boolean }[]; target?: number; unit: string; label: string; compact?: boolean }) {
  const W = 340, H = compact ? 150 : 180, pl = 34, pr = 6, pt = 12, pb = 22;
  const max = Math.max(1, ...data.map((d) => d.value), target ?? 0) * 1.12; const iw = W - pl - pr, ih = H - pt - pb; const slot = iw / Math.max(1, data.length); const bw = Math.max(2, Math.min(16, slot * 0.62));
  const y = (v: number) => pt + ih - (v / max) * ih; const every = Math.ceil(data.length / 5);
  const ticks = [0, 0.33, 0.66, 1].map((t) => (max / 1.12) * t);
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={`${label}. ${data.filter((d) => !d.muted).length} of ${data.length} periods have data. A table of values follows.`}>
        <defs><linearGradient id="barg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8bc34a" /><stop offset="1" stopColor="#4caf50" /></linearGradient></defs>
        {ticks.map((v, i) => <g key={i}><text x={pl - 6} y={y(v) + 3} textAnchor="end">{v >= 1000 ? `${num(v / 1000)}k` : num(v)}</text></g>)}
        {data.map((d, i) => { const x = pl + slot * i + (slot - bw) / 2; return <g key={i}><rect x={x} y={y(d.value)} width={bw} height={Math.max(d.muted ? 3 : 0, pt + ih - y(d.value))} rx={Math.min(4, bw / 2)} fill={d.muted ? 'rgba(19,40,26,.14)' : 'url(#barg)'}><title>{`${d.label}: ${d.muted ? 'nothing logged' : `${num(d.value)} ${unit}`}`}</title></rect>{i % every === 0 && <text x={x + bw / 2} y={H - 6} textAnchor="middle">{d.label}</text>}</g>; })}
        {target ? <line x1={pl} x2={W - pr} y1={y(target)} y2={y(target)} stroke="#1f5f24" strokeWidth="1.4" strokeDasharray="5 4" /> : null}
      </svg>
      <details><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer', fontSize: '.8125rem', fontWeight: 600 }}>View chart data as a table</summary>
        <div className="table-wrap"><table className="table"><caption className="sr-only">{label}</caption><thead><tr><th>Period</th><th className="r">{unit}</th></tr></thead><tbody>{data.map((d, i) => <tr key={i}><td>{d.label}</td><td className="r">{d.muted ? '—' : num(d.value)}</td></tr>)}</tbody></table></div></details>
    </>
  );
}

function useDays(from: string, to: string): DaySummary[] {
  const { state } = useNutri();
  return useMemo(() => summarizeDays(dateRange(from, to), state.logs.filter((l) => l.date >= from && l.date <= to), state.targetsHistory), [from, to, state.logs, state.targetsHistory]);
}
function useActivities(): ActivityRecord[] {
  const w = useWellness(); const [items, setItems] = useState<ActivityRecord[]>([]);
  useEffect(() => { let live = true; w.listActivities().then((x) => live && setItems(x)).catch(() => {}); return () => { live = false; }; }, [w]);
  return items;
}

type View = 'trends' | 'calendar';
export function History() {
  const [view, setView] = useState<View>('trends');
  return (
    <div className="page">
      <PageHead eyebrow="Your patterns" title="History & trends" />
      <div className="narrow" style={{ width: '100%' }}><Tabs label="History view" value={view} onChange={setView} options={[{ id: 'trends', label: 'Trends', icon: 'chart' }, { id: 'calendar', label: 'Calendar', icon: 'cal' }]} /></div>
      {view === 'trends' ? <Trends /> : <Calendar />}
      <p className="tiny muted" style={{ textAlign: 'center' }}>“Goal met” means calories within 90–110% of the target that applied on that day. Averages use days you logged. These describe your own tracking — not medical advice.</p>
      <Disclaimer />
    </div>
  );
}

type Range = 'week' | 'month' | 'quarter' | 'year';
const SPAN: Record<Range, number> = { week: 7, month: 30, quarter: 91, year: 365 };
function Delta({ now, prev, unit }: { now: number; prev: number; unit: string }) {
  if (!prev || !now) return <span className="tiny muted">No earlier data to compare</span>;
  const d = ((now - prev) / prev) * 100;
  return <span className="tiny muted">{d >= 0 ? '+' : '−'}{num(Math.abs(d))}% vs. previous period<span className="sr-only"> ({num(prev)} {unit})</span></span>;
}

function Trends() {
  const { targets } = useNutri(); const today = todayKey(); const [range, setRange] = useState<Range>('month'); const acts = useActivities();
  const n = SPAN[range]; const from = addDays(today, -(n - 1)); const pFrom = addDays(from, -n); const pTo = addDays(from, -1);
  const days = useDays(from, today); const prevDays = useDays(pFrom, pTo);
  const s = periodStats(days); const ps = periodStats(prevDays);
  const actAvg = (a: string, b: string) => { const xs = acts.filter((x) => x.date >= a && x.date <= b); const ds = new Set(xs.map((x) => x.date)).size; return ds ? xs.reduce((t, x) => t + x.kcal, 0) / ds : 0; };
  const actNow = actAvg(from, today), actPrev = actAvg(pFrom, pTo);
  // bucket: days for week/month, weeks for 3 months, months for a year
  const buckets = useMemo(() => {
    if (range === 'week' || range === 'month') return days.map((d) => ({ label: shortDate(d.date), value: d.totals.values.kcal, muted: !d.logged }));
    const groups = new Map<string, DaySummary[]>();
    for (const d of days) { const k = range === 'quarter' ? addDays(d.date, -((parseDateKey(d.date).getDay() + 6) % 7)) : d.date.slice(0, 7); groups.set(k, [...(groups.get(k) ?? []), d]); }
    return [...groups].map(([k, ds]) => { const l = ds.filter((d) => d.logged); return { label: range === 'quarter' ? shortDate(k) : parseDateKey(k + '-01').toLocaleDateString('en-IN', { month: 'short' }), value: l.length ? l.reduce((t, d) => t + d.totals.values.kcal, 0) / l.length : 0, muted: !l.length }; });
  }, [days, range]);
  const pK = s.avg.protein * 4, cK = s.avg.carbs * 4, fK = s.avg.fat * 9, tot = pK + cK + fK;
  if (s.loggedDays === 0) return <><Seg light label="Range" value={range} onChange={setRange} options={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'quarter', label: '3 Months' }, { id: 'year', label: 'Year' }]} /><Empty icon="chart" title="No history in this range" text="Log a few meals and your trends will appear here." action={<button className="btn primary" onClick={() => go('/add')}>Add food</button>} /></>;
  return (
    <div className="cols">
      <div className="stack-lg">
        <Seg light label="Range" value={range} onChange={setRange} options={[{ id: 'week', label: 'Week' }, { id: 'month', label: 'Month' }, { id: 'quarter', label: '3 Months' }, { id: 'year', label: 'Year' }]} />
        <div className="grid2">
          <div className="glass tile"><span className="row nowrap" style={{ gap: 6 }}><span style={{ color: '#ef6c2d' }}><Icon name="flame" size={20} /></span><span className="label">Avg. intake</span></span><span className="val">{num(s.avg.kcal)} kcal</span><Delta now={s.avg.kcal} prev={ps.avg.kcal} unit="kcal" /></div>
          <div className="glass tile"><span className="row nowrap" style={{ gap: 6 }}><span style={{ color: 'var(--green)' }}><Icon name="run" size={20} /></span><span className="label">Avg. activity</span></span><span className="val">{actNow ? `${num(actNow)} kcal` : '—'}</span>{actNow ? <Delta now={actNow} prev={actPrev} unit="kcal" /> : <a className="tiny" href="#/activity">Log activity</a>}</div>
        </div>
        <section className="glass card">
          <div className="row between"><h2>Calorie intake</h2><span className="small">Goal: {num(targets.kcal)} kcal</span></div>
          <BarChart unit="kcal" target={targets.kcal} label={`Calorie intake, ${range === 'quarter' ? 'weekly averages over 3 months' : range === 'year' ? 'monthly averages over a year' : `last ${n} days`}`} data={buckets} />
          <p className="tiny muted">{s.loggedDays} of {s.days} days logged · goal met on {s.kcalMetDays}. Dashed line = current goal.</p>
        </section>
      </div>
      <div className="stack-lg">
        <section className="glass card">
          <h2>Macronutrient average</h2>
          <div className="row nowrap" style={{ gap: 18 }}>
            <Donut parts={[[pK, 'var(--protein)'], [cK, 'var(--carbs)'], [fK, 'var(--fat)']]} center={<><b style={{ fontSize: '1.25rem' }}>{num(s.avg.kcal)}</b><span className="tiny">kcal</span></>} label={`Average energy split: protein ${tot ? Math.round((pK / tot) * 100) : 0}%, carbs ${tot ? Math.round((cK / tot) * 100) : 0}%, fat ${tot ? Math.round((fK / tot) * 100) : 0}%`} />
            <ul className="small grow" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {([['Protein', pK, s.avg.protein, 'var(--protein)'], ['Carbs', cK, s.avg.carbs, 'var(--carbs)'], ['Fat', fK, s.avg.fat, 'var(--fat)']] as const).map(([l, k, g, c]) => <li key={l} className="row between nowrap"><span className="row nowrap" style={{ gap: 6 }}><i className="dot" style={{ background: c }} /><b style={{ fontWeight: 600 }}>{l}</b></span><span>{tot ? Math.round((k / tot) * 100) : 0}% ({num(g)} g)</span></li>)}
            </ul>
          </div>
          <p className="tiny muted">Share of energy from each macro on logged days (4 / 4 / 9 kcal per gram).</p>
        </section>
        <NutrientTrend days={days} />
        <Patterns days={days} />
      </div>
    </div>
  );
}

function Donut({ parts, center, label }: { parts: [number, string][]; center: React.ReactNode; label: string }) {
  const size = 124, sw = 18, r = (size - sw) / 2, c = 2 * Math.PI * r; const total = parts.reduce((t, [v]) => t + v, 0) || 1; let off = 0;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}><circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(19,40,26,.08)" strokeWidth={sw} />
        {parts.map(([v, col], i) => { const len = (v / total) * c; const el = <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth={sw} strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-off} />; off += len; return el; })}</svg>
      <div className="ring-in">{center}</div>
    </div>
  );
}

function NutrientTrend({ days }: { days: DaySummary[] }) {
  const [k, setK] = useState<NutrientKey>('protein'); const n = NUTRIENT[k]; const logged = days.filter((d) => d.logged);
  const avg = logged.length ? logged.reduce((s, d) => s + d.totals.values[k], 0) / logged.length : 0; const incomplete = logged.some((d) => d.totals.incomplete[k] > 0);
  const target = days[days.length - 1]?.targets[k] ?? n.defaultTarget;
  const data = days.length > 60 ? [] : days.map((d) => ({ label: shortDate(d.date), value: d.totals.values[k], muted: !d.logged }));
  return (
    <section className="glass card">
      <h2>Nutrient trend</h2>
      <Field label="Nutrient">{(p) => <select {...p} className="input" value={k} onChange={(e) => setK(e.target.value as NutrientKey)}>{NUTRIENTS.map((x) => <option key={x.key} value={x.key}>{x.name} ({x.unit})</option>)}</select>}</Field>
      <p className="small"><b>{num(avg)} {n.unit}</b> average per logged day{incomplete ? ' *' : ''} · {n.kind === 'limit' ? 'limit' : 'target'} {num(target)} {n.unit}</p>
      {data.length > 0 ? <BarChart compact unit={n.unit} target={target} label={`${n.name} per day`} data={data} /> : <p className="tiny muted">Pick Week or Month to see this nutrient day by day.</p>}
      {incomplete && <p className="tiny muted">* Some foods have no data for {n.name}, so totals may be low.</p>}
    </section>
  );
}

function Patterns({ days }: { days: DaySummary[] }) {
  const s = periodStats(days); const nm = (k: NutrientKey) => NUTRIENT[k].name;
  return (
    <section className="glass card"><h2>Patterns</h2>
      {s.loggedDays < 3 ? <p className="small muted">Log at least 3 days to see patterns.</p> : <>
        <p className="small"><b>Often below your target:</b> {s.below.length ? s.below.map(nm).join(', ') : 'none'}</p>
        <p className="small"><b>Often above your target:</b> {s.above.length ? s.above.map(nm).join(', ') : 'none'}</p>
        <p className="tiny muted">“Often” = on 70%+ of days with complete data (below 70% or above 110% of that day’s target). It describes your tracking, not your health.</p>
        {s.unjudged.length > 0 && <p className="tiny muted">Not judged — too few days where every logged food had data: {s.unjudged.map(nm).join(', ')}.</p>}</>}
    </section>);
}

function Mark({ d }: { d: DaySummary }) {
  if (!d.logged) return <span className="mark" aria-hidden="true"><i className="dot" style={{ width: 7, height: 7, background: 'rgba(19,40,26,.2)' }} /></span>;
  if (d.kcalMet) return <span className="mark" aria-hidden="true" style={{ background: 'var(--green)', color: '#fff', borderRadius: '50%' }}><Icon name="check" size={11} stroke={3} /></span>;
  return <span className="mark" aria-hidden="true" style={{ border: '2.5px solid var(--amber)', borderRadius: '50%' }} />;
}
function Calendar() {
  const today = todayKey(); const [month, setMonth] = useState(today.slice(0, 7));
  const [y, m] = month.split('-').map(Number); const first = `${month}-01`; const last = toDateKey(new Date(y, m, 0));
  const days = useDays(first, last); const lead = (parseDateKey(first).getDay() + 6) % 7; const past = days.filter((d) => d.date <= today); const s = periodStats(past);
  const label = new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const shift = (n: number) => { const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); };
  return (
    <div className="cols">
      <section className="glass card">
        <div className="row between nowrap"><button className="icon-btn" aria-label="Previous month" onClick={() => shift(-1)}><Icon name="left" /></button><h2>{label}</h2><button className="icon-btn" aria-label="Next month" disabled={month >= today.slice(0, 7)} onClick={() => shift(1)}><Icon name="right" /></button></div>
        <div className="cal" role="grid" aria-label={`Calendar for ${label}`}>
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="cal-h" role="columnheader">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`e${i}`} />)}
          {days.map((d) => <button key={d.date} role="gridcell" disabled={d.date > today} className={`cal-d ${d.date === today ? 'today' : ''}`} onClick={() => go(`/diary/${d.date}`)}
            aria-label={`${shortDate(d.date)}: ${d.logged ? `${Math.round(d.totals.values.kcal)} kilocalories, ${d.kcalMet ? 'goal met' : 'partial'}` : 'nothing logged'}`}><span>{Number(d.date.slice(8))}</span><Mark d={d} /></button>)}
        </div>
        <div className="row small" style={{ gap: 14 }}>
          <span className="row nowrap" style={{ gap: 5 }}><Mark d={{ logged: true, kcalMet: true } as DaySummary} />Goal met</span>
          <span className="row nowrap" style={{ gap: 5 }}><Mark d={{ logged: true, kcalMet: false } as DaySummary} />Partial</span>
          <span className="row nowrap" style={{ gap: 5 }}><Mark d={{ logged: false } as DaySummary} />No log</span>
        </div>
        <p className="tiny muted">“Partial” = something logged, but calories outside 90–110% of that day’s target.</p>
      </section>
      <section className="glass card">
        <div className="row nowrap" style={{ gap: 8 }}><Icon name="cal" size={20} /><h2>This month</h2></div>
        <div className="grid3" style={{ textAlign: 'center' }}>
          <div><b className="big-num" style={{ fontSize: '1.5rem' }}>{s.loggedDays}</b><p className="tiny">Days logged</p></div>
          <div><b className="big-num" style={{ fontSize: '1.5rem' }}>{s.loggedDays ? Math.round((s.kcalMetDays / s.loggedDays) * 100) : 0}%</b><p className="tiny">Goal met</p></div>
          <div><b className="big-num" style={{ fontSize: '1.5rem' }}>{s.loggedDays ? num(s.avg.kcal) : '—'}</b><p className="tiny">Avg. kcal</p></div>
        </div>
      </section>
    </div>
  );
}
