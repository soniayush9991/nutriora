import { useEffect, useRef, useState } from 'react';
import { parseVoiceLog } from '../ai/client';
import { CATALOG_BY_ID } from '../data/foods';
import { makeLog } from '../domain/calc';
import { ApiError, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { Icon, MEAL_LABEL, Notice, PageHead, Spinner, useToast } from './kit';
import { go } from './router';
import { ReviewPanel, rowKey, type ReviewRow } from './review';

interface Rec { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null }
const SR: (new () => Rec) | undefined = typeof window !== 'undefined' ? (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition : undefined;
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const EXAMPLES = ['I had two rotis and one bowl of dal for lunch.', 'A bowl of poha with peanuts.', 'One glass of buttermilk and a banana.'];

export function Voice() {
  const { isDemo, logout } = useAuth(); const { addLogs } = useNutri(); const toast = useToast();
  const [phase, setPhase] = useState<'intro' | 'recording' | 'transcript' | 'parsing' | 'review'>('intro');
  const [text, setText] = useState(''); const [interim, setInterim] = useState(''); const [secs, setSecs] = useState(0);
  const [problem, setProblem] = useState<string | null>(null); const [rows, setRows] = useState<ReviewRow[]>([]);
  const rec = useRef<Rec | null>(null); const timer = useRef<number>(); const ctl = useRef<AbortController | null>(null); const finalText = useRef('');
  useEffect(() => () => { rec.current?.abort(); window.clearInterval(timer.current); ctl.current?.abort(); }, []);

  const start = () => {
    if (isDemo) return;
    setProblem(null); finalText.current = text ? text + ' ' : ''; setInterim(''); setSecs(0);
    if (!SR) { setProblem('Your browser can’t turn speech into text. Type what you ate instead.'); setPhase('transcript'); return; }
    const r = new SR(); r.lang = 'en-IN'; r.continuous = true; r.interimResults = true;
    r.onresult = (e: any) => { let fin = ''; let tmp = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const res = e.results[i]; if (res.isFinal) fin += res[0].transcript + ' '; else tmp += res[0].transcript; } if (fin) finalText.current += fin; setText(finalText.current.trim()); setInterim(tmp); };
    r.onerror = (e: any) => {
      const code = e.error as string; window.clearInterval(timer.current);
      if (code === 'not-allowed' || code === 'service-not-allowed') setProblem('Microphone access was blocked. Allow the microphone in your browser settings, or type what you ate below.');
      else if (code === 'no-speech') setProblem('We didn’t hear anything. Try again, or type what you ate.');
      else if (code !== 'aborted') setProblem('Voice recognition stopped unexpectedly. Try again or type what you ate.');
      setPhase('transcript');
    };
    r.onend = () => { window.clearInterval(timer.current); setPhase((p) => (p === 'recording' ? 'transcript' : p)); };
    rec.current = r; try { r.start(); } catch { setProblem('Could not start recording. Try again or type what you ate.'); setPhase('transcript'); return; }
    setPhase('recording'); timer.current = window.setInterval(() => setSecs((s) => s + 1), 1000);
  };
  const stop = () => { rec.current?.stop(); window.clearInterval(timer.current); setInterim(''); setPhase('transcript'); };
  const parse = async () => {
    setProblem(null); setPhase('parsing'); ctl.current = new AbortController();
    try {
      const items = await parseVoiceLog(text.trim(), ctl.current.signal);
      setRows(items.map((it): ReviewRow => {
        const food = it.foodId ? CATALOG_BY_ID.get(it.foodId) ?? null : null; // never invent a match
        let servingId = food?.servings[0].id ?? 'unit'; let quantity = '';
        if (food) {
          const hint = it.servingHint?.toLowerCase(); const hit = hint ? food.servings.find((s) => s.label.toLowerCase().includes(hint)) : undefined;
          if (it.amount) { servingId = 'unit'; quantity = String(it.amount); }
          else if (it.quantity) { if (hit) servingId = hit.id; quantity = String(it.quantity); } // no portion said → stays unresolved
        }
        return { key: rowKey(), label: it.phrase || 'food', food, servingId, custom: '100', quantity, include: true };
      }));
      setPhase('review');
    } catch (e) { if ((e as Error).name === 'AbortError') return; setProblem(errMsg(e) + (e instanceof ApiError && e.code === 'network' ? '' : ' Your diary is unchanged.')); setPhase('transcript'); }
  };

  return (
    <div className="page narrow">
      <PageHead eyebrow="Speak your meal" title="Voice food log" sub="Tell us what you ate and we’ll find the matching foods. You review everything before it’s added." />
      {isDemo && <Notice kind="info">Voice logging matches foods using AI, which needs a real account. <button className="btn link" onClick={() => void logout()}>Sign in</button></Notice>}
      {(phase === 'intro' || phase === 'recording') && (
        <section className="stack" style={{ alignItems: 'center', textAlign: 'center' }}>
          <button className={`mic-orb ${phase === 'recording' ? 'rec' : ''}`} onClick={phase === 'recording' ? stop : start} disabled={isDemo} aria-label={phase === 'recording' ? 'Stop recording' : 'Start recording'}><Icon name="mic" size={52} stroke={2} /></button>
          <p role="status" aria-live="polite" style={{ fontWeight: 700 }}>{phase === 'recording' ? <><span className="pulse" style={{ color: 'var(--red)' }}>●</span> Recording… {fmtTime(secs)} — tap to stop</> : 'Tap to start recording'}</p>
          {phase === 'recording' && <p className="small glass card tight" style={{ minHeight: 48, width: '100%' }}>{text}{interim && <span className="muted"> {interim}</span>}{!text && !interim && <span className="muted">Listening…</span>}</p>}
        </section>)}
      {phase === 'intro' && (
        <>
          <section className="glass card"><h3>Try saying</h3>
            {EXAMPLES.map((e) => <button key={e} className="list-row frost" style={{ minHeight: 52 }} onClick={() => { setText(e); setPhase('transcript'); }}><span style={{ color: 'var(--green)' }}><Icon name="mic" size={18} /></span><span className="txt"><span style={{ color: 'var(--ink)', fontSize: '.875rem' }}>“{e}”</span></span></button>)}
            <p className="tiny muted">Tapping an example fills the text box so you can edit it. Recording asks for microphone access; your browser turns speech into text and no audio is kept.</p>
          </section>
          <div className="row nowrap muted small" style={{ gap: 10 }}><hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} />OR<hr style={{ flex: 1, border: 0, borderTop: '1px solid var(--line)' }} /></div>
          <div className="stack"><button className="list-row glass" onClick={() => go('/add')}><span className="ic"><Icon name="search" size={22} /></span><span className="txt"><b>Search & add food manually</b></span><Icon name="chev" size={18} /></button>
            <button className="btn link" onClick={() => setPhase('transcript')}>Type it instead</button></div>
        </>)}
      {(phase === 'transcript' || phase === 'parsing') && (
        <section className="glass card">
          <h2>What you said</h2>
          {problem && <Notice kind="error">{problem}</Notice>}
          <div className="field"><label htmlFor="tx">Transcript (edit if needed)</label><textarea id="tx" className="input" value={text} onChange={(e) => setText(e.target.value)} disabled={phase === 'parsing'} placeholder="Two rotis, one katori dal tadka…" /></div>
          {phase === 'parsing' ? <><Spinner label="Matching foods…" /><button className="btn secondary sm" onClick={() => { ctl.current?.abort(); setPhase('transcript'); }}>Cancel</button></> : (
            <div className="row"><button className="btn primary" onClick={parse} disabled={text.trim().length < 2 || isDemo}>Find foods</button><button className="btn secondary" onClick={start} disabled={isDemo}><Icon name="mic" size={18} /> {text ? 'Record more' : 'Record'}</button><button className="btn ghost" onClick={() => { setText(''); setPhase('intro'); }}>Cancel</button></div>)}
        </section>)}
      {phase === 'review' && (
        <>
          <button className="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => setPhase('transcript')}>← Edit transcript</button>
          <ReviewPanel rows={rows} setRows={setRows} kind="voice" confirmLabel="Add reviewed foods"
            onConfirm={(items, meal, date) => { addLogs(items.map((i) => makeLog(i.food, { date, meal, servingLabel: i.servingLabel, servingAmount: i.servingAmount, quantity: i.quantity, provenance: 'voice' }))); toast.show(`Added ${items.length} item${items.length > 1 ? 's' : ''} to ${MEAL_LABEL[meal]}`); go('/diary/' + date); }} />
        </>)}
    </div>
  );
}
