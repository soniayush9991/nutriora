import { useMemo, useState } from 'react';
import { addDays, anyIncomplete, isValidDateKey, logNutrients, sumLogs, todayKey } from '../domain/calc';
import { longDate, num } from '../domain/format';
import { GROUP_LABELS, NUTRIENTS, type NutrientGroup } from '../domain/nutrients';
import { MEALS, type FoodLog, type Provenance } from '../domain/types';
import { useNutri } from '../store/local';
import { foodFromLog, ServingDialog, useResolveFood } from './foods';
import { Disclaimer, Empty, Icon, MEAL_LABEL, NutrientRow, PageHead, Progress, useToast } from './kit';
import { go } from './router';

const PROV: Record<Provenance, string> = { manual: 'Manual', photo: 'AI photo estimate', voice: 'Voice', recipe: 'Recipe', copied: 'Copied' };

export function Diary({ date }: { date: string }) {
  const { state, targets, updateLog, deleteLog, restoreLogs, addLogs } = useNutri(); const resolve = useResolveFood(); const toast = useToast();
  const [editing, setEditing] = useState<FoodLog | null>(null);
  const today = todayKey();
  const logs = useMemo(() => state.logs.filter((l) => l.date === date), [state.logs, date]);
  const t = useMemo(() => sumLogs(logs), [logs]);
  const prevLogs = useMemo(() => state.logs.filter((l) => l.date === addDays(date, -1)), [state.logs, date]);
  const kcalPct = targets.kcal ? (t.values.kcal / targets.kcal) * 100 : 0;
  const del = (l: FoodLog) => { deleteLog(l.id); toast.show('Entry removed', { action: { label: 'Undo', run: () => restoreLogs([l]) } }); };
  const copyMeal = (meal: FoodLog['meal']) => {
    const src = prevLogs.filter((l) => l.meal === meal); if (!src.length) return;
    const made = addLogs(src.map(({ id: _i, createdAt: _c, ...rest }) => ({ ...rest, date, provenance: 'copied' as const })));
    toast.show(`Copied ${src.length} item${src.length > 1 ? 's' : ''} from yesterday`, { action: { label: 'Undo', run: () => made.forEach((m) => deleteLog(m.id)) } });
  };
  return (
    <div className="page">
      <PageHead eyebrow="Daily diary" title={longDate(date)} onBack={() => go('/')} />
      <div className="row between">
        <button className="btn secondary sm" onClick={() => go(`/diary/${addDays(date, -1)}`)}><Icon name="left" size={18} /> Previous day</button>
        {date !== today && <button className="btn link" onClick={() => go(`/diary/${today}`)}>Back to today</button>}
        <button className="btn secondary sm" onClick={() => go(`/diary/${addDays(date, 1)}`)} disabled={date >= today}>Next day <Icon name="right" size={18} /></button>
      </div>
      <div className="cols">
        <div className="stack-lg">
          <section className="glass card">
            <div className="row between"><h2>Calories</h2><span className="pill">{num(kcalPct)}% of target</span></div>
            <div><span className="big-num">{num(t.values.kcal)}</span><span className="muted"> / {num(targets.kcal)} kcal</span></div>
            <Progress value={t.values.kcal} max={targets.kcal} label={`Calories: ${Math.round(kcalPct)}% of target`} />
            <div className="grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
              {(['protein', 'carbs', 'fat'] as const).map((k) => <div key={k}><div className="small muted">{k === 'carbs' ? 'Carbs' : k === 'fat' ? 'Fat' : 'Protein'}{t.incomplete[k] ? ' *' : ''}</div><b>{num(t.values[k])} g</b></div>)}
            </div>
          </section>
          {MEALS.map((m) => {
            const ml = logs.filter((l) => l.meal === m); const mt = sumLogs(ml);
            return (
              <section key={m} className={`card ${ml.length ? 'glass' : 'dashed'}`} aria-labelledby={`m-${m}`}>
                <div className="card-head"><h2 id={`m-${m}`}>{MEAL_LABEL[m]}</h2><span className="small" style={{ fontWeight: 600 }}>{ml.length ? `${num(mt.values.kcal)} kcal` : ''}</span></div>
                {ml.length === 0 && <p className="small muted">Nothing logged yet.</p>}
                <ul className="list">
                  {ml.map((l) => (
                    <li key={l.id} className="glass" style={{ borderRadius: 20, padding: 12 }}>
                      <div className="row between nowrap"><div className="item-main"><b>{l.snapshot.name}</b><span className="small muted">{num(l.quantity)} × {l.servingLabel}</span><span><span className={`pill ${l.provenance === 'photo' ? 'amber' : 'grey'}`}>{PROV[l.provenance]}</span></span></div><div className="item-end">{num(logNutrients(l).kcal)}<small>kcal</small></div></div>
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button className="icon-btn plain" onClick={() => setEditing(l)} aria-label={`Edit ${l.snapshot.name}`}><Icon name="edit" /></button>
                        <button className="icon-btn plain" onClick={() => del(l)} aria-label={`Delete ${l.snapshot.name}`}><Icon name="trash" /></button>
                      </div>
                    </li>))}
                </ul>
                <div className="row">
                  <button className="btn secondary sm" onClick={() => go(`/add?meal=${m}&date=${date}`)}><Icon name="plus" size={16} /> Add food</button>
                  {ml.length === 0 && prevLogs.some((l) => l.meal === m) && <button className="btn ghost sm" onClick={() => copyMeal(m)}><Icon name="copy" size={16} /> Copy from previous day</button>}
                </div>
              </section>);
          })}
          {logs.length === 0 && <Empty icon="cal" title="Nothing logged on this day" />}
        </div>
        <div className="stack-lg">
          {(['energy', 'macro', 'mineral', 'vitamin', 'bvitamin'] as NutrientGroup[]).filter((g) => g !== 'energy').map((g) => (
            <section key={g} className="glass card"><h2>{GROUP_LABELS[g]}</h2>{NUTRIENTS.filter((n) => n.group === g).map((n) => <NutrientRow key={n.key} k={n.key} value={t.values[n.key]} target={targets[n.key]} incomplete={t.incomplete[n.key]} />)}</section>))}
          {anyIncomplete(t) && <p className="tiny muted">* Incomplete: some foods have no data for this nutrient (shown as “—” on the food), so the day’s total may be low.</p>}
        </div>
      </div>
      {editing && (
        <ServingDialog food={foodFromLog(editing, resolve(editing.foodId))} initial={{ servingLabel: editing.servingLabel, servingAmount: editing.servingAmount, quantity: editing.quantity, meal: editing.meal }} submitLabel="Save entry" notice="Nutrition for this entry stays as it was when you logged it."
          onClose={() => setEditing(null)} onSubmit={(c) => { updateLog(editing.id, { servingLabel: c.servingLabel, servingAmount: c.servingAmount, quantity: c.quantity, amount: c.servingAmount * c.quantity, meal: c.meal }); toast.show('Entry updated'); setEditing(null); }} />
      )}
      <Disclaimer />
    </div>
  );
}
export const diaryDate = (raw: string | undefined) => (isValidDateKey(raw) ? raw : null);
