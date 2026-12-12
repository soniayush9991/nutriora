// Shared "review before saving" list used by photo scanning and voice logging. Nothing is saved until the user confirms.
import { useMemo, useState } from 'react';
import { isValidDateKey, scale, todayKey, validateQuantity } from '../domain/calc';
import { num } from '../domain/format';
import { MEALS, type FoodItem, type MealType } from '../domain/types';
import { FoodPicker } from './foods';
import { Dialog, Field, Icon, MEAL_LABEL, Notice, Seg, suggestedMeal } from './kit';

export interface ReviewRow {
  key: string; label: string; food: FoodItem | null; servingId: string; custom: string; quantity: string; include: boolean;
  confidence?: 'high' | 'medium' | 'low'; note?: string; componentOf?: string; unresolvedReason?: string;
}
let seq = 0; export const rowKey = () => `r${++seq}`;
const CUSTOM = '__custom';

export function rowFromAmount(label: string, food: FoodItem | null, amount: number, extra: Partial<ReviewRow> = {}): ReviewRow {
  return { key: rowKey(), label, food, servingId: 'unit', custom: '100', quantity: String(Math.round(amount * 10) / 10), include: true, ...extra };
}
export interface Resolved { row: ReviewRow; food: FoodItem; servingLabel: string; servingAmount: number; quantity: number }
export function resolveRow(r: ReviewRow): Resolved | { row: ReviewRow; problem: string } {
  if (!r.food) return { row: r, problem: 'Choose a food' };
  const q = r.quantity.trim() === '' ? NaN : Number(r.quantity);
  if (validateQuantity(q)) return { row: r, problem: 'Enter a quantity' };
  if (r.servingId === CUSTOM) { const a = Number(r.custom); if (validateQuantity(a)) return { row: r, problem: 'Enter a custom amount' }; return { row: r, food: r.food, servingLabel: `${num(a)} ${r.food.unit}`, servingAmount: a, quantity: q }; }
  const s = r.food.servings.find((x) => x.id === r.servingId) ?? r.food.servings[0];
  return { row: r, food: r.food, servingLabel: s.label, servingAmount: s.amount, quantity: q };
}

