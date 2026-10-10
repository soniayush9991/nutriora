import { useEffect, useRef, useState } from 'react';
import { analyzeMealPhoto, checkImage, prepareImage } from '../ai/client';
import { CATALOG_BY_ID } from '../data/foods';
import { makeLog } from '../domain/calc';
import { ApiError, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { Icon, MEAL_LABEL, Notice, PageHead, Spinner, useToast } from './kit';
import { back, go } from './router';
import { ReviewPanel, rowFromAmount, type ReviewRow } from './review';

export function Scan() {
  const { isDemo, logout } = useAuth(); const { addLogs } = useNutri(); const toast = useToast();
  const [phase, setPhase] = useState<'idle' | 'loading' | 'review' | 'error'>('idle');
  const [preview, setPreview] = useState<string | null>(null); const [error, setError] = useState<{ text: string; code?: string } | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]); const [summary, setSummary] = useState('');
  const cam = useRef<HTMLInputElement>(null); const gal = useRef<HTMLInputElement>(null); const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);

  async function onFile(file?: File) {
    if (!file) return;
    const bad = checkImage(file); if (bad) { setError({ text: bad }); setPhase('error'); return; }
    setError(null); setPhase('loading');
    try {
      const { base64, dataUrl } = await prepareImage(file); setPreview(dataUrl);
      ctl.current = new AbortController();
      const r = await analyzeMealPhoto(base64, ctl.current.signal);
      setSummary(r.summary);
      setRows(r.items.map((d) => rowFromAmount(d.label, d.foodId ? CATALOG_BY_ID.get(d.foodId) ?? null : null, d.amount, { confidence: d.confidence, note: d.note, componentOf: d.componentOf })));
      setPhase('review');
    } catch (e) { if ((e as Error).name === 'AbortError') return; setError({ text: errMsg(e), code: e instanceof ApiError ? e.code : undefined }); setPhase('error'); }
  }
  const reset = () => { ctl.current?.abort(); setPhase('idle'); setPreview(null); setRows([]); setError(null); };

  if (isDemo) return (
    <div className="page narrow"><PageHead eyebrow="Meal photo" title="Scan your plate" onBack={() => back('/')} />
      <Notice kind="info">Meal-photo recognition uses AI, which needs a real account. The demo can’t use it, and nothing here is simulated.</Notice>
      <div className="row"><button className="btn primary" onClick={() => void logout()}>Sign in or create an account</button><button className="btn secondary" onClick={() => go('/add')}>Add food manually</button></div></div>);

  return (
    <div className="page narrow">
      <PageHead eyebrow="Meal photo" title="Scan your plate" onBack={() => { reset(); back('/'); }} />
      <input ref={cam} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={gal} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      {phase === 'idle' && (
        <section className="glass card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div className="empty"><div className="ic"><Icon name="camera" size={28} /></div><h2>Add a clear meal photo</h2><p className="small">Show the whole plate from above in good light. AI suggests foods and portions; you review and correct everything before anything is added.</p></div>
          <button className="btn primary block" onClick={() => cam.current?.click()}><Icon name="camera" size={18} /> Take photo</button>
          <button className="btn secondary block" onClick={() => gal.current?.click()}><Icon name="image" size={18} /> Choose photo</button>
          <p className="tiny muted">JPG, PNG or WebP, up to 10 MB. Your photo is sent to the AI service to read it and isn’t saved by Nutriora.</p>
        </section>)}
      {phase !== 'idle' && preview && <div className="glass" style={{ borderRadius: 24, overflow: 'hidden', position: 'relative' }}><img src={preview} alt="Your meal photo" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', display: 'block' }} /><button className="icon-btn" style={{ position: 'absolute', top: 8, right: 8 }} onClick={reset} aria-label="Remove photo"><Icon name="x" /></button></div>}
      {phase === 'loading' && <section className="glass card"><Spinner label="Looking at your meal…" /><button className="btn secondary sm" onClick={reset}>Cancel</button></section>}
      {phase === 'error' && error && (
        <div className="stack"><Notice kind="error"><b>Couldn’t analyse that photo.</b> {error.text}</Notice>
          <div className="row"><button className="btn primary" onClick={reset}>Try another photo</button><button className="btn secondary" onClick={() => go('/add')}>Add food manually</button></div></div>)}
      {phase === 'review' && (
        <>
          {summary && <p className="small muted">{summary}</p>}
          <ReviewPanel rows={rows} setRows={setRows} kind="photo" confirmLabel="Add meal"
            onConfirm={(items, meal, date) => {
              addLogs(items.map((i) => makeLog(i.food, { date, meal, servingLabel: i.servingLabel, servingAmount: i.servingAmount, quantity: i.quantity, provenance: 'photo' })));
              toast.show(`Added ${items.length} item${items.length > 1 ? 's' : ''} to ${MEAL_LABEL[meal]}`); go('/diary/' + date);
            }} />
          <button className="btn link" onClick={reset}>Try another photo</button>
        </>)}
    </div>
  );
}
