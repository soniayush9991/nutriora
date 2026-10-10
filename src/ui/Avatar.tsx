import { useEffect, useState } from 'react';
import { DEFAULT_AVATAR, HAIR_COLOR, HAIR_STYLE, SHIRT, SKIN, type Avatar } from '../domain/avatar';
import { errMsg } from '../store/api';
import { useWellness } from '../store/wellness';
import { Notice, Spinner, useToast } from './kit';

const hex = (list: { id: string; hex: string }[], id: string) => list.find((x) => x.id === id)?.hex ?? '#888';
export function AvatarArt({ a, size = 96 }: { a: Avatar; size?: number }) {
  const skin = hex(SKIN, a.skin), hair = hex(HAIR_COLOR, a.hairColor), shirt = hex(SHIRT, a.shirt);
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`Avatar: ${SKIN.find((s) => s.id === a.skin)?.label} skin, ${HAIR_COLOR.find((s) => s.id === a.hairColor)?.label} ${a.hairStyle} hair, ${SHIRT.find((s) => s.id === a.shirt)?.label} shirt`}>
      <circle cx="60" cy="60" r="58" fill="#e9f3f0" />
      {a.hairStyle === 'long' && <path d="M30 56c0-22 12-34 30-34s30 12 30 34v38H30z" fill={hair} />}
      <path d="M18 120c2-24 20-34 42-34s40 10 42 34z" fill={shirt} />
      <rect x="52" y="74" width="16" height="16" rx="6" fill={skin} />
      <ellipse cx="60" cy="54" rx="22" ry="25" fill={skin} />
      {a.hairStyle === 'short' && <path d="M37 52c-2-20 10-30 23-30s25 10 23 30c-4-8-10-12-23-12s-19 4-23 12z" fill={hair} />}
      {a.hairStyle === 'long' && <path d="M36 54c-2-22 10-32 24-32s26 10 24 32c-3-9-10-14-24-14s-21 5-24 14z" fill={hair} />}
      {a.hairStyle === 'curly' && <g fill={hair}>{[[38, 40], [48, 32], [60, 29], [72, 32], [82, 40], [34, 52], [86, 52]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="10" />)}</g>}
      {a.hairStyle === 'bun' && <g fill={hair}><circle cx="60" cy="22" r="10" /><path d="M37 52c-2-20 10-28 23-28s25 8 23 28c-4-8-10-12-23-12s-19 4-23 12z" /></g>}
      <circle cx="51" cy="56" r="2.6" fill="#1b1b1b" /><circle cx="69" cy="56" r="2.6" fill="#1b1b1b" />
      <path d="M52 67c4 4 12 4 16 0" stroke="#7a3b2e" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
function Swatches<T extends { id: string; label: string; hex?: string }>({ legend, items, value, onChange }: { legend: string; items: T[]; value: string; onChange: (id: string) => void }) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0 }}><legend className="label" style={{ marginBottom: 6 }}>{legend}</legend>
      <div className="swatches">{items.map((i) => i.hex
        ? <button key={i.id} type="button" className="swatch" style={{ background: i.hex }} aria-pressed={value === i.id} aria-label={i.label} title={i.label} onClick={() => onChange(i.id)} />
        : <button key={i.id} type="button" className="chip" aria-pressed={value === i.id} onClick={() => onChange(i.id)}>{i.label}</button>)}</div></fieldset>
  );
}
export function AvatarEditor() {
  const w = useWellness(); const toast = useToast();
  const [saved, setSaved] = useState<Avatar | null | undefined>(undefined); const [draft, setDraft] = useState<Avatar>(DEFAULT_AVATAR);
  const [err, setErr] = useState<string | null>(null); const [saving, setSaving] = useState(false);
  useEffect(() => { let live = true; w.getAvatar().then((a) => { if (live) { setSaved(a); setDraft(a ?? DEFAULT_AVATAR); } }).catch((e) => { if (live) { setSaved(null); setErr(errMsg(e)); } }); return () => { live = false; }; }, [w]);
  if (saved === undefined) return <Spinner label="Loading avatar…" />;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved ?? DEFAULT_AVATAR);
  const set = (p: Partial<Avatar>) => setDraft({ ...draft, ...p });
  const save = async () => { setSaving(true); setErr(null); try { const a = await w.saveAvatar(draft); setSaved(a); toast.show('Avatar saved'); } catch (e) { setErr(errMsg(e)); toast.show('Could not save avatar', { kind: 'error' }); } finally { setSaving(false); } };
  return (
    <div className="stack-lg">
      <div className="row" style={{ alignItems: 'center' }}><AvatarArt a={draft} size={112} /><p className="small muted grow">{w.demo ? 'Demo avatars live only in this tab and disappear on reload.' : 'Your avatar is saved to your account only.'}</p></div>
      <Swatches legend="Skin tone" items={SKIN} value={draft.skin} onChange={(skin) => set({ skin })} />
      <Swatches legend="Hair colour" items={HAIR_COLOR} value={draft.hairColor} onChange={(hairColor) => set({ hairColor })} />
      <Swatches legend="Hairstyle" items={HAIR_STYLE} value={draft.hairStyle} onChange={(hairStyle) => set({ hairStyle })} />
      <Swatches legend="Shirt colour" items={SHIRT} value={draft.shirt} onChange={(shirt) => set({ shirt })} />
      {err && <Notice kind="error">{err}</Notice>}
      <div className="row"><button className="btn primary" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save avatar'}</button><button className="btn secondary" onClick={() => setDraft(DEFAULT_AVATAR)} disabled={JSON.stringify(draft) === JSON.stringify(DEFAULT_AVATAR)}>Reset</button></div>
    </div>
  );
}