export function ReviewPanel({ rows, setRows, kind, confirmLabel, onConfirm }: {
  rows: ReviewRow[]; setRows: (f: (r: ReviewRow[]) => ReviewRow[]) => void; kind: 'photo' | 'voice'; confirmLabel: string;
  onConfirm: (items: Resolved[], meal: MealType, date: string) => void;
}) {
  const [picker, setPicker] = useState<string | 'new' | null>(null); const [meal, setMeal] = useState<MealType>(suggestedMeal()); const [date, setDate] = useState(todayKey());
  const resolved = useMemo(() => rows.map(resolveRow), [rows]);
  const included = resolved.filter((r) => r.row.include);
  const blocked = included.filter((r): r is { row: ReviewRow; problem: string } => 'problem' in r);
  const ready = included.filter((r): r is Resolved => 'food' in r);
  const sums = ready.reduce((s, r) => { const n = scale(r.food.per100, r.servingAmount * r.quantity); return { kcal: s.kcal + (n.kcal ?? 0), unknown: s.unknown + (n.kcal === undefined ? 1 : 0) }; }, { kcal: 0, unknown: 0 });
  const patch = (key: string, p: Partial<ReviewRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const dateOk = isValidDateKey(date) && date <= todayKey();
  return (
    <div className="stack-lg">
      <Notice kind="warn"><b>{kind === 'photo' ? 'AI estimate — not exact.' : 'Please check these matches.'}</b> {kind === 'photo' ? 'Foods and portions are guesses from the photo; nutrition comes from the Nutriora catalogue. Correct anything that looks wrong.' : 'Portions you didn’t say stay blank until you fill them in. Nothing is logged until you confirm.'}</Notice>
      {rows.length === 0 && <Notice kind="info">Nothing was detected. Add items yourself below.</Notice>}
      <ul className="list">
        {rows.map((r, i) => {
          const res = resolved[i]; const food = r.food;
          return (
            <li key={r.key} className="glass card tight" style={{ opacity: r.include ? 1 : 0.6 }}>
              <div className="row between nowrap"><div className="item-main"><b>{food ? food.name : `No match for “${r.label}”`}</b>
                <span className="small muted">{kind === 'photo' ? 'AI saw' : 'You said'} “{r.label}”{r.componentOf ? ` · part of ${r.componentOf}` : ''}</span>
                <span className="row" style={{ gap: 6 }}>{r.confidence && <span className={`pill ${r.confidence === 'high' ? '' : r.confidence === 'medium' ? 'amber' : 'berry'}`}>{r.confidence} confidence</span>}{!food && <span className="pill berry">Needs a food</span>}</span></div>
                <label className="check" style={{ flex: 'none' }}><input type="checkbox" checked={r.include} onChange={(e) => patch(r.key, { include: e.target.checked })} /><span>Include</span></label></div>
              <div className="row"><button className="btn secondary sm" onClick={() => setPicker(r.key)}>{food ? 'Change food' : 'Choose food'}</button><button className="btn ghost sm" onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}><Icon name="trash" size={16} /> Remove</button></div>
              {food && r.include && (
                <div className="grid2">
                  <Field label="Serving">{(p) => <select {...p} className="input" value={r.servingId} onChange={(e) => patch(r.key, { servingId: e.target.value })}>{food.servings.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}<option value={CUSTOM}>Custom amount ({food.unit})</option></select>}</Field>
                  <Field label="Quantity" error={'problem' in res && res.problem === 'Enter a quantity' ? 'Enter a quantity' : null}>{(p) => <input {...p} className="input" inputMode="decimal" value={r.quantity} onChange={(e) => patch(r.key, { quantity: e.target.value })} placeholder="?" />}</Field>
                  {r.servingId === CUSTOM && <Field label={`Custom amount (${food.unit})`}>{(p) => <input {...p} className="input" inputMode="decimal" value={r.custom} onChange={(e) => patch(r.key, { custom: e.target.value })} />}</Field>}
                </div>)}
              {'food' in res && r.include && <p className="small muted">≈ {num(scale(res.food.per100, res.servingAmount * res.quantity).kcal)} kcal {kind === 'photo' ? '(estimate)' : ''}</p>}
            </li>);
        })}
      </ul>
      <button className="btn secondary" onClick={() => setPicker('new')}><Icon name="plus" size={18} /> Add a missed item</button>
      <section className="glass card" aria-live="polite">
        <h2>Total{kind === 'photo' ? ' (estimated)' : ''}</h2>
        <div><span className="big-num">{kind === 'photo' ? '~' : ''}{num(sums.kcal)}</span> <span className="muted">kcal</span></div>
        {sums.unknown > 0 && <p className="tiny muted">{sums.unknown} item{sums.unknown > 1 ? 's have' : ' has'} no calorie data, so this may be low.</p>}
        <div className="field"><span className="label" id="rv-meal">Add to meal</span><div role="group" aria-labelledby="rv-meal"><Seg label="Meal" value={meal} options={MEALS.map((m) => ({ id: m, label: MEAL_LABEL[m] }))} onChange={setMeal} /></div></div>
        <Field label="Date" error={dateOk ? null : 'Choose a valid date that is not in the future.'}>{(p) => <input {...p} className="input" type="date" max={todayKey()} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        {blocked.length > 0 && <Notice kind="error">{blocked.length} included item{blocked.length > 1 ? 's need' : ' needs'} attention: {blocked.map((b) => `${b.row.label} (${b.problem.toLowerCase()})`).join(', ')}. Or untick “Include”.</Notice>}
        <button className="btn primary block" disabled={blocked.length > 0 || ready.length === 0 || !dateOk} onClick={() => onConfirm(ready, meal, date)}>{confirmLabel} ({ready.length})</button>
      </section>
      {picker && (
        <Dialog title={picker === 'new' ? 'Add a food' : 'Choose the right food'} onClose={() => setPicker(null)} wide>
          <FoodPicker onPick={(f) => { if (picker === 'new') setRows((rs) => [...rs, { key: rowKey(), label: f.name, food: f, servingId: f.servings[0].id, custom: '100', quantity: '1', include: true }]); else patch(picker, { food: f, servingId: f.servings[0].id, quantity: rows.find((x) => x.key === picker)?.quantity || '1' }); setPicker(null); }} />
        </Dialog>)}
    </div>
  );
}
