import { useMemo } from 'react';
import { anyIncomplete, sumLogs, todayKey } from '../domain/calc';
import { longDate, num } from '../domain/format';
import { MACRO_CARDS, NUTRIENT, TODAY_MICROS } from '../domain/nutrients';
import { MEALS } from '../domain/types';
import { useNutri } from '../store/local';
import { Disclaimer, Icon, MEAL_LABEL, NutrientRow, Progress } from './kit';
import { go } from './router';

export function Today() {
  const { state, targets } = useNutri(); const today = todayKey();
  const logs = useMemo(() => state.logs.filter((l) => l.date === today), [state.logs, today]);
  const t = useMemo(() => sumLogs(logs), [logs]);
  const kcal = t.values.kcal; const pct = targets.kcal ? (kcal / targets.kcal) * 100 : 0; const left = targets.kcal - kcal;
  const personalised = !!(state.profile.age && state.profile.heightCm && state.profile.weightKg && state.profile.sex) || state.targetsHistory.length > 0;
  const incomplete = anyIncomplete(t);
  const dateText = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <div className="page">
      <div><div className="eyebrow">Today</div><h1>{dateText}</h1></div>
      <div className="cols">
        <div className="stack-lg">
          {!personalised && (
            <section className="glass card tight"><div className="row between"><div className="stack" style={{ gap: 2 }}><h3>Personalise your targets</h3><p className="small muted">Add a few details to estimate daily goals, or keep the general defaults.</p></div><button className="btn primary sm" onClick={() => go('/profile')}>Set up</button></div></section>
          )}
          <section className="glass card" aria-labelledby="cal-h">
            <button className="btn ghost" style={{ display: 'block', textAlign: 'left', padding: 0, minHeight: 0, width: '100%', borderRadius: 16 }} onClick={() => go(`/diary/${today}`)} aria-label="Open today's diary">
              <div className="stack-lg">
                <div className="row between"><h2 id="cal-h">Calories</h2><span className="pill">{num(pct)}% of target</span></div>
                <div className="row between" style={{ alignItems: 'flex-end' }}>
                  <div><span className="big-num">{num(kcal)}</span><span className="muted"> / {num(targets.kcal)} kcal</span></div>
                  <span className="small" style={{ fontWeight: 600 }}>{left >= 0 ? `${num(left)} kcal remaining` : `${num(-left)} kcal over target`}</span>
                </div>
                <Progress value={kcal} max={targets.kcal} label={`Calories: ${Math.round(pct)}% of target`} />
              </div>
            </button>
          </section>
          <section aria-label="Macros" className="grid2">
            {MACRO_CARDS.map((k) => { const n = NUTRIENT[k]; return (
              <div key={k} className="glass macro-card"><span className="small muted" style={{ fontWeight: 600 }}>{n.name}{t.incomplete[k] ? ' *' : ''}</span>
                <b className="big-num" style={{ fontSize: '1.5rem' }}>{num(t.values[k])}<span className="small muted" style={{ fontWeight: 500 }}> g</span></b>
                <span className="tiny muted">goal {num(targets[k])} g</span>
                <Progress value={t.values[k]} max={targets[k]} label={`${n.name}: ${Math.round(targets[k] ? (t.values[k] / targets[k]) * 100 : 0)}% of target`} cls={k} /></div>); })}
          </section>
        </div>
        <div className="stack-lg">
          <section className="glass card">
            <div className="card-head"><h2>Nutrients</h2><button className="btn link" onClick={() => go(`/diary/${today}`)}>All nutrients →</button></div>
            {TODAY_MICROS.map((k) => <NutrientRow key={k} k={k} value={t.values[k]} target={targets[k]} incomplete={t.incomplete[k]} />)}
            {incomplete && <p className="tiny muted">* Some logged foods lack data for some nutrients, so those totals may be low. “—” is never counted as zero.</p>}
          </section>
          <section className="stack" aria-label="Meals">
            <h2>Meals</h2>
            {MEALS.map((m) => {
              const ml = logs.filter((l) => l.meal === m); const mt = sumLogs(ml);
              if (!ml.length) return <button key={m} className="dashed item-btn" onClick={() => go(`/add?meal=${m}`)}><span className="item-main"><b>{MEAL_LABEL[m]}</b><span className="small muted">Nothing logged yet · tap to add</span></span><Icon name="plus" /></button>;
              return (
                <button key={m} className="glass item-btn" style={{ borderRadius: 24 }} onClick={() => go(`/diary/${today}`)}>
                  <span className="item-main"><b>{MEAL_LABEL[m]}</b><span className="small muted">{ml.length} item{ml.length > 1 ? 's' : ''} · {ml.map((l) => l.snapshot.name).join(', ')}</span><span className="small">P {num(mt.values.protein)} g · C {num(mt.values.carbs)} g · F {num(mt.values.fat)} g</span></span>
                  <span className="item-end">{num(mt.values.kcal)}<small>kcal</small></span>
                </button>);
            })}
          </section>
        </div>
      </div>
      <p className="tiny muted" style={{ textAlign: 'center' }}>{longDate(today) && ''}</p>
      <Disclaimer />
    </div>
  );
}
