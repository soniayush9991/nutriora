import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Activity, Diet, Goal, Profile as P, Sex } from '../domain/types';
import { useNutri } from '../store/local';
import { AvatarArt, AvatarEditor } from './Avatar';
import { profileLine, useAvatar } from './You';
import { Dialog, Field, Icon, ListRow, Notice, PageHead, useToast } from './kit';
import { go, useRoute } from './router';

export const ACT: [Activity, string][] = [['seated', 'Mostly seated'], ['light', 'Lightly active'], ['moderate', 'Moderately active'], ['active', 'Very active'], ['athlete', 'Athlete level']];
export const DIET: [Diet, string][] = [['vegetarian', 'Vegetarian'], ['eggetarian', 'Eggetarian'], ['non_vegetarian', 'Non-vegetarian'], ['vegan', 'Vegan'], ['jain', 'Jain']];
export const GOAL: [Goal, string][] = [['maintain', 'Maintain weight'], ['lose', 'Lose weight'], ['gain', 'Gain weight'], ['muscle', 'Build muscle'], ['custom', 'Custom']];
const label = <T extends string>(list: [T, string][], v?: T) => list.find(([k]) => k === v)?.[1];
const numOrU = (s: string) => (s.trim() === '' ? undefined : Number(s));
type Edit = 'about' | 'goals' | 'diet' | 'allergies' | 'conditions' | 'lifestyle' | 'avatar';

