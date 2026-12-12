import { useMemo, useState } from 'react';
import { estimateGoals, referenceTargets } from '../domain/calc';
import { num } from '../domain/format';
import { NUTRIENTS, type NutrientKey } from '../domain/nutrients';
import { useNutri } from '../store/local';
import { Disclaimer, Icon, NUTRIENT_ICON, Notice, PageHead, useToast } from './kit';
import { go } from './router';
import { PHOTOS, PhotoBanner } from './media';

const MAIN: NutrientKey[] = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar'];
type Form = Record<NutrientKey, string>;
const toForm = (t: Record<NutrientKey, number>) => Object.fromEntries(NUTRIENTS.map((n) => [n.key, String(t[n.key])])) as Form;

export function Targets() {
  const { state, targets, saveTargets } = useNutri(); const toast = useToast();
  const [f, setF] = useState<Form>(() => toForm(targets)); const [more, setMore] = useState(false); const [notes, setNotes] = useState<string[] | null>(null); const [why, setWhy] = useState<string | null>(null); const [touched, setTouched] = useState(false);
  const err = (k: NutrientKey) => { const v = f[k].trim(); if (v === '' || !Number.isFinite(Number(v)) || Number(v) < 0) return 'Enter 0 or more'; if (k === 'kcal' && Number(v) === 0) return 'Must be above 0'; return null; };
  const bad = NUTRIENTS.filter((n) => err(n.key)).map((n) => n.key);
  const dirty = useMemo(() => NUTRIENTS.some((n) => Number(f[n.key]) !== targets[n.key]), [f, targets]);
  const estimate = () => { const r = estimateGoals(state.profile); setWhy(null); if (!r.ok) { setNotes(null); setWhy(r.reason); return; } setF(toForm(r.estimate.targets)); setNotes([`Estimated maintenance ≈ ${num(r.estimate.tdee)} kcal/day (resting ≈ ${num(r.estimate.bmr)}).`, ...r.estimate.notes]); };
  const save = () => { setTouched(true); if (bad.length) { toast.show('Please fix the highlighted targets', { kind: 'error' }); if (bad.some((k) => !MAIN.includes(k))) setMore(true); return; } saveTargets(Object.fromEntries(NUTRIENTS.map((n) => [n.key, Number(f[n.key])])) as Record<NutrientKey, number>); toast.show('Targets saved'); };
  const tile = (k: NutrientKey, big: boolean) => {
    const n = NUTRIENTS.find((x) => x.key === k)!; const [ic, col] = NUTRIENT_ICON[k] ?? ['leaf', '#43a047']; const e = touched ? err(k) : null;
    return (
      <label key={k} className={`glass tile ${k === 'kcal' ? 'active' : ''}`} style={big ? undefined : { padding: 12 }}>
        <span style={{ color: col }}><Icon name={ic} size={big ? 26 : 22} /></span>
        <span className="label">{n.short === n.name ? n.name : n.short} ({n.unit}){n.kind === 'limit' ? ' · limit' : ''}</span>
        <input className="val" inputMode="decimal" aria-invalid={!!e} value={f[k]} onChange={(ev) => setF({ ...f, [k]: ev.target.value })}
          style={{ border: 0, background: 'transparent', padding: 0, width: '100%', fontSize: big ? '1.5rem' : '1.125rem', fontWeight: 800, outline: 'none', color: e ? 'var(--red)' : 'inherit' }} />
        {e && <span className="err tiny">{e}</span>}
      </label>);
  };
  return (
    <div className="page narrow">
      <PageHead title="Daily targets" sub="Set your daily nutrition goals based on your needs." right={<button className="btn link" onClick={() => { setF(toForm(referenceTargets())); setNotes(null); setWhy(null); }}><Icon name="refresh" size={18} /> Reset</button>} />
      <PhotoBanner photo={PHOTOS.scaleBerries} height={130}><b>Targets are a guide, not a rule.</b><div className="small">Adjust them to fit your life.</div></PhotoBanner>
      <div className="grid2">{MAIN.map((k) => tile(k, true))}</div>
      <button className="btn secondary" onClick={estimate}><Icon name="sparkle" size={18} /> Use estimated goals</button>
      {why && <Notice kind="warn">{why} <button className="btn link" onClick={() => go('/profile?edit=about')}>Add details</button></Notice>}
      {notes && <Notice kind="info"><ul style={{ margin: 0, paddingLeft: 18 }}>{notes.map((n) => <li key={n}>{n}</li>)}</ul><b>Review, then save.</b></Notice>}
      <section className="glass card">
        <button className="row between nowrap" style={{ background: 'none', border: 0, padding: 0, minHeight: 44, width: '100%' }} aria-expanded={more} onClick={() => setMore(!more)}><h2>More targets (optional)</h2><Icon name={more ? 'minus' : 'plus'} /></button>
        {more && <div className="grid3">{NUTRIENTS.filter((n) => !MAIN.includes(n.key)).map((n) => tile(n.key, false))}</div>}
      </section>
      <p className="small muted">General reference values you can edit — not personal medical recommendations. Sodium and sugar are upper limits.</p>
      <button className="btn primary block" onClick={save} disabled={!dirty}><Icon name="save" size={18} /> Save targets</button>
      <Disclaimer />
    </div>
  );
}
