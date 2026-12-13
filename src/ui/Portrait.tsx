import { useEffect, useRef, useState } from 'react';
import { checkImage, deletePortrait, fetchPortraitUrl, generatePortrait, prepareImage, savePortrait } from '../ai/client';
import { errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { ConfirmDialog, Dialog, Icon, Notice, PageHead, Spinner, useToast } from './kit';

interface Variant { key: string; src: string; image?: string; mime?: string; saved?: boolean }

export function PortraitPage() {
  const { isDemo, logout } = useAuth(); const toast = useToast();
  const [variants, setVariants] = useState<Variant[]>([]); const [sel, setSel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true); const [busy, setBusy] = useState<'gen' | 'save' | null>(null); const [err, setErr] = useState<string | null>(null);
  const [prefsOpen, setPrefsOpen] = useState(false); const [confirmDel, setConfirmDel] = useState(false);
  const [src, setSrc] = useState<{ file: File; url: string } | null>(null); const [desc, setDesc] = useState(''); const [consent, setConsent] = useState(false);
  const savedUrl = useRef<string | null>(null);

  useEffect(() => {
    if (isDemo) { setLoading(false); return; }
    fetchPortraitUrl().then((u) => { savedUrl.current = u; if (u) { setVariants([{ key: 'saved', src: u, saved: true }]); setSel('saved'); } }).catch((e) => setErr(errMsg(e))).finally(() => setLoading(false));
    return () => { if (savedUrl.current) URL.revokeObjectURL(savedUrl.current); };
  }, [isDemo]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src.url); }, [src]);

  if (isDemo) return (
    <div className="page narrow"><PageHead eyebrow="Inspiration portrait" title="Your desired look" sub="An AI-generated artistic preview, not a prediction of results." />
      <Notice kind="info">Portraits use your private photo and AI, so they need a real account. The demo can’t create them.</Notice>
      <button className="btn primary" onClick={() => void logout()}>Sign in or create an account</button></div>);

  const current = variants.find((v) => v.key === sel) ?? variants[0];
  const ready = !!src && desc.trim().length >= 3 && desc.length <= 300 && consent;
  const generate = async () => {
    if (!ready || !src) { setPrefsOpen(true); return; }
    setBusy('gen'); setErr(null);
    try { // exactly one request per tap; never retried automatically
      const r = await generatePortrait((await prepareImage(src.file, 1536)).base64, 'image/jpeg', desc.trim());
      const v: Variant = { key: `v${Date.now()}`, src: `data:${r.mime};base64,${r.image}`, image: r.image, mime: r.mime };
      setVariants((xs) => [...xs, v].slice(-6)); setSel(v.key);
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(null); }
  };
  const keep = async () => {
    if (!current?.image || !current.mime) return; setBusy('save');
    try {
      await savePortrait(current.image, current.mime);
      setVariants((xs) => xs.filter((x) => x.key !== 'saved').map((x) => ({ ...x, saved: x.key === current.key })));
      toast.show('Portrait saved privately to your account');
    } catch (e) { setErr(errMsg(e)); } finally { setBusy(null); }
  };
  const pick = (f?: File) => { if (!f) return; const bad = checkImage(f); if (bad) { setErr(bad); return; } setErr(null); setSrc({ file: f, url: URL.createObjectURL(f) }); };

  return (
    <div className="page narrow">
      <PageHead eyebrow="Inspiration portrait" title="Your desired look" sub="Picture an energetic, confident you. This is an AI-generated artistic preview, not a prediction of results." />
      <div className="glass" style={{ padding: 8, borderRadius: 28 }}>
        <div className="frame" style={{ aspectRatio: '1 / 1', background: 'linear-gradient(140deg, rgba(255,255,255,.7), rgba(214,234,200,.7))' }}>
          {loading ? <div style={{ display: 'grid', placeItems: 'center', height: '100%' }}><Spinner label="Loading…" /></div>
            : current ? <img src={current.src} alt="AI inspiration portrait (illustrative, not a prediction)" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            : <div className="empty" style={{ height: '100%', justifyContent: 'center' }}><div className="ic"><Icon name="sparkle" size={26} /></div><h3>No portrait yet</h3><p className="small">Add a photo of yourself and describe the look you’d like.</p></div>}
          {current && <span className="pill frost" style={{ position: 'absolute', right: 12, bottom: 12, background: 'rgba(20,40,24,.55)', color: '#fff' }}><Icon name="sparkle" size={14} /> AI preview</span>}
          {busy === 'gen' && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,.55)', backdropFilter: 'blur(6px)' }}><Spinner label="Creating — up to a minute…" /></div>}
        </div>
      </div>
      {variants.length > 1 && (
        <div className="grid4" role="group" aria-label="Portrait variants">
          {variants.map((v, i) => <button key={v.key} onClick={() => setSel(v.key)} aria-pressed={sel === v.key} aria-label={`Variant ${i + 1}${v.saved ? ' (saved)' : ''}`} style={{ padding: 0, border: sel === v.key ? '3px solid var(--green)' : '3px solid transparent', borderRadius: 16, overflow: 'hidden', aspectRatio: '1', background: 'none' }}><img src={v.src} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></button>)}
        </div>)}
      {err && <Notice kind="error">{err}</Notice>}
      <div className="grid2">
        <button className="btn secondary" onClick={generate} disabled={!!busy}><Icon name="sparkle" size={18} /> {variants.length ? 'Regenerate' : 'Generate'}</button>
        {current?.image && !current.saved ? <button className="btn primary" onClick={keep} disabled={!!busy}>{busy === 'save' ? 'Saving…' : 'Save this one'}</button>
          : current?.saved ? <button className="btn danger-outline" onClick={() => setConfirmDel(true)}><Icon name="trash" size={16} /> Delete saved</button> : <span />}
      </div>
      <button className="list-row glass" onClick={() => setPrefsOpen(true)}><span className="ic"><Icon name="sliders" size={24} /></span><span className="txt"><b>Edit your preferences</b><span>{src ? `Photo added · ${desc.trim() ? `“${desc.trim().slice(0, 40)}${desc.length > 40 ? '…' : ''}”` : 'add a description'}` : 'Your photo, the look you want, consent'}</span></span><Icon name="chev" size={18} /></button>
      <p className="tiny muted">Nothing is saved until you choose “Save this one”. Unsaved previews disappear when you leave this page. Portraits are private to your account.</p>
      {prefsOpen && <PrefsDialog src={src} desc={desc} consent={consent} onPick={pick} setDesc={setDesc} setConsent={setConsent} err={err} onClose={() => setPrefsOpen(false)} onGenerate={() => { setPrefsOpen(false); void generate(); }} canGenerate={ready} />}
      {confirmDel && <ConfirmDialog title="Delete your saved portrait?" body="This permanently removes it from your account." confirmLabel="Delete portrait" onClose={() => setConfirmDel(false)} onConfirm={async () => { setConfirmDel(false); try { await deletePortrait(); setVariants((xs) => xs.filter((x) => !x.saved)); setSel(null); toast.show('Portrait deleted'); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } }} />}
    </div>
  );
}

