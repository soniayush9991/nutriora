import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { streamDietPlan } from '../ai/client';
import { addDays, isValidDateKey, makeLog, sumLogs, todayKey } from '../domain/calc';
import { longDate, num, shortDate } from '../domain/format';
import { NUTRIENT, NUTRIENTS, type NutrientKey } from '../domain/nutrients';
import type { FoodItem } from '../domain/types';
import { hasMedicalDisclosure, type DietPlan, type IntakeRecord, type LabRecord, type PlanInput, type SavedPlan } from '../domain/wellness';
import { ApiError, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { useWellness } from '../store/wellness';
import { FoodPicker, ServingDialog } from './foods';
import { ConfirmDialog, Dialog, Empty, Field, MEAL_LABEL, Notice, PageHead, Seg, Spinner, useToast } from './kit';
import { back } from './router';

type Tab = 'plan' | 'intake' | 'labs';
export function PlanPage() {
  const [tab, setTab] = useState<Tab>('plan');
  return (
    <div className="page narrow">
      <PageHead eyebrow="Wellness" title="Diet planner & lab results" onBack={() => back('/')} />
      <Seg label="Section" value={tab} onChange={setTab} options={[{ id: 'plan', label: 'Diet plan' }, { id: 'intake', label: 'Dietary intake' }, { id: 'labs', label: 'Lab results' }]} />
      {tab === 'plan' && <DietPlanTab />}{tab === 'intake' && <IntakeTab />}{tab === 'labs' && <LabsTab />}
    </div>
  );
}

// ───────── diet plan ─────────
const DIETS = [['vegetarian', 'Vegetarian'], ['eggetarian', 'Eggetarian'], ['non_vegetarian', 'Non-vegetarian'], ['vegan', 'Vegan'], ['jain', 'Jain']];
const GOALS = ['Maintain weight', 'Lose weight gradually', 'Gain weight gradually', 'Build muscle', 'Eat more balanced meals'];
function DietPlanTab() {
  const { isDemo, logout } = useAuth(); const w = useWellness(); const { state, targets } = useNutri(); const toast = useToast();
  const [diet, setDiet] = useState(state.profile.diet ?? 'vegetarian'); const [goal, setGoal] = useState(GOALS[0]);
  const [allergies, setAllergies] = useState(''); const [conditions, setConditions] = useState(''); const [lifestyle, setLifestyle] = useState(''); const [ctx, setCtx] = useState(true);
  const [adult, setAdult] = useState(false); const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<'form' | 'streaming' | 'done' | 'incomplete'>('form'); const [chars, setChars] = useState(0); const [plan, setPlan] = useState<DietPlan | null>(null); const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedPlan[] | null>(null); const [viewing, setViewing] = useState<SavedPlan | null>(null); const [delPlan, setDelPlan] = useState<SavedPlan | null>(null);
  const ctl = useRef<AbortController | null>(null); const lastInput = useRef<Omit<PlanInput, 'context'> | null>(null);
  const loadSaved = useCallback(() => { w.listPlans().then(setSaved).catch(() => setSaved([])); }, [w]);
  useEffect(loadSaved, [loadSaved]); useEffect(() => () => ctl.current?.abort(), []);

  const context = useMemo(() => {
    const dates = Array.from({ length: 7 }, (_, i) => addDays(todayKey(), -i)); const days = dates.map((d) => sumLogs(state.logs.filter((l) => l.date === d))).filter((t) => t.values.kcal > 0);
    if (!days.length) return ''; const avg = (k: NutrientKey) => Math.round(days.reduce((s, d) => s + d.values[k], 0) / days.length);
    return `Over ${days.length} logged day(s) this week the person averaged about ${avg('kcal')} kcal, ${avg('protein')} g protein, ${avg('carbs')} g carbs, ${avg('fat')} g fat per day. Their own daily targets are about ${targets.kcal} kcal and ${targets.protein} g protein.`;
  }, [state.logs, targets]);
  const medical = hasMedicalDisclosure(conditions); const ready = adult && consent;

  if (isDemo) return <Notice kind="info">AI diet plans need a real account. The demo can’t generate them. <button className="btn link" onClick={() => void logout()}>Sign in or create an account</button></Notice>;
  const generate = async () => {
    setErr(null); setChars(0); setPlan(null); setPhase('streaming'); ctl.current = new AbortController();
    const input: PlanInput = { diet, goal, allergies, conditions, lifestyle, includeContext: ctx, adultConfirmed: adult, consent, context: ctx ? context : '' };
    lastInput.current = { diet, goal, allergies, conditions, lifestyle, includeContext: ctx, adultConfirmed: true, consent: true };
    try { const p = await streamDietPlan(input, setChars, ctl.current.signal); if (p) { setPlan(p); setPhase('done'); } else setPhase('incomplete'); }
    catch (e) { if ((e as Error).name === 'AbortError') { setPhase('form'); return; } setErr(errMsg(e) + (e instanceof ApiError && e.code === 'ai_credits' ? '' : '')); setPhase('form'); }
  };
  const savePlan = async () => { if (!plan || !lastInput.current) return; try { await w.savePlan(`${goal} · ${new Date().toLocaleDateString('en-IN')}`, lastInput.current, plan); toast.show('Plan saved'); loadSaved(); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } };
  return (
    <div className="stack-lg">
      <Notice kind="warn">General nutrition ideas for healthy adults — <b>not medical or dietary treatment</b>. Plans never change your diary; you choose what you actually ate.</Notice>
      {phase === 'streaming' && <section className="glass card"><Spinner label="Drafting your one-day menu…" /><p className="small muted" aria-live="polite">{chars > 0 ? `Received ${num(chars)} characters so far.` : 'Waiting for the first words…'}</p><button className="btn secondary sm" onClick={() => ctl.current?.abort()}>Cancel</button></section>}
      {phase === 'incomplete' && <Notice kind="error">The plan came back incomplete, so nothing was shown. <button className="btn link" onClick={() => setPhase('form')}>Back to the form</button></Notice>}
      {phase === 'done' && plan && <PlanView plan={plan} extraReview={medical} actions={<div className="row"><button className="btn primary" onClick={savePlan}>Save plan</button><button className="btn secondary" onClick={() => setPhase('form')}>New plan</button></div>} />}
      {(phase === 'form') && (
        <section className="glass card"><h2>Your preferences</h2>
          <Field label="Dietary preference">{(p) => <select {...p} className="input" value={diet} onChange={(e) => setDiet(e.target.value as typeof diet)}>{DIETS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
          <Field label="Goal">{(p) => <select {...p} className="input" value={goal} onChange={(e) => setGoal(e.target.value)}>{GOALS.map((g) => <option key={g}>{g}</option>)}</select>}</Field>
          <Field label="Allergies or foods to avoid" hint="Optional">{(p) => <input {...p} className="input" maxLength={300} value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. peanuts, shellfish" />}</Field>
          <Field label="Medical conditions you want us to know about" hint="Optional. If you list any, the plan will recommend checking with a doctor or registered dietitian.">{(p) => <textarea {...p} className="input" maxLength={500} value={conditions} onChange={(e) => setConditions(e.target.value)} />}</Field>
          {medical && <Notice kind="warn">Because you listed a medical condition, please review any plan with a doctor or registered dietitian before changing how you eat.</Notice>}
          <Field label="Lifestyle" hint="Optional">{(p) => <input {...p} className="input" maxLength={300} value={lifestyle} onChange={(e) => setLifestyle(e.target.value)} placeholder="e.g. desk job, cooks at home, travels often" />}</Field>
          <label className="check"><input type="checkbox" checked={ctx} onChange={(e) => setCtx(e.target.checked)} disabled={!context} /><span>Include a summary of my recent diary{context ? '' : ' (nothing logged this week)'}</span></label>
          <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /><span>I’m 18 or older.</span></label>
          <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I agree to send the details above to an AI service to draft this plan.</span></label>
          {err && <Notice kind="error">{err}</Notice>}
          <button className="btn primary block" disabled={!ready} onClick={generate}>Generate plan</button>
        </section>)}
      <section className="stack"><h2>Previous plans</h2>
        {saved === null ? <Spinner label="Loading…" /> : saved.length === 0 ? <p className="small muted">Saved plans appear here.</p> : <ul className="list">{saved.map((s) => <li key={s.id} className="glass card tight"><div className="row between nowrap"><div className="item-main"><b>{s.title}</b><span className="small muted">{new Date(s.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div><div className="row nowrap"><button className="btn secondary sm" onClick={() => setViewing(s)}>View</button><button className="btn ghost sm" onClick={() => setDelPlan(s)} aria-label={`Delete ${s.title}`}>Delete</button></div></div></li>)}</ul>}
      </section>
      {viewing && <Dialog title={viewing.title} onClose={() => setViewing(null)} wide><PlanView plan={viewing.plan} extraReview={hasMedicalDisclosure(viewing.input.conditions)} /></Dialog>}
      {delPlan && <ConfirmDialog title="Delete this plan?" body="Foods you’ve logged are not affected." confirmLabel="Delete plan" onClose={() => setDelPlan(null)} onConfirm={async () => { const p = delPlan; setDelPlan(null); try { await w.deletePlan(p.id); loadSaved(); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } }} />}
    </div>
  );
}
function PlanView({ plan, extraReview, actions }: { plan: DietPlan; extraReview: boolean; actions?: React.ReactNode }) {
  const { addLogs } = useNutri(); const toast = useToast(); const [logItem, setLogItem] = useState<string | null>(null); const [picked, setPicked] = useState<FoodItem | null>(null);
  return (
    <div className="stack-lg">
      {(plan.clinicianReview || extraReview) && <Notice kind="warn">Please review this with a doctor or registered dietitian before acting on it.</Notice>}
      <section className="glass card"><h2>Example day</h2>{plan.summary && <p className="small">{plan.summary}</p>}
        {plan.meals.map((m) => (
          <div key={m.meal} className="stack"><h3>{m.meal}</h3>
            <ul className="list">{m.items.map((i, idx) => <li key={idx} className="card tight glass"><div className="row between nowrap"><div className="item-main"><b>{i.food}</b><span className="small muted">{i.quantity}{i.kcal !== undefined ? ` · ≈ ${num(i.kcal)} kcal` : ''}{i.protein !== undefined ? ` · P ${num(i.protein)} g` : ''}{i.carbs !== undefined ? ` · C ${num(i.carbs)} g` : ''}{i.fat !== undefined ? ` · F ${num(i.fat)} g` : ''}</span></div><button className="btn secondary sm" onClick={() => setLogItem(i.food)}>I ate this</button></div></li>)}</ul></div>))}
        {plan.totals.kcal !== undefined && <p><b>Approximate day total:</b> {num(plan.totals.kcal)} kcal{plan.totals.protein ? ` · P ${num(plan.totals.protein)} g` : ''}{plan.totals.carbs ? ` · C ${num(plan.totals.carbs)} g` : ''}{plan.totals.fat ? ` · F ${num(plan.totals.fat)} g` : ''}</p>}
        {plan.notes.length > 0 && <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>{plan.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        <p className="tiny muted">Quantities and numbers are rough estimates. Tapping “I ate this” lets you pick the real food and amount — only then is it added to your diary.</p>
        {actions}</section>
      {logItem && !picked && <Dialog title={`Log “${logItem}”`} description="Pick the closest food, then confirm the amount you actually ate." onClose={() => setLogItem(null)} wide><FoodPicker initialQuery={logItem.split(/[,(]/)[0]} onPick={setPicked} /></Dialog>}
      {picked && <ServingDialog food={picked} onClose={() => { setPicked(null); setLogItem(null); }} onSubmit={(c) => { addLogs([makeLog(picked, { date: todayKey(), meal: c.meal, servingLabel: c.servingLabel, servingAmount: c.servingAmount, quantity: c.quantity, provenance: 'manual' })]); toast.show(`Added ${picked.name} to ${MEAL_LABEL[c.meal]}`); setPicked(null); setLogItem(null); }} />}
    </div>
  );
}

// ───────── intake (kept out of diary totals) ─────────
function IntakeTab() {
  const w = useWellness(); const { state } = useNutri(); const toast = useToast();
  const [items, setItems] = useState<IntakeRecord[] | null>(null); const [err, setErr] = useState<string | null>(null);
  const [date, setDate] = useState(todayKey()); const [nut, setNut] = useState<NutrientKey>('iron'); const [amount, setAmount] = useState(''); const [note, setNote] = useState(''); const [touched, setTouched] = useState(false);
  useEffect(() => { w.listIntake().then(setItems).catch((e) => { setErr(errMsg(e)); setItems([]); }); }, [w]);
  const a = Number(amount); const amtErr = !(a > 0) || !Number.isFinite(a) ? 'Enter an amount greater than 0.' : null; const dateErr = isValidDateKey(date) ? null : 'Choose a valid date.';
  const diaryCount = state.logs.filter((l) => l.date === date).length;
  const add = async () => { setTouched(true); if (amtErr || dateErr) return; try { const r = await w.addIntake({ date, nutrient: nut, amount: a, note }); setItems((x) => [r, ...(x ?? [])]); setAmount(''); setNote(''); setTouched(false); toast.show('Intake recorded'); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } };
  return (
    <div className="stack-lg">
      <Notice kind="info"><b>Extra intake — not part of your diary totals.</b> Use this for things you can’t log as foods (for example a supplement you take). It’s never added to the diary, so nothing is double-counted. Please don’t re-enter foods already in your diary. This is eaten amounts, not a blood level.</Notice>
      <section className="glass card"><h2>Record extra intake</h2>
        <Field label="Date" error={touched ? dateErr : null}>{(p) => <input {...p} className="input" type="date" max={todayKey()} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        {diaryCount > 0 && <p className="small muted">Your diary already has {diaryCount} entr{diaryCount === 1 ? 'y' : 'ies'} for this day — only record intake that is not in it.</p>}
        <Field label="Nutrient">{(p) => <select {...p} className="input" value={nut} onChange={(e) => setNut(e.target.value as NutrientKey)}>{NUTRIENTS.filter((n) => n.key !== 'kcal').map((n) => <option key={n.key} value={n.key}>{n.name} ({n.unit})</option>)}</select>}</Field>
        <Field label={`Amount (${NUTRIENT[nut].unit})`} error={touched ? amtErr : null}>{(p) => <input {...p} className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />}</Field>
        <Field label="Source or context (optional)">{(p) => <input {...p} className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. daily multivitamin tablet" />}</Field>
        <button className="btn primary" onClick={add}>Save intake</button></section>
      {err && <Notice kind="error">{err}</Notice>}
      {items === null ? <Spinner label="Loading…" /> : items.length === 0 ? <Empty icon="clip" title="No extra intake recorded" /> : (
        <ul className="list">{items.map((r) => { const diary = sumLogs(state.logs.filter((l) => l.date === r.date)).values[r.nutrient]; return (
          <li key={r.id} className="glass card tight"><div className="row between nowrap"><div className="item-main"><b>{NUTRIENT[r.nutrient].name}: {num(r.amount)} {r.unit}</b><span className="small muted">{shortDate(r.date)}{r.note ? ` · ${r.note}` : ''}</span><span className="tiny muted">Diary that day (separate): {num(diary)} {r.unit}</span></div>
            <button className="btn ghost sm" aria-label="Delete record" onClick={async () => { try { await w.deleteIntake(r.id); setItems((x) => (x ?? []).filter((y) => y.id !== r.id)); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } }}>Delete</button></div></li>); })}</ul>)}
    </div>
  );
}

// ───────── lab results (measured; never merged with intake) ─────────
function LabsTab() {
  const w = useWellness(); const toast = useToast();
  const [items, setItems] = useState<LabRecord[] | null>(null); const [err, setErr] = useState<string | null>(null); const [del, setDel] = useState<LabRecord | null>(null);
  const [f, setF] = useState({ testName: '', value: '', unit: '', date: todayKey(), refLow: '', refHigh: '', note: '' }); const [touched, setTouched] = useState(false);
  useEffect(() => { w.listLabs().then(setItems).catch((e) => { setErr(errMsg(e)); setItems([]); }); }, [w]);
  const n = (s: string) => (s.trim() === '' ? undefined : Number(s));
  const e = { name: f.testName.trim() ? null : 'Enter the test name.', value: f.value.trim() === '' || !Number.isFinite(Number(f.value)) ? 'Enter the result as a number.' : null, unit: f.unit.trim() ? null : 'Enter the unit as printed on the report.', date: isValidDateKey(f.date) ? null : 'Choose a valid date.', ref: (n(f.refLow) !== undefined && !Number.isFinite(n(f.refLow))) || (n(f.refHigh) !== undefined && !Number.isFinite(n(f.refHigh))) ? 'Reference values must be numbers.' : n(f.refLow) !== undefined && n(f.refHigh) !== undefined && n(f.refLow)! > n(f.refHigh)! ? 'Low must not be above high.' : null };
  const save = async () => { setTouched(true); if (Object.values(e).some(Boolean)) return; try { const r = await w.addLab({ testName: f.testName, value: Number(f.value), unit: f.unit, date: f.date, refLow: n(f.refLow), refHigh: n(f.refHigh), note: f.note }); setItems((x) => [r, ...(x ?? [])]); setF({ ...f, testName: '', value: '', unit: '', refLow: '', refHigh: '', note: '' }); setTouched(false); toast.show('Lab result saved'); } catch (x) { toast.show(errMsg(x), { kind: 'error' }); } };
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return (
    <div className="stack-lg">
      <Notice kind="info"><b>Measured lab results — kept separate from what you eat.</b> Nutriora doesn’t diagnose, flag or interpret results, and low logged food intake is never a confirmed deficiency. Talk to your doctor about your results.</Notice>
      <section className="glass card" style={{ borderLeft: '6px solid var(--berry)' }}><h2>Add a lab result</h2>
        <Field label="Test name" error={touched ? e.name : null}>{(p) => <input {...p} className="input" value={f.testName} onChange={(x) => set('testName')(x.target.value)} placeholder="e.g. Vitamin D (25-OH)" />}</Field>
        <div className="grid2"><Field label="Result" error={touched ? e.value : null}>{(p) => <input {...p} className="input" inputMode="decimal" value={f.value} onChange={(x) => set('value')(x.target.value)} />}</Field>
          <Field label="Unit" error={touched ? e.unit : null}>{(p) => <input {...p} className="input" value={f.unit} onChange={(x) => set('unit')(x.target.value)} placeholder="ng/mL" />}</Field></div>
        <Field label="Test date" error={touched ? e.date : null}>{(p) => <input {...p} className="input" type="date" max={todayKey()} value={f.date} onChange={(x) => set('date')(x.target.value)} />}</Field>
        <div className="grid2"><Field label="Reference low (optional)" error={touched ? e.ref : null}>{(p) => <input {...p} className="input" inputMode="decimal" value={f.refLow} onChange={(x) => set('refLow')(x.target.value)} />}</Field>
          <Field label="Reference high (optional)">{(p) => <input {...p} className="input" inputMode="decimal" value={f.refHigh} onChange={(x) => set('refHigh')(x.target.value)} />}</Field></div>
        <Field label="Note (optional)">{(p) => <input {...p} className="input" maxLength={300} value={f.note} onChange={(x) => set('note')(x.target.value)} />}</Field>
        <button className="btn primary" onClick={save}>Save lab result</button></section>
      {err && <Notice kind="error">{err}</Notice>}
      {items === null ? <Spinner label="Loading…" /> : items.length === 0 ? <Empty icon="clip" title="No lab results yet" /> : (
        <ul className="list">{items.map((r) => <li key={r.id} className="glass card tight" style={{ borderLeft: '6px solid var(--berry)' }}><div className="row between nowrap"><div className="item-main"><b>{r.testName}: {num(r.value)} {r.unit}</b><span className="small muted">{longDate(r.date)}{r.refLow !== undefined || r.refHigh !== undefined ? ` · reference as printed: ${r.refLow !== undefined ? num(r.refLow) : '…'} – ${r.refHigh !== undefined ? num(r.refHigh) : '…'} ${r.unit}` : ''}{r.note ? ` · ${r.note}` : ''}</span></div><button className="btn ghost sm" onClick={() => setDel(r)} aria-label={`Delete ${r.testName}`}>Delete</button></div></li>)}</ul>)}
      {del && <ConfirmDialog title="Delete this lab result?" body="This can’t be undone." confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { const r = del; setDel(null); try { await w.deleteLab(r.id); setItems((x) => (x ?? []).filter((y) => y.id !== r.id)); } catch (x) { toast.show(errMsg(x), { kind: 'error' }); } }} />}
    </div>
  );
}
