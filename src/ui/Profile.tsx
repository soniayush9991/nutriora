import { useMemo, useState } from 'react';
import { estimateGoals, referenceTargets } from '../domain/calc';
import { num } from '../domain/format';
import { GROUP_LABELS, NUTRIENTS, type NutrientGroup, type NutrientKey } from '../domain/nutrients';
import type { Activity, Diet, Goal, Profile as P, Sex } from '../domain/types';
import { api, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { AvatarEditor } from './Avatar';
import { PortraitSection } from './Portrait';
import { ConfirmDialog, Dialog, Disclaimer, Field, Notice, PageHead, useToast } from './kit';
import { back } from './router';

const ACT: [Activity, string][] = [['seated', 'Mostly seated'], ['light', 'Lightly active'], ['moderate', 'Moderately active'], ['active', 'Very active'], ['athlete', 'Athlete level']];
const DIET: [Diet, string][] = [['vegetarian', 'Vegetarian'], ['eggetarian', 'Eggetarian'], ['non_vegetarian', 'Non-vegetarian'], ['vegan', 'Vegan'], ['jain', 'Jain']];
const GOAL: [Goal, string][] = [['maintain', 'Maintain weight'], ['lose', 'Lose weight'], ['gain', 'Gain weight'], ['muscle', 'Build muscle'], ['custom', 'Custom']];
const numOrU = (s: string) => (s.trim() === '' ? undefined : Number(s));

export function Profile() {
  const { state, targets, setProfile, saveTargets, eraseAll } = useNutri(); const { user, isDemo, logout } = useAuth(); const toast = useToast();
  const [p, setP] = useState<P>(state.profile);
  const [t, setT] = useState<Record<NutrientKey, string>>(() => Object.fromEntries(NUTRIENTS.map((n) => [n.key, String(targets[n.key])])) as Record<NutrientKey, string>);
  const [touched, setTouched] = useState(false); const [est, setEst] = useState<{ notes: string[] } | null>(null); const [estErr, setEstErr] = useState<string | null>(null);
  const [erase, setErase] = useState(false); const [delAcct, setDelAcct] = useState(false);
  const E = {
    age: p.age !== undefined && (!Number.isFinite(p.age) || p.age < 13 || p.age > 120) ? 'Age must be between 13 and 120.' : null,
    h: p.heightCm !== undefined && (!Number.isFinite(p.heightCm) || p.heightCm < 100 || p.heightCm > 250) ? 'Height must be between 100 and 250 cm.' : null,
    w: p.weightKg !== undefined && (!Number.isFinite(p.weightKg) || p.weightKg < 30 || p.weightKg > 350) ? 'Weight must be between 30 and 350 kg.' : null,
  };
  const tErr = (k: NutrientKey) => { const v = t[k].trim(); return v === '' || !Number.isFinite(Number(v)) || Number(v) < 0 ? 'Enter 0 or more.' : Number(v) === 0 && k === 'kcal' ? 'Calories must be above 0.' : null; };
  const anyTErr = NUTRIENTS.some((n) => tErr(n.key));
  const valid = !E.age && !E.h && !E.w && !anyTErr;
  const dirty = useMemo(() => JSON.stringify(p) !== JSON.stringify(state.profile) || NUTRIENTS.some((n) => Number(t[n.key]) !== targets[n.key]), [p, t, state.profile, targets]);
  const set = <K extends keyof P>(k: K, v: P[K]) => setP((x) => ({ ...x, [k]: v }));
  const estimate = () => {
    const r = estimateGoals(p); setEstErr(null);
    if (!r.ok) { setEst(null); setEstErr(r.reason); return; }
    setT(Object.fromEntries(NUTRIENTS.map((n) => [n.key, String(r.estimate.targets[n.key])])) as Record<NutrientKey, string>); setEst({ notes: [`Estimated maintenance ≈ ${num(r.estimate.tdee)} kcal/day (resting ≈ ${num(r.estimate.bmr)}).`, ...r.estimate.notes] });
    toast.show('Estimated goals filled in — review, then save');
  };
  const reset = () => { setT(Object.fromEntries(NUTRIENTS.map((n) => [n.key, String(referenceTargets()[n.key])])) as Record<NutrientKey, string>); setEst(null); setEstErr(null); };
  const save = () => { setTouched(true); if (!valid) { toast.show('Please fix the highlighted fields', { kind: 'error' }); return; } setProfile(p); saveTargets(Object.fromEntries(NUTRIENTS.map((n) => [n.key, Number(t[n.key])])) as Record<NutrientKey, number>); toast.show('Profile and targets saved'); };
  const exportData = async () => {
    let account: unknown = null; if (!isDemo) { try { account = await api('/api/account/export'); } catch { /* local export still works */ } }
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), nutrition: state, account }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nutriora-export.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  const sh = (k: string) => (touched ? (E as any)[k] : null);
  return (
    <div className="page">
      <PageHead eyebrow="You" title="Profile & goals" onBack={() => back('/')} right={dirty ? <span className="pill warn">Unsaved changes</span> : undefined} />
      <div className="cols">
        <div className="stack-lg">
          <section className="glass card"><h2>About you</h2>
            <Field label="Name">{(x) => <input {...x} className="input" value={p.name ?? ''} onChange={(e) => set('name', e.target.value)} autoComplete="given-name" />}</Field>
            <div className="grid2">
              <Field label="Age" error={sh('age')}>{(x) => <input {...x} className="input" inputMode="numeric" value={p.age ?? ''} onChange={(e) => set('age', numOrU(e.target.value))} />}</Field>
              <Field label="Sex">{(x) => <select {...x} className="input" value={p.sex ?? ''} onChange={(e) => set('sex', (e.target.value || undefined) as Sex | undefined)}><option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select>}</Field>
              <Field label="Height (cm)" error={sh('h')}>{(x) => <input {...x} className="input" inputMode="decimal" value={p.heightCm ?? ''} onChange={(e) => set('heightCm', numOrU(e.target.value))} />}</Field>
              <Field label="Weight (kg)" error={sh('w')}>{(x) => <input {...x} className="input" inputMode="decimal" value={p.weightKg ?? ''} onChange={(e) => set('weightKg', numOrU(e.target.value))} />}</Field>
            </div>
            <Field label="Activity">{(x) => <select {...x} className="input" value={p.activity ?? ''} onChange={(e) => set('activity', (e.target.value || undefined) as Activity | undefined)}><option value="">Select</option>{ACT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
            <Field label="Diet" hint="Saved for your reference and diet planning. It doesn’t filter the food catalogue.">{(x) => <select {...x} className="input" value={p.diet ?? ''} onChange={(e) => set('diet', (e.target.value || undefined) as Diet | undefined)}><option value="">Select</option>{DIET.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
            <Field label="Goal">{(x) => <select {...x} className="input" value={p.goal ?? ''} onChange={(e) => set('goal', (e.target.value || undefined) as Goal | undefined)}><option value="">Select</option>{GOAL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
          </section>
          <section className="glass card"><h2>Daily targets</h2>
            <p className="small muted">General reference values you can edit — not personal medical recommendations. Sodium and sugar are shown as upper limits.</p>
            <div className="row"><button className="btn secondary" onClick={estimate}>Use estimated goals</button><button className="btn ghost" onClick={reset}>Reset</button></div>
            {estErr && <Notice kind="warn">{estErr}</Notice>}
            {est && <Notice kind="info"><ul style={{ margin: 0, paddingLeft: 18 }}>{est.notes.map((n) => <li key={n}>{n}</li>)}</ul></Notice>}
            {(['energy', 'macro', 'mineral', 'vitamin', 'bvitamin'] as NutrientGroup[]).map((g, gi) => (
              <details key={g} open={gi < 2}><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontWeight: 600, cursor: 'pointer' }}>{GROUP_LABELS[g]}</summary>
                <div className="stack">{NUTRIENTS.filter((n) => n.group === g).map((n) => <Field key={n.key} label={`${n.name} (${n.unit})${n.kind === 'limit' ? ' — upper limit' : ''}`} error={touched ? tErr(n.key) : null}>{(x) => <input {...x} className="input" inputMode="decimal" value={t[n.key]} onChange={(e) => setT({ ...t, [n.key]: e.target.value })} />}</Field>)}</div></details>))}
            <button className="btn primary block" onClick={save} disabled={!dirty}>Save changes</button>
          </section>
        </div>
        <div className="stack-lg">
          <section className="glass card"><h2>Avatar</h2><AvatarEditor /></section>
          <section className="glass card"><h2>AI inspiration portrait</h2><PortraitSection /></section>
          <section className="glass card"><h2>Your data</h2>
            <Notice kind="info">Your food diary, profile, targets, saved foods and recipes are stored <b>in this browser only</b>{isDemo ? ' (demo space)' : ''}. Signing in does not sync them to other devices, and clearing browser data can erase them. {!isDemo && 'Avatar, activity, intake, lab results, diet plans and portraits are stored in your account.'}</Notice>
            <button className="btn secondary" onClick={exportData}>Export my data (JSON)</button>
            <button className="btn danger-outline" onClick={() => setErase(true)}>Erase diary data on this device</button>
            {!isDemo && <button className="btn danger-outline" onClick={() => setDelAcct(true)}>Delete my account</button>}
            <p className="tiny muted">Retention: photos and audio are not kept by Nutriora (meal photos are sent to AI for analysis only; voice is converted to text by your browser). Saved portraits, lab results and plans stay until you delete them or your account.</p>
          </section>
          <section className="glass card"><h2>Account</h2>{isDemo ? <p className="small muted">You’re exploring the demo — not a real account.</p> : <p className="small">Signed in as <b>{user?.email}</b></p>}<button className="btn secondary" onClick={() => void logout()}>{isDemo ? 'Leave demo' : 'Sign out'}</button></section>
        </div>
      </div>
      {erase && <ConfirmDialog title="Erase diary data?" body="This removes your diary, saved foods, recipes, profile and targets from this browser. It can’t be undone." confirmLabel="Erase" onClose={() => setErase(false)} onConfirm={() => { eraseAll(); setErase(false); toast.show('Data erased'); }} />}
      {delAcct && <DeleteAccount onClose={() => setDelAcct(false)} />}
      <Disclaimer />
    </div>
  );
}
function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { logout } = useAuth(); const [pw, setPw] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Delete your account?" description="This permanently deletes your account, avatar, portrait, activity, intake, lab results and plans. Diary data in this browser is not touched." onClose={onClose}>
      <Field label="Confirm your password" error={err}>{(x) => <input {...x} className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />}</Field>
      <div className="row"><button className="btn secondary grow" onClick={onClose}>Cancel</button><button className="btn danger grow" disabled={busy || !pw} onClick={async () => { setBusy(true); try { await api('/api/account/delete', { method: 'POST', body: { password: pw } }); await logout(); } catch (e) { setErr(errMsg(e)); setBusy(false); } }}>Delete account</button></div>
    </Dialog>
  );
}