function PrefsDialog({ src, desc, consent, onPick, setDesc, setConsent, err, onClose, onGenerate, canGenerate }: { src: { url: string } | null; desc: string; consent: boolean; onPick: (f?: File) => void; setDesc: (s: string) => void; setConsent: (b: boolean) => void; err: string | null; onClose: () => void; onGenerate: () => void; canGenerate: boolean }) {
  const cam = useRef<HTMLInputElement>(null); const up = useRef<HTMLInputElement>(null);
  return (
    <Dialog title="Your preferences" description="Illustrative, not a predicted outcome." onClose={onClose}>
      <input ref={cam} hidden type="file" accept="image/jpeg,image/png,image/webp" capture="user" onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={up} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="row nowrap">
        {src ? <img src={src.url} alt="Your source photo" style={{ width: 84, height: 84, objectFit: 'cover', borderRadius: 18 }} /> : <span className="thumb lg" aria-hidden="true">🙂</span>}
        <div className="stack grow"><button className="btn secondary sm" onClick={() => cam.current?.click()}><Icon name="camera" size={16} /> Take photo</button><button className="btn secondary sm" onClick={() => up.current?.click()}><Icon name="image" size={16} /> Upload photo</button></div>
      </div>
      <p className="tiny muted">JPG, PNG or WebP under 10 MB. Use a clear photo of your own face.</p>
      <div className="field"><label htmlFor="pdesc">Describe the look you want</label><textarea id="pdesc" className="input" maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. relaxed and energetic, hiking in the mountains, olive t-shirt" /><span className="hint">{desc.length}/300</span></div>
      <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>This is a photo of me, I’m 18 or older, and I agree to send it to an AI image service to create this portrait. It stays private unless I save it.</span></label>
      {err && <Notice kind="error">{err}</Notice>}
      <button className="btn primary" disabled={!canGenerate} onClick={onGenerate}><Icon name="sparkle" size={18} /> Generate portrait</button>
    </Dialog>
  );
}
