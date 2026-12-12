import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { extractLabReport, streamDietPlan, type LabExtract } from '../ai/client';
import { addDays, isValidDateKey, makeLog, sumLogs, todayKey } from '../domain/calc';
import { longDate, num, shortDate } from '../domain/format';
import { NUTRIENT, NUTRIENTS, type NutrientKey } from '../domain/nutrients';
import type { FoodItem } from '../domain/types';
import { hasMedicalDisclosure, rangeStatus, type DietPlan, type IntakeRecord, type LabRecord, type PlanInput, type SavedPlan } from '../domain/wellness';
import { errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { useWellness } from '../store/wellness';
import { FoodPicker, ServingDialog } from './foods';
import { ACT, DIET, GOAL } from './Profile';
import { ConfirmDialog, Dialog, Empty, Field, Icon, ListRow, MEAL_LABEL, NUTRIENT_ICON, Notice, PageHead, Spinner, Tabs, useToast } from './kit';
import { go } from './router';
import { PHOTOS, PhotoBanner } from './media';

type Tab = 'plan' | 'intake' | 'labs';
export function PlanPage() {
  const [tab, setTab] = useState<Tab>('plan');
  return (
    <div className="page narrow">
      <PageHead eyebrow="Personal wellness" title="Diet planner & lab results" />
      <Tabs label="Section" value={tab} onChange={setTab} options={[{ id: 'plan', label: 'Diet plan', icon: 'cal' }, { id: 'intake', label: 'Intake', icon: 'chart' }, { id: 'labs', label: 'Lab results', icon: 'flask' }]} />
      {tab === 'plan' && <DietPlanTab />}{tab === 'intake' && <IntakeTab />}{tab === 'labs' && <LabsTab />}
    </div>
  );
}

// ───────── diet plan ─────────
const label = (list: [string, string][], v?: string) => list.find(([k]) => k === v)?.[1];
function DietPlanTab() {
  const { isDemo, logout } = useAuth(); const w = useWellness(); const { state, targets } = useNutri(); const toast = useToast(); const p = state.profile;
  const [d, setD] = useState(() => ({
    diet: p.diet ?? 'vegetarian', goal: label(GOAL, p.goal) ?? 'Maintain weight', allergies: p.allergies ?? '', conditions: p.conditions ?? '',
    lifestyle: [label(ACT, p.activity), p.mealsPerDay ? `${p.mealsPerDay} meals a day` : null, p.snacksPerDay ? `${p.snacksPerDay} snacks` : null, p.routineNote].filter(Boolean).join(', '), includeContext: true,
  }));
  const [detailsOpen, setDetailsOpen] = useState(false); const [consentOpen, setConsentOpen] = useState(false);
  const [phase, setPhase] = useState<'form' | 'streaming' | 'done' | 'incomplete'>('form'); const [chars, setChars] = useState(0); const [plan, setPlan] = useState<DietPlan | null>(null); const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<SavedPlan[] | null>(null); const [viewing, setViewing] = useState<SavedPlan | null>(null); const [delPlan, setDelPlan] = useState<SavedPlan | null>(null);
  const ctl = useRef<AbortController | null>(null); const lastInput = useRef<Omit<PlanInput, 'context'> | null>(null);
  const loadSaved = useCallback(() => { w.listPlans().then(setSaved).catch(() => setSaved([])); }, [w]);
  useEffect(loadSaved, [loadSaved]); useEffect(() => () => ctl.current?.abort(), []);
  const context = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => sumLogs(state.logs.filter((l) => l.date === addDays(todayKey(), -i)))).filter((t) => t.values.kcal > 0);
    if (!days.length) return ''; const avg = (k: NutrientKey) => Math.round(days.reduce((s, x) => s + x.values[k], 0) / days.length);
    return `Over ${days.length} logged day(s) this week the person averaged about ${avg('kcal')} kcal, ${avg('protein')} g protein, ${avg('carbs')} g carbs, ${avg('fat')} g fat per day. Their own daily targets are about ${targets.kcal} kcal and ${targets.protein} g protein.`;
  }, [state.logs, targets]);
  const medical = hasMedicalDisclosure(d.conditions);

  const generate = async () => {
    setConsentOpen(false); setErr(null); setChars(0); setPlan(null); setPhase('streaming'); ctl.current = new AbortController();
    const input: PlanInput = { ...d, adultConfirmed: true, consent: true, context: d.includeContext ? context : '' };
    lastInput.current = { ...d, adultConfirmed: true, consent: true };
    try { const r = await streamDietPlan(input, setChars, ctl.current.signal); if (r) { setPlan(r); setPhase('done'); } else setPhase('incomplete'); }
    catch (e) { if ((e as Error).name === 'AbortError') { setPhase('form'); return; } setErr(errMsg(e)); setPhase('form'); }
  };
  const savePlan = async () => { if (!plan || !lastInput.current) return; try { await w.savePlan(`${d.goal} · ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`, lastInput.current, plan); toast.show('Plan saved'); loadSaved(); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } };
  const TILES: NutrientKey[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar'];
  return (
    <div className="stack-lg">
      <PhotoBanner photo={PHOTOS.fruitPlate} height={140}><b>A one-day menu, built around you</b><div className="small">Your diet, goals and allergies — reviewed by you.</div></PhotoBanner>
      <ListRow icon="user" title="Your details" sub={`${label(DIET, d.diet) ?? d.diet} · ${d.goal}${d.allergies ? ` · avoids ${d.allergies}` : ''}`} onClick={() => setDetailsOpen(true)} />
      <section className="stack">
        <div className="row between"><h2>Daily targets</h2><a className="btn link" href="#/targets"><Icon name="edit" size={16} /> Edit</a></div>
        <div className="grid3">{TILES.map((k) => { const [ic, col] = NUTRIENT_ICON[k]!; const n = NUTRIENT[k]; return <div key={k} className="glass tile"><span style={{ color: col }}><Icon name={ic} size={22} /></span><span className="label">{k === 'kcal' ? 'Calories' : n.name}</span><span className="val" style={{ fontSize: '1.0625rem' }}>{num(targets[k])} {n.unit}</span></div>; })}</div>
      </section>
      {phase === 'streaming' && <section className="glass card"><Spinner label="Drafting your one-day menu…" /><p className="small muted" aria-live="polite">{chars > 0 ? `Received ${num(chars)} characters so far.` : 'Waiting for the first words…'}</p><button className="btn secondary sm" onClick={() => ctl.current?.abort()}>Cancel</button></section>}
      {phase === 'incomplete' && <Notice kind="error">The plan came back incomplete, so nothing is shown. <button className="btn link" onClick={() => setPhase('form')}>Try again</button></Notice>}
      {err && <Notice kind="error">{err}</Notice>}
      {phase === 'done' && plan && <PlanView plan={plan} extraReview={medical} actions={<div className="row"><button className="btn primary" onClick={savePlan}>Save plan</button><button className="btn secondary" onClick={() => setPhase('form')}>New plan</button></div>} />}
      {phase !== 'streaming' && phase !== 'done' && (isDemo
        ? <Notice kind="info">AI diet plans need a real account. <button className="btn link" onClick={() => void logout()}>Sign in or create an account</button></Notice>
        : <button className="btn primary block" onClick={() => setConsentOpen(true)}><Icon name="sparkle" size={18} /> Create diet plan</button>)}
      <ListRow icon="medkit" title="Medical conditions" sub={d.conditions.trim() ? d.conditions : 'E.g. diabetes, hypertension, PCOS — optional'} onClick={() => setDetailsOpen(true)} />
      {medical && <Notice kind="warn">Because you listed a medical condition, please review any plan with a doctor or registered dietitian before changing how you eat.</Notice>}
      <Notice kind="info">General ideas for healthy adults — <b>not medical or dietary treatment</b>. Plans never change your diary; you choose what you actually ate.</Notice>
      <section className="stack"><h2>Previous plans</h2>
        {saved === null ? <Spinner label="Loading…" /> : saved.length === 0 ? <p className="small muted">Saved plans appear here.</p> : <ul className="list">{saved.map((s) => <li key={s.id} className="glass card tight"><div className="row between nowrap"><div className="item-main"><b>{s.title}</b><span className="small muted">{new Date(s.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div><div className="row nowrap"><button className="btn secondary sm" onClick={() => setViewing(s)}>View</button><button className="btn ghost sm" onClick={() => setDelPlan(s)} aria-label={`Delete ${s.title}`}>Delete</button></div></div></li>)}</ul>}
      </section>
      {detailsOpen && <Dialog title="Your details for this plan" description="Pre-filled from your profile. Changes here only affect this plan." onClose={() => setDetailsOpen(false)}>
        <Field label="Dietary preference">{(x) => <select {...x} className="input" value={d.diet} onChange={(e) => setD({ ...d, diet: e.target.value as typeof d.diet })}>{DIET.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
        <Field label="Goal">{(x) => <input {...x} className="input" maxLength={60} value={d.goal} onChange={(e) => setD({ ...d, goal: e.target.value })} />}</Field>
        <Field label="Allergies or foods to avoid">{(x) => <input {...x} className="input" maxLength={300} value={d.allergies} onChange={(e) => setD({ ...d, allergies: e.target.value })} />}</Field>
        <Field label="Medical conditions (optional)" hint="If you list any, the plan will recommend clinician review. It won’t tailor treatment.">{(x) => <textarea {...x} className="input" maxLength={500} value={d.conditions} onChange={(e) => setD({ ...d, conditions: e.target.value })} />}</Field>
        <Field label="Lifestyle & routine">{(x) => <input {...x} className="input" maxLength={300} value={d.lifestyle} onChange={(e) => setD({ ...d, lifestyle: e.target.value })} />}</Field>
        <label className="check"><input type="checkbox" checked={d.includeContext && !!context} disabled={!context} onChange={(e) => setD({ ...d, includeContext: e.target.checked })} /><span>Include a summary of my recent diary{context ? '' : ' (nothing logged this week)'}</span></label>
        <button className="btn primary" onClick={() => setDetailsOpen(false)}>Done</button>
      </Dialog>}
      {consentOpen && <ConsentDialog onClose={() => setConsentOpen(false)} onConfirm={generate} />}
      {viewing && <Dialog title={viewing.title} onClose={() => setViewing(null)} wide><PlanView plan={viewing.plan} extraReview={hasMedicalDisclosure(viewing.input.conditions)} /></Dialog>}
      {delPlan && <ConfirmDialog title="Delete this plan?" body="Foods you’ve logged are not affected." confirmLabel="Delete plan" onClose={() => setDelPlan(null)} onConfirm={async () => { const x = delPlan; setDelPlan(null); try { await w.deletePlan(x.id); loadSaved(); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } }} />}
    </div>
  );
}
function ConsentDialog({ onClose, onConfirm }: { onClose: () => void; onConfirm: () => void }) {
  const [adult, setAdult] = useState(false); const [consent, setConsent] = useState(false);
  return (
    <Dialog title="Before we create your plan" onClose={onClose}>
      <label className="check"><input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} /><span>I’m 18 or older.</span></label>
      <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>I agree to send my details to an AI service to draft a one-day example menu.</span></label>
      <button className="btn primary" disabled={!adult || !consent} onClick={onConfirm}><Icon name="sparkle" size={18} /> Create diet plan</button>
    </Dialog>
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
            <ul className="list">{m.items.map((i, idx) => <li key={idx} className="frost card tight"><div className="row between nowrap"><div className="item-main"><b>{i.food}</b><span className="small muted">{i.quantity}{i.kcal !== undefined ? ` · ≈ ${num(i.kcal)} kcal` : ''}{i.protein !== undefined ? ` · P ${num(i.protein)} g` : ''}{i.carbs !== undefined ? ` · C ${num(i.carbs)} g` : ''}{i.fat !== undefined ? ` · F ${num(i.fat)} g` : ''}</span></div><button className="btn secondary sm" onClick={() => setLogItem(i.food)}>I ate this</button></div></li>)}</ul></div>))}
        {plan.totals.kcal !== undefined && <p><b>Approximate day total:</b> {num(plan.totals.kcal)} kcal{plan.totals.protein ? ` · P ${num(plan.totals.protein)} g` : ''}{plan.totals.carbs ? ` · C ${num(plan.totals.carbs)} g` : ''}{plan.totals.fat ? ` · F ${num(plan.totals.fat)} g` : ''}</p>}
        {plan.notes.length > 0 && <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>{plan.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>}
        <p className="tiny muted">Numbers are rough estimates. “I ate this” lets you pick the real food and amount — only then is it added to your diary.</p>
        {actions}</section>
      {logItem && !picked && <Dialog title={`Log “${logItem}”`} description="Pick the closest food, then confirm the amount you actually ate." onClose={() => setLogItem(null)} wide><FoodPicker initialQuery={logItem.split(/[,(]/)[0]} onPick={setPicked} /></Dialog>}
      {picked && <ServingDialog food={picked} onClose={() => { setPicked(null); setLogItem(null); }} onSubmit={(c) => { addLogs([makeLog(picked, { date: todayKey(), meal: c.meal, servingLabel: c.servingLabel, servingAmount: c.servingAmount, quantity: c.quantity, provenance: 'manual' })]); toast.show(`Added ${picked.name} to ${MEAL_LABEL[c.meal]}`); setPicked(null); setLogItem(null); }} />}
    </div>
  );
}

// ───────── extra intake (kept out of diary totals) ─────────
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
      <Notice kind="info"><b>Extra intake — never added to your diary totals.</b> Use it for things you can’t log as food, such as a supplement. Don’t re-enter foods already in your diary. This records amounts eaten, not blood levels.</Notice>
      <section className="glass card"><h2>Record extra intake</h2>
        <Field label="Date" error={touched ? dateErr : null}>{(p) => <input {...p} className="input" type="date" max={todayKey()} value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        {diaryCount > 0 && <p className="small muted">Your diary already has {diaryCount} entr{diaryCount === 1 ? 'y' : 'ies'} for this day — only record intake that isn’t in it.</p>}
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

// ───────── lab results (measured; never merged with intake; no interpretation) ─────────
function RangeBar({ r }: { r: LabRecord }) {
  if (r.refLow === undefined || r.refHigh === undefined || r.refHigh <= r.refLow) return null;
  const span = r.refHigh - r.refLow; const lo = r.refLow - span * 0.28, hi = r.refHigh + span * 0.28;
  const pos = Math.max(2, Math.min(98, ((r.value - lo) / (hi - lo)) * 100));
  return <div className="range-bar" aria-hidden="true"><i style={{ left: `${pos}%` }} /></div>;
}
const STATUS_TEXT = { below: 'Below printed range', within: 'Within printed range', above: 'Above printed range' } as const;

function LabsTab() {
  const w = useWellness(); const toast = useToast(); const { isDemo } = useAuth();
  const [items, setItems] = useState<LabRecord[] | null>(null); const [err, setErr] = useState<string | null>(null); const [del, setDel] = useState<LabRecord | null>(null);
  const [manual, setManual] = useState(false); const [all, setAll] = useState(false);
  const [upload, setUpload] = useState<{ status: 'reading' | 'review'; rows: (LabExtract & { keep: boolean; date: string })[] } | null>(null);
  const file = useRef<HTMLInputElement>(null); const ctl = useRef<AbortController | null>(null);
  useEffect(() => { w.listLabs().then(setItems).catch((e) => { setErr(errMsg(e)); setItems([]); }); }, [w]);
  useEffect(() => () => ctl.current?.abort(), []);
  const latestDate = items?.[0]?.date; const shown = all ? items ?? [] : (items ?? []).filter((r) => r.date === latestDate);

  const onFile = async (f?: File) => {
    if (!f) return; setErr(null); setUpload({ status: 'reading', rows: [] }); ctl.current = new AbortController();
    try {
      const r = await extractLabReport(f, ctl.current.signal);
      const d = r.reportDate && r.reportDate <= todayKey() ? r.reportDate : todayKey();
      if (!r.items.length) { setUpload(null); setErr('No numeric results could be read from that file. Try a clearer photo, or add results manually.'); return; }
      setUpload({ status: 'review', rows: r.items.map((x) => ({ ...x, keep: true, date: x.date && x.date <= todayKey() ? x.date : d })) });
    } catch (e) { if ((e as Error).name === 'AbortError') return; setUpload(null); setErr(errMsg(e)); }
  };
  const saveRows = async () => {
    if (!upload) return; const keep = upload.rows.filter((r) => r.keep); const added: LabRecord[] = []; const failed: string[] = [];
    for (const r of keep) { try { added.push(await w.addLab({ testName: r.testName, value: r.value, unit: r.unit || '—', date: r.date, refLow: r.refLow ?? undefined, refHigh: r.refHigh ?? undefined })); } catch { failed.push(r.testName); } }
    setItems((x) => [...added, ...(x ?? [])].sort((a, b) => b.date.localeCompare(a.date))); setUpload(null);
    toast.show(failed.length ? `Saved ${added.length}; couldn’t save ${failed.join(', ')}` : `Saved ${added.length} result${added.length === 1 ? '' : 's'}`, { kind: failed.length ? 'error' : 'ok' });
  };
  return (
    <div className="stack-lg">
      <input ref={file} hidden type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      {isDemo ? <Notice kind="info">Reading reports with AI needs a real account. You can still add results manually in the demo.</Notice> : (
        <button className="glass glass-green list-row" onClick={() => file.current?.click()} disabled={upload?.status === 'reading'} style={{ minHeight: 76 }}>
          <span className="ic" style={{ color: '#fff' }}><Icon name="flask" size={28} /></span><span className="txt"><b>Upload your latest report</b><span style={{ color: 'rgba(255,255,255,.88)' }}>PDF, image or photo · you review before saving</span></span>
          <span className="icon-btn" style={{ background: '#fff', color: 'var(--green-d)' }} aria-hidden="true"><Icon name="upload" size={18} /></span>
        </button>)}
      <button className="btn secondary" onClick={() => setManual(true)}><Icon name="plus" size={18} /> Add a result manually</button>
      {upload?.status === 'reading' && <section className="glass card"><Spinner label="Reading your report…" /><button className="btn secondary sm" onClick={() => { ctl.current?.abort(); setUpload(null); }}>Cancel</button></section>}
      {err && <Notice kind="error">{err}</Notice>}
      {upload?.status === 'review' && (
        <section className="glass card">
          <h2>Check what we read</h2>
          <Notice kind="warn">AI transcription can misread numbers. Compare each row with your report before saving; untick anything wrong.</Notice>
          <ul className="list">{upload.rows.map((r, i) => (
            <li key={i} className="frost card tight">
              <label className="check" style={{ minHeight: 0 }}><input type="checkbox" checked={r.keep} onChange={(e) => setUpload({ ...upload, rows: upload.rows.map((x, j) => (j === i ? { ...x, keep: e.target.checked } : x)) })} />
                <span><b>{r.testName}: {num(r.value)} {r.unit}</b><span className="small muted" style={{ display: 'block' }}>{r.refLow !== null || r.refHigh !== null ? `Printed range ${r.refLow ?? '…'} – ${r.refHigh ?? '…'}` : 'No range printed'} · {longDate(r.date)}</span></span></label>
            </li>))}</ul>
          <div className="row"><button className="btn secondary grow" onClick={() => setUpload(null)}>Discard</button><button className="btn primary grow" disabled={!upload.rows.some((r) => r.keep)} onClick={saveRows}>Save {upload.rows.filter((r) => r.keep).length} result{upload.rows.filter((r) => r.keep).length === 1 ? '' : 's'}</button></div>
        </section>)}
      {items === null ? <Spinner label="Loading…" /> : items.length === 0 ? <Empty icon="flask" title="No lab results yet" text="Upload a report or add results manually. They’re kept separate from your food diary." /> : (
        <section className="glass card">
          <div className="row between"><h2>Your results <span className="small muted" style={{ fontWeight: 500 }}>{all ? 'All dates' : latestDate && longDate(latestDate)}</span></h2><button className="btn link" onClick={() => setAll(!all)}>{all ? 'Latest only' : 'View all'} <Icon name="arrow" size={16} /></button></div>
          <ul className="list">{shown.map((r) => { const st = rangeStatus(r); return (
            <li key={r.id} className="stack" style={{ gap: 6, paddingBottom: 10, borderBottom: '1px solid var(--line)' }}>
              <div className="row between nowrap" style={{ alignItems: 'flex-start' }}>
                <div className="item-main"><b>{r.testName}</b>{all && <span className="tiny muted">{shortDate(r.date)}</span>}</div>
                <div style={{ textAlign: 'right', flex: 'none' }}><b>{num(r.value)} {r.unit}</b>{(r.refLow !== undefined || r.refHigh !== undefined) && <div className="tiny muted">({r.refLow !== undefined ? num(r.refLow) : '…'} – {r.refHigh !== undefined ? num(r.refHigh) : '…'})</div>}</div>
              </div>
              <div className="row nowrap" style={{ gap: 10 }}>
                <div className="grow"><RangeBar r={r} /></div>
                {st && <span className={`pill ${st === 'within' ? '' : 'amber'}`} style={{ flex: 'none' }} title="Compared only with the range printed on your report">{STATUS_TEXT[st]}</span>}
                <button className="icon-btn plain" onClick={() => setDel(r)} aria-label={`Delete ${r.testName}`}><Icon name="trash" size={18} /></button>
              </div>
              {r.note && <span className="tiny muted">{r.note}</span>}
            </li>); })}</ul>
        </section>)}
      <div className="glass card tight row nowrap" style={{ alignItems: 'flex-start' }}><span style={{ color: 'var(--green)' }}><Icon name="info" size={20} /></span>
        <p className="small">Results are compared only with the reference range printed on your report — not interpreted. Ranges differ between labs, and a result outside them isn’t a diagnosis. Please discuss your results with your doctor.</p></div>
      {manual && <ManualLab onClose={() => setManual(false)} onSaved={(r) => { setItems((x) => [r, ...(x ?? [])].sort((a, b) => b.date.localeCompare(a.date))); setManual(false); toast.show('Lab result saved'); }} />}
      {del && <ConfirmDialog title="Delete this lab result?" body="This can’t be undone." confirmLabel="Delete" onClose={() => setDel(null)} onConfirm={async () => { const r = del; setDel(null); try { await w.deleteLab(r.id); setItems((x) => (x ?? []).filter((y) => y.id !== r.id)); } catch (x) { toast.show(errMsg(x), { kind: 'error' }); } }} />}
    </div>
  );
}
function ManualLab({ onClose, onSaved }: { onClose: () => void; onSaved: (r: LabRecord) => void }) {
  const w = useWellness(); const [f, setF] = useState({ testName: '', value: '', unit: '', date: todayKey(), refLow: '', refHigh: '', note: '' }); const [touched, setTouched] = useState(false); const [err, setErr] = useState<string | null>(null);
  const n = (s: string) => (s.trim() === '' ? undefined : Number(s));
  const e = { name: f.testName.trim() ? null : 'Enter the test name.', value: f.value.trim() === '' || !Number.isFinite(Number(f.value)) ? 'Enter the result as a number.' : null, unit: f.unit.trim() ? null : 'Enter the unit as printed.', date: isValidDateKey(f.date) && f.date <= todayKey() ? null : 'Choose a valid date.', ref: (n(f.refLow) !== undefined && !Number.isFinite(n(f.refLow))) || (n(f.refHigh) !== undefined && !Number.isFinite(n(f.refHigh))) ? 'Range values must be numbers.' : n(f.refLow) !== undefined && n(f.refHigh) !== undefined && n(f.refLow)! > n(f.refHigh)! ? 'Low must not be above high.' : null };
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const save = async () => { setTouched(true); if (Object.values(e).some(Boolean)) return; try { onSaved(await w.addLab({ testName: f.testName, value: Number(f.value), unit: f.unit, date: f.date, refLow: n(f.refLow), refHigh: n(f.refHigh), note: f.note })); } catch (x) { setErr(errMsg(x)); } };
  return (
    <Dialog title="Add a lab result" description="Copy it exactly as printed on your report." onClose={onClose}>
      <Field label="Test name" error={touched ? e.name : null}>{(p) => <input {...p} className="input" value={f.testName} onChange={(x) => set('testName')(x.target.value)} placeholder="e.g. Vitamin D (25-OH)" />}</Field>
      <div className="grid2"><Field label="Result" error={touched ? e.value : null}>{(p) => <input {...p} className="input" inputMode="decimal" value={f.value} onChange={(x) => set('value')(x.target.value)} />}</Field>
        <Field label="Unit" error={touched ? e.unit : null}>{(p) => <input {...p} className="input" value={f.unit} onChange={(x) => set('unit')(x.target.value)} placeholder="ng/mL" />}</Field></div>
      <Field label="Test date" error={touched ? e.date : null}>{(p) => <input {...p} className="input" type="date" max={todayKey()} value={f.date} onChange={(x) => set('date')(x.target.value)} />}</Field>
      <div className="grid2"><Field label="Range low (optional)" error={touched ? e.ref : null}>{(p) => <input {...p} className="input" inputMode="decimal" value={f.refLow} onChange={(x) => set('refLow')(x.target.value)} />}</Field>
        <Field label="Range high (optional)">{(p) => <input {...p} className="input" inputMode="decimal" value={f.refHigh} onChange={(x) => set('refHigh')(x.target.value)} />}</Field></div>
      <Field label="Note (optional)">{(p) => <input {...p} className="input" maxLength={300} value={f.note} onChange={(x) => set('note')(x.target.value)} />}</Field>
      {err && <Notice kind="error">{err}</Notice>}
      <button className="btn primary" onClick={save}>Save lab result</button>
      <button className="btn link" onClick={() => go('/help')}>Why doesn’t Nutriora interpret results?</button>
    </Dialog>
  );
}
