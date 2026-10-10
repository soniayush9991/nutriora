import { useEffect, useRef, useState } from 'react';
import { checkImage, deletePortrait, fetchPortraitUrl, fileToBase64, generatePortrait, savePortrait } from '../ai/client';
import { errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { ConfirmDialog, Icon, Notice, Spinner, useToast } from './kit';

export function PortraitSection() {
  const { isDemo } = useAuth(); const toast = useToast();
  const [saved, setSaved] = useState<string | null | undefined>(undefined);
  const [src, setSrc] = useState<{ file: File; url: string } | null>(null); const [desc, setDesc] = useState(''); const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<'gen' | 'save' | null>(null); const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ image: string; mime: string } | null>(null); const [confirmDel, setConfirmDel] = useState(false);
  const cam = useRef<HTMLInputElement>(null); const up = useRef<HTMLInputElement>(null);
  useEffect(() => { if (isDemo) { setSaved(null); return; } let u: string | null = null; fetchPortraitUrl().then((x) => { u = x; setSaved(x); }).catch((e) => { setSaved(null); setErr(errMsg(e)); }); return () => { if (u) URL.revokeObjectURL(u); }; }, [isDemo]);
  useEffect(() => () => { if (src) URL.revokeObjectURL(src.url); }, [src]);

  if (isDemo) return <Notice kind="info">AI portraits need a real account (they use your private photo). The demo can’t create them.</Notice>;
  const pick = (f?: File) => { if (!f) return; const bad = checkImage(f); if (bad) { setErr(bad); return; } setErr(null); setResult(null); setSrc({ file: f, url: URL.createObjectURL(f) }); };
  const generate = async () => {
    if (!src) return; setBusy('gen'); setErr(null);
    try { setResult(await generatePortrait(await fileToBase64(src.file), src.file.type, desc.trim())); } // exactly one request; never retried automatically
    catch (e) { setErr(errMsg(e)); } finally { setBusy(null); }
  };
  const keep = async () => { if (!result) return; setBusy('save'); try { await savePortrait(result.image, result.mime); const u = await fetchPortraitUrl(); setSaved(u); setResult(null); setSrc(null); setDesc(''); toast.show('Portrait saved privately'); } catch (e) { setErr(errMsg(e)); } finally { setBusy(null); } };
  const canGen = !!src && desc.trim().length >= 3 && desc.length <= 300 && consent && !busy;
  return (
    <div className="stack-lg">
      <Notice kind="warn"><b>Illustrative, not a predicted outcome.</b> Portraits are artistic inspiration only. They don’t forecast how food or exercise will change your body.</Notice>
      {saved && !result && (
        <div className="stack"><h3>Your saved portrait</h3><img src={saved} alt="Your saved AI inspiration portrait (illustrative)" style={{ width: '100%', maxWidth: 320, borderRadius: 24, aspectRatio: '1', objectFit: 'cover' }} />
          <button className="btn danger-outline" style={{ alignSelf: 'flex-start' }} onClick={() => setConfirmDel(true)}><Icon name="trash" size={16} /> Delete portrait</button></div>)}
      <h3>{saved ? 'Replace it' : 'Create a portrait'}</h3>
      <input ref={cam} hidden type="file" accept="image/jpeg,image/png,image/webp" capture="user" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <input ref={up} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      <div className="row"><button className="btn secondary" onClick={() => cam.current?.click()}><Icon name="camera" size={18} /> Take photo</button><button className="btn secondary" onClick={() => up.current?.click()}><Icon name="image" size={18} /> Upload photo</button></div>
      {src && <div className="stack"><img src={src.url} alt="Your source photo" style={{ width: '100%', maxWidth: 240, borderRadius: 20, aspectRatio: '1', objectFit: 'cover' }} /><button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => { setSrc(null); setResult(null); }}>Remove photo</button></div>}
      <div className="field"><label htmlFor="pdesc">Describe the look you want</label><textarea id="pdesc" className="input" maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="e.g. relaxed and energetic, in a sunlit park, wearing a running jacket" /><span className="hint">{desc.length}/300</span></div>
      <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span>This is a photo of me, I’m 18 or older, and I agree to send it to an AI image service to create this portrait. It stays private unless I save it.</span></label>
      {err && <Notice kind="error">{err}</Notice>}
      <button className="btn primary" disabled={!canGen} onClick={generate}>{busy === 'gen' ? 'Creating…' : 'Generate portrait'}</button>
      {busy === 'gen' && <Spinner label="Creating your portrait — this can take up to a minute." />}
      {result && (
        <div className="stack"><h3>Preview</h3><img src={`data:${result.mime};base64,${result.image}`} alt="Generated AI inspiration portrait (illustrative)" style={{ width: '100%', maxWidth: 320, borderRadius: 24, aspectRatio: '1', objectFit: 'cover' }} />
          <p className="small muted">Illustrative only. Nothing is saved until you choose.</p>
          <div className="row"><button className="btn primary" onClick={keep} disabled={busy === 'save'}>{busy === 'save' ? 'Saving…' : saved ? 'Save and replace' : 'Save portrait'}</button><button className="btn secondary" onClick={() => setResult(null)}>Discard</button></div></div>)}
      {confirmDel && <ConfirmDialog title="Delete your portrait?" body="This permanently removes the saved image from your account." confirmLabel="Delete portrait" onClose={() => setConfirmDel(false)} onConfirm={async () => { setConfirmDel(false); try { await deletePortrait(); setSaved(null); toast.show('Portrait deleted'); } catch (e) { toast.show(errMsg(e), { kind: 'error' }); } }} />}
    </div>
  );
}
