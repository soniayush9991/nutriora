import { useEffect, useRef, useState } from 'react';
import { analyzeMealPhoto, checkImage, prepareImage } from '../ai/client';
import { CATALOG_BY_ID } from '../data/foods';
import { makeLog } from '../domain/calc';
import { errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { PHOTOS } from './media';
import { Dialog, Icon, MEAL_LABEL, Notice, PageHead, Spinner, useToast } from './kit';
import { go } from './router';
import { ReviewPanel, rowFromAmount, type ReviewRow } from './review';

export function Scan() {
  const { isDemo, logout } = useAuth(); const { addLogs } = useNutri(); const toast = useToast();
  const [phase, setPhase] = useState<'idle' | 'loading' | 'review' | 'error'>('idle');
  const [preview, setPreview] = useState<string | null>(null); const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ReviewRow[]>([]); const [summary, setSummary] = useState(''); const [tips, setTips] = useState(false);
  const cam = useRef<HTMLInputElement>(null); const gal = useRef<HTMLInputElement>(null); const ctl = useRef<AbortController | null>(null);
  useEffect(() => () => ctl.current?.abort(), []);

  async function onFile(file?: File) {
    if (!file) return;
    const bad = checkImage(file); if (bad) { setError(bad); setPhase('error'); return; }
    setError(null); setPhase('loading');
    try {
      const { base64, dataUrl } = await prepareImage(file); setPreview(dataUrl);
      ctl.current = new AbortController();
      const r = await analyzeMealPhoto(base64, ctl.current.signal);
      setSummary(r.summary);
      setRows(r.items.map((d) => rowFromAmount(d.label, d.foodId ? CATALOG_BY_ID.get(d.foodId) ?? null : null, d.amount, { confidence: d.confidence, note: d.note, componentOf: d.componentOf })));
      setPhase('review');
    } catch (e) { if ((e as Error).name === 'AbortError') return; setError(errMsg(e)); setPhase('error'); }
  }
  const reset = () => { ctl.current?.abort(); setPhase('idle'); setPreview(null); setRows([]); setError(null); };

  return (
    <div className="page narrow">
      <PageHead eyebrow="Meal photo" title="Scan your plate" sub="Take a photo of your meal and AI will suggest the foods and portions. You check everything before it’s added." />
      <input ref={cam} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={gal} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="glass" style={{ padding: 8, borderRadius: 30 }}>
        <div className="frame">
          {preview ? <img src={preview} alt="Your meal photo" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <img src={PHOTOS.oatBowl.src} alt="Example: a top-down photo of a meal, framed for scanning" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
          <span className="corner c1" /><span className="corner c2" /><span className="corner c3" /><span className="corner c4" />
          {phase === 'loading' && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,.5)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}><div className="frost card tight"><Spinner label="Looking at your meal…" /><button className="btn secondary sm" onClick={reset}>Cancel</button></div></div>}
          {preview && phase !== 'loading' && <button className="icon-btn frost" style={{ position: 'absolute', top: 70, right: 14 }} onClick={reset} aria-label="Remove photo"><Icon name="x" /></button>}
        </div>
      </div>
      {isDemo ? (
        <div className="stack"><Notice kind="info">Meal-photo recognition uses AI, which needs a real account. The demo can’t use it — nothing here is simulated.</Notice>
          <div className="row"><button className="btn primary" onClick={() => void logout()}>Sign in or create an account</button><button className="btn secondary" onClick={() => go('/add')}>Add food manually</button></div></div>
      ) : phase !== 'review' && (
        <>
          <div className="row" style={{ justifyContent: 'space-around', alignItems: 'center' }}>
            <button className="btn secondary" style={{ flexDirection: 'column', gap: 4, minWidth: 92, borderRadius: 22 }} onClick={() => gal.current?.click()} disabled={phase === 'loading'}><Icon name="image" size={22} /><span className="small">Gallery</span></button>
            <button className="shutter" onClick={() => cam.current?.click()} aria-label="Take a photo" disabled={phase === 'loading'}><Icon name="camera" size={32} /></button>
            <button className="btn secondary" style={{ flexDirection: 'column', gap: 4, minWidth: 92, borderRadius: 22 }} onClick={() => setTips(true)}><Icon name="bulb" size={22} /><span className="small">Tips</span></button>
          </div>
          {phase === 'error' && error && <div className="stack"><Notice kind="error"><b>Couldn’t analyse that photo.</b> {error}</Notice><div className="row"><button className="btn primary" onClick={reset}>Try another photo</button><button className="btn secondary" onClick={() => go('/add')}>Add food manually</button></div></div>}
          <section className="glass card">
            <div className="row nowrap" style={{ gap: 8 }}><span style={{ color: 'var(--green)' }}><Icon name="sparkle" size={22} /></span><h2>AI will suggest</h2></div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }} className="small">
              {['Food items (e.g. dal, rice, roti)', 'Portion estimates you can correct', 'Calories and nutrients from the Nutriora catalogue'].map((t) => <li key={t} className="row nowrap" style={{ gap: 8 }}><span style={{ color: 'var(--green)' }}><Icon name="check" size={16} /></span>{t}</li>)}
            </ul>
            <p className="tiny muted">JPG, PNG or WebP up to 10 MB. Your photo is sent to the AI service to read it and isn’t saved.</p>
          </section>
        </>
      )}
      {phase === 'review' && (
        <>
          {summary && <p className="small">{summary}</p>}
          <ReviewPanel rows={rows} setRows={setRows} kind="photo" confirmLabel="Add meal"
            onConfirm={(items, meal, date) => { addLogs(items.map((i) => makeLog(i.food, { date, meal, servingLabel: i.servingLabel, servingAmount: i.servingAmount, quantity: i.quantity, provenance: 'photo' }))); toast.show(`Added ${items.length} item${items.length > 1 ? 's' : ''} to ${MEAL_LABEL[meal]}`); go('/diary/' + date); }} />
          <button className="btn link" onClick={reset}>Try another photo</button>
        </>)}
      {tips && <Dialog title="Tips for a good scan" onClose={() => setTips(false)}><ul className="small" style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}><li>Shoot from above so the whole plate is in frame.</li><li>Use daylight or bright light; avoid heavy shadows.</li><li>Keep separate foods visible — move the roti off the dal.</li><li>Include a spoon or your hand for scale; it helps portion estimates.</li><li>Mixed dishes are guessed from what’s visible — check the ingredients after.</li></ul></Dialog>}
    </div>
  );
}