export function Profile() {
  const { state, setProfile } = useNutri(); const toast = useToast(); const { params } = useRoute(); const avatar = useAvatar(); const p = state.profile;
  const [edit, setEdit] = useState<Edit | null>(null);
  useEffect(() => { const e = params.get('edit') as Edit | null; if (e) setEdit(e); }, [params]);
  const close = () => { setEdit(null); if (params.get('edit')) go('/profile'); };
  const save = (patch: Partial<P>, msg = 'Saved') => { setProfile({ ...state.profile, ...patch }); toast.show(msg); close(); };
  const none = (v?: string) => (v && v.trim() ? v : 'None');
  return (
    <div className="page narrow">
      <PageHead eyebrow="Personal settings" title="Profile & goals" sub="Keep your details updated for more personalised estimates." />
      <button className="list-row glass" style={{ minHeight: 96 }} onClick={() => setEdit('about')}>
        <span style={{ borderRadius: '50%', overflow: 'hidden', flex: 'none' }}><AvatarArt a={avatar} size={68} /></span>
        <span className="txt"><b style={{ fontSize: '1.125rem' }}>{p.name?.trim() || 'Add your name'}</b><span>{profileLine(p) || 'Age, height and weight'}</span></span><Icon name="chev" size={18} />
      </button>
      <div className="stack">
        <ListRow icon="target" title="Your goals" sub={[label(GOAL, p.goal), p.goalNote].filter(Boolean).join(' · ') || 'Not set'} onClick={() => setEdit('goals')} />
        <ListRow icon="apple" title="Dietary preferences" sub={label(DIET, p.diet) ?? 'No preference set'} onClick={() => setEdit('diet')} />
        <ListRow icon="shield" title="Allergies" sub={none(p.allergies)} onClick={() => setEdit('allergies')} />
        <ListRow icon="medkit" title="Medical conditions" sub={none(p.conditions)} onClick={() => setEdit('conditions')} />
        <ListRow icon="fork" title="Lifestyle & meal routine" sub={[p.mealsPerDay ? `${p.mealsPerDay} meals` : null, p.snacksPerDay ? `${p.snacksPerDay} snacks` : null, label(ACT, p.activity)].filter(Boolean).join(' · ') || 'Not set'} onClick={() => setEdit('lifestyle')} />
        <ListRow icon="flame" title="Daily targets" sub="Calories, macros & micronutrients" href="#/targets" />
        <ListRow icon="user" title="Avatar" sub="Skin tone, hair and shirt" onClick={() => setEdit('avatar')} />
        <ListRow icon="sparkle" title="Inspiration portrait" sub="AI artistic preview" href="#/portrait" />
      </div>
      <a className="list-row glass" href="#/history" style={{ background: 'linear-gradient(140deg, rgba(220,240,210,.75), rgba(255,255,255,.45))' }}><span className="ic"><Icon name="chart" size={26} /></span><span className="txt"><b>Your progress</b><span>See how your intake compares with your targets over time.</span></span><Icon name="chev" size={18} /></a>
      {edit === 'about' && <AboutDialog p={p} onClose={close} onSave={(x) => save(x, 'Details saved')} />}
      {edit === 'goals' && <SimpleDialog title="Your goals" onClose={close} onSave={(f) => save({ goal: (f.goal || undefined) as Goal | undefined, goalNote: f.goalNote.trim() || undefined })} init={{ goal: p.goal ?? '', goalNote: p.goalNote ?? '' }}>
        {(f, set) => <><Field label="Goal">{(x) => <select {...x} className="input" value={f.goal} onChange={(e) => set('goal', e.target.value)}><option value="">Select</option>{GOAL.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
          <Field label="In your words (optional)" hint="e.g. “More energy and better endurance”">{(x) => <input {...x} className="input" maxLength={80} value={f.goalNote} onChange={(e) => set('goalNote', e.target.value)} />}</Field>
          <p className="tiny muted">Changing your goal doesn’t change your targets until you choose “Use estimated goals” on the Daily targets page.</p></>}
      </SimpleDialog>}
      {edit === 'diet' && <SimpleDialog title="Dietary preferences" onClose={close} onSave={(f) => save({ diet: (f.diet || undefined) as Diet | undefined })} init={{ diet: p.diet ?? '' }}>
        {(f, set) => <><Field label="Diet" hint="Used by the diet planner. It doesn’t filter the food catalogue.">{(x) => <select {...x} className="input" value={f.diet} onChange={(e) => set('diet', e.target.value)}><option value="">No preference</option>{DIET.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field></>}
      </SimpleDialog>}
      {edit === 'allergies' && <SimpleDialog title="Allergies" onClose={close} onSave={(f) => save({ allergies: f.allergies.trim() || undefined })} init={{ allergies: p.allergies ?? '' }}>
        {(f, set) => <Field label="Allergies or foods to avoid" hint="Used to keep them out of AI diet plans. Always check labels yourself.">{(x) => <input {...x} className="input" maxLength={300} value={f.allergies} onChange={(e) => set('allergies', e.target.value)} placeholder="e.g. peanuts, shellfish" />}</Field>}
      </SimpleDialog>}
      {edit === 'conditions' && <SimpleDialog title="Medical conditions" onClose={close} onSave={(f) => save({ conditions: f.conditions.trim() || undefined })} init={{ conditions: p.conditions ?? '' }}>
        {(f, set) => <><Notice kind="info">This stays on this device. If you list a condition, diet plans will recommend reviewing them with a doctor or registered dietitian — {`Nutriora`} never tailors treatment.</Notice>
          <Field label="Conditions (optional)">{(x) => <textarea {...x} className="input" maxLength={500} value={f.conditions} onChange={(e) => set('conditions', e.target.value)} placeholder="e.g. diabetes, hypertension, PCOS" />}</Field></>}
      </SimpleDialog>}
      {edit === 'lifestyle' && <SimpleDialog title="Lifestyle & meal routine" onClose={close} onSave={(f) => save({ activity: (f.activity || undefined) as Activity | undefined, mealsPerDay: numOrU(f.meals), snacksPerDay: numOrU(f.snacks), routineNote: f.note.trim() || undefined })}
        init={{ activity: p.activity ?? '', meals: p.mealsPerDay ? String(p.mealsPerDay) : '', snacks: p.snacksPerDay ? String(p.snacksPerDay) : '', note: p.routineNote ?? '' }}
        validate={(f) => ([f.meals, f.snacks].some((v) => v !== '' && !(Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 8)) ? 'Meals and snacks must be whole numbers from 0 to 8.' : null)}>
        {(f, set) => <><Field label="Activity level">{(x) => <select {...x} className="input" value={f.activity} onChange={(e) => set('activity', e.target.value)}><option value="">Select</option>{ACT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
          <div className="grid2"><Field label="Meals per day">{(x) => <input {...x} className="input" inputMode="numeric" value={f.meals} onChange={(e) => set('meals', e.target.value)} />}</Field><Field label="Snacks per day">{(x) => <input {...x} className="input" inputMode="numeric" value={f.snacks} onChange={(e) => set('snacks', e.target.value)} />}</Field></div>
          <Field label="Routine notes (optional)" hint="e.g. early dinner, night shifts, eating window">{(x) => <input {...x} className="input" maxLength={160} value={f.note} onChange={(e) => set('note', e.target.value)} />}</Field></>}
      </SimpleDialog>}
      {edit === 'avatar' && <Dialog title="Avatar" onClose={close}><AvatarEditor /></Dialog>}
    </div>
  );
}

function SimpleDialog<F extends Record<string, string>>({ title, init, onSave, onClose, children, validate }: { title: string; init: F; onSave: (f: F) => void; onClose: () => void; validate?: (f: F) => string | null; children: (f: F, set: (k: keyof F, v: string) => void) => ReactNode }) {
  const [f, setF] = useState<F>(init); const [err, setErr] = useState<string | null>(null);
  const submit = (e: FormEvent) => { e.preventDefault(); const v = validate?.(f) ?? null; setErr(v); if (!v) onSave(f); };
  return <Dialog title={title} onClose={onClose}><form className="stack-lg" onSubmit={submit} noValidate>{children(f, (k, v) => setF({ ...f, [k]: v }))}{err && <Notice kind="error">{err}</Notice>}<div className="row"><button type="button" className="btn secondary grow" onClick={onClose}>Cancel</button><button className="btn primary grow">Save</button></div></form></Dialog>;
}

function AboutDialog({ p, onSave, onClose }: { p: P; onSave: (x: Partial<P>) => void; onClose: () => void }) {
  const [f, setF] = useState({ name: p.name ?? '', age: p.age ? String(p.age) : '', sex: p.sex ?? '', h: p.heightCm ? String(p.heightCm) : '', w: p.weightKg ? String(p.weightKg) : '' });
  const [touched, setTouched] = useState(false);
  const age = numOrU(f.age), h = numOrU(f.h), w = numOrU(f.w);
  const E = { age: age !== undefined && !(age >= 13 && age <= 120) ? 'Age must be between 13 and 120.' : null, h: h !== undefined && !(h >= 100 && h <= 250) ? 'Height must be between 100 and 250 cm.' : null, w: w !== undefined && !(w >= 30 && w <= 350) ? 'Weight must be between 30 and 350 kg.' : null };
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return (
    <Dialog title="About you" description="Used only to estimate targets. Estimates are offered for adults (18+)." onClose={onClose}>
      <form className="stack-lg" noValidate onSubmit={(e) => { e.preventDefault(); setTouched(true); if (E.age || E.h || E.w) return; onSave({ name: f.name.trim() || undefined, age, sex: (f.sex || undefined) as Sex | undefined, heightCm: h, weightKg: w }); }}>
        <Field label="Name">{(x) => <input {...x} className="input" value={f.name} onChange={(e) => set('name')(e.target.value)} autoComplete="given-name" />}</Field>
        <div className="grid2">
          <Field label="Age" error={touched ? E.age : null}>{(x) => <input {...x} className="input" inputMode="numeric" value={f.age} onChange={(e) => set('age')(e.target.value)} />}</Field>
          <Field label="Sex">{(x) => <select {...x} className="input" value={f.sex} onChange={(e) => set('sex')(e.target.value)}><option value="">Select</option><option value="female">Female</option><option value="male">Male</option><option value="other">Other</option></select>}</Field>
          <Field label="Height (cm)" error={touched ? E.h : null}>{(x) => <input {...x} className="input" inputMode="decimal" value={f.h} onChange={(e) => set('h')(e.target.value)} />}</Field>
          <Field label="Weight (kg)" error={touched ? E.w : null}>{(x) => <input {...x} className="input" inputMode="decimal" value={f.w} onChange={(e) => set('w')(e.target.value)} />}</Field>
        </div>
        <div className="row"><button type="button" className="btn secondary grow" onClick={onClose}>Cancel</button><button className="btn primary grow">Save</button></div>
      </form>
    </Dialog>
  );
}
