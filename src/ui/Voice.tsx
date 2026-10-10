import { useEffect, useRef, useState } from 'react';
import { parseVoiceLog } from '../ai/client';
import { CATALOG_BY_ID } from '../data/foods';
import { makeLog } from '../domain/calc';
import { ApiError, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { Icon, MEAL_LABEL, Notice, PageHead, Spinner, useToast } from './kit';
import { back, go } from './router';
import { ReviewPanel, rowKey, type ReviewRow } from './review';

// Minimal typing for the browser speech API (Chrome/Edge/Safari expose it, sometimes prefixed).
interface Rec { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null }
const SR: (new () => Rec) | undefined = typeof window !== 'undefined' ? (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition : undefined;
const fmtTime = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function Voice() {
  const { isDemo, logout } = useAuth(); const { addLogs } = useNutri(); const toast = useToast();
  const [phase, setPhase] = useState<'intro' | 'recording' | 'transcript' | 'parsing' | 'review'>('intro');
  const [text, setText] = useState(''); const [interim, setInterim] = useState(''); const [secs, setSecs] = useState(0);
  const [problem, setProblem] = useState<string | null>(null); const [rows, setRows] = useState<ReviewRow[]>([]);
  const rec = useRef<Rec | null>(null); const timer = useRef<number>(); const ctl = useRef<AbortController | null>(null); const finalText = useRef('');
  useEffect(() => () => { rec.current?.abort(); window.clearInterval(timer.current); ctl.current?.abort(); }, []);

  if (isDemo) return (
    <div className="page narrow"><PageHead eyebrow="Voice" title="Voice food log" onBack={() => back('/')} />
      <Notice kind="info">Voice logging matches what you say to foods using AI, which needs a real account. The demo can’t use it.</Notice>
      <div className="row"><button className="btn primary" onClick={() => void logout()}>Sign in or create an account</button><button className="btn secondary" onClick={() => go('/add')}>Add food manually</button></div></div>);

  const start = () => {
    setProblem(null); finalText.current = text ? text + ' ' : ''; setInterim(''); setSecs(0);
    if (!SR) { setProblem('Your browser can’t turn speech into text. You can type what you ate instead.'); setPhase('transcript'); return; }
    const r = new SR(); r.lang = 'en-IN'; r.continuous = true; r.interimResults = true;
    r.onresult = (e: any) => { let fin = ''; let tmp = ''; for (let i = e.resultIndex; i < e.results.length; i++) { const res = e.results[i]; if (res.isFinal) fin += res[0].transcript + ' '; else tmp += res[0].transcript; } if (fin) finalText.current += fin; setText(finalText.current.trim()); setInterim(tmp); };
    r.onerror = (e: any) => {
      const code = e.error as string; window.clearInterval(timer.current);
      if (code === 'not-allowed' || code === 'service-not-allowed') setProblem('Microphone access was blocked. Allow the microphone in your browser settings, or type what you ate below.');
      else if (code === 'no-speech') setProblem('We didn’t hear anything. Try again, or type what you ate.');
      else if (code !== 'aborted') setProblem('Voice recognition stopped unexpectedly. You can try again or type what you ate.');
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
          else if (it.quantity) { if (hit) servingId = hit.id; quantity = String(it.quantity); } // else: portion unresolved until the user fills it in
        }
        return { key: rowKey(), label: it.phrase || 'food', food, servingId, custom: '100', quantity, include: true };
      }));
      setPhase('review');
    } catch (e) { if ((e as Error).name === 'AbortError') return; setProblem(errMsg(e) + (e instanceof ApiError && e.code === 'network' ? '' : ' Your diary is unchanged.')); setPhase('transcript'); }
  };

  return (
    <div className="page narrow">
      <PageHead eyebrow="Voice" title="Voice food log" onBack={() => back('/')} />
      {phase === 'intro' && (
        <section className="glass card">
          <div className="empty"><div className="ic"><Icon name="mic" size={28} /></div><h2>Say what you ate</h2><p className="small">For example: “Two rotis, a katori of dal and a glass of buttermilk.” You’ll review every match and portion before anything is logged.</p></div>
          <Notice kind="info">Tapping Record asks your browser for microphone access. Speech is turned into text by your browser’s speech service; Nutriora doesn’t keep audio. The text is then sent to AI to match foods.</Notice>
          <button className="btn primary block" onClick={start}><Icon name="mic" size={18} /> Record</button>
          <button className="btn link" onClick={() => { setPhase('transcript'); }}>Type instead</button>
        </section>)}
      {phase === 'recording' && (
        <section className="glass card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div role="status" aria-live="polite" className="row" style={{ justifyContent: 'center' }}><span className="pulse" style={{ width: 14, height: 14, borderRadius: '50%', background: 'var(--danger)', display: 'inline-block' }} aria-hidden="true" /><b>Recording… {fmtTime(secs)}</b></div>
          <p className="small" aria-live="off" style={{ minHeight: 48 }}>{text}{interim && <span className="muted"> {interim}</span>}</p>
          <button className="btn danger block" onClick={stop}>Stop</button>
        </section>)}
      {(phase === 'transcript' || phase === 'parsing') && (
        <section className="glass card">
          <h2>What you said</h2>
          {problem && <Notice kind="error">{problem}</Notice>}
          <div className="field"><label htmlFor="tx">Transcript (edit if needed)</label><textarea id="tx" className="input" value={text} onChange={(e) => setText(e.target.value)} disabled={phase === 'parsing'} placeholder="Two rotis, one katori dal tadka…" /></div>
          {phase === 'parsing' ? <><Spinner label="Matching foods…" /><button className="btn secondary sm" onClick={() => { ctl.current?.abort(); setPhase('transcript'); }}>Cancel</button></> : (
            <div className="row"><button className="btn primary" onClick={parse} disabled={text.trim().length < 2}>Find foods</button><button className="btn secondary" onClick={start}><Icon name="mic" size={18} /> {text ? 'Record more' : 'Record'}</button><button className="btn ghost" onClick={() => { setText(''); setPhase('intro'); }}>Cancel</button></div>)}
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
