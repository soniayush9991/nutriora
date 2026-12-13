import { useState } from 'react';
import { api, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { BRAND, ConfirmDialog, Dialog, Disclaimer, Field, Icon, Notice, PageHead, useToast } from './kit';

export function Settings() {
  const { state, eraseAll, setSettings } = useNutri(); const { user, isDemo, logout } = useAuth(); const toast = useToast();
  const [erase, setErase] = useState(false); const [del, setDel] = useState(false);
  const exportData = async () => {
    let account: unknown = null; if (!isDemo) { try { account = await api('/api/account/export'); } catch { /* local export still works */ } }
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), nutrition: state, account }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nutriora-export.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  return (
    <div className="page narrow">
      <PageHead eyebrow="Preferences" title="App settings" />
      <section className="glass card"><h2>Display</h2>
        <label className="check"><input type="checkbox" checked={!!state.settings.reduceMotion} onChange={(e) => setSettings({ ...state.settings, reduceMotion: e.target.checked })} /><span>Reduce motion<span className="hint" style={{ display: 'block' }}>Stops animations and transitions. Your device’s reduced-motion setting is always respected too.</span></span></label>
      </section>
      <section className="glass card"><h2>Your data</h2>
        <Notice kind="info">Your food diary, profile, targets, saved foods and recipes are stored <b>in this browser only</b>{isDemo ? ' (demo space)' : ''}. Signing in doesn’t sync them to other devices, and clearing browser data erases them. {!isDemo && 'Avatar, activity, intake, lab results, diet plans and portraits are stored in your account.'}</Notice>
        <button className="btn secondary" onClick={exportData}><Icon name="download" size={18} /> Export my data (JSON)</button>
        <button className="btn danger-outline" onClick={() => setErase(true)}>Erase diary data on this device</button>
        {!isDemo && <button className="btn danger-outline" onClick={() => setDel(true)}>Delete my account</button>}
        <p className="tiny muted">Retention: meal photos are sent to AI for analysis and not kept; voice is turned into text by your browser and never uploaded as audio. Saved portraits, lab results and plans stay until you delete them or your account.</p>
      </section>
      <section className="glass card"><h2>Account</h2>{isDemo ? <p className="small muted">You’re exploring the demo — not a real account.</p> : <p className="small">Signed in as <b>{user?.email}</b>{user?.google ? ' with Google' : ''}</p>}<button className="btn secondary" onClick={() => void logout()}><Icon name="out" size={18} /> {isDemo ? 'Leave demo' : 'Sign out'}</button></section>
      {erase && <ConfirmDialog title="Erase diary data?" body="This removes your diary, saved foods, recipes, profile and targets from this browser. It can’t be undone." confirmLabel="Erase" onClose={() => setErase(false)} onConfirm={() => { eraseAll(); setErase(false); toast.show('Data erased'); }} />}
      {del && <DeleteAccount onClose={() => setDel(false)} />}
    </div>
  );
}
function DeleteAccount({ onClose }: { onClose: () => void }) {
  const { logout, user } = useAuth(); const [pw, setPw] = useState(''); const noPassword = user?.hasPassword === false; const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  return (
    <Dialog title="Delete your account?" description="Permanently deletes your account, avatar, portrait, activity, intake, lab results and plans. Diary data in this browser is not touched." onClose={onClose}>
      {noPassword
        ? <Field label="Type your account email to confirm" error={err}>{(x) => <input {...x} className="input" type="email" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="off" />}</Field>
        : <Field label="Confirm your password" error={err}>{(x) => <input {...x} className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />}</Field>}
      <div className="row"><button className="btn secondary grow" onClick={onClose}>Cancel</button><button className="btn danger grow" disabled={busy || !pw} onClick={async () => { setBusy(true); try { await api('/api/account/delete', { method: 'POST', body: noPassword ? { confirmEmail: pw } : { password: pw } }); await logout(); } catch (e) { setErr(errMsg(e)); setBusy(false); } }}>Delete account</button></div>
    </Dialog>
  );
}

const FAQ: [string, string][] = [
  ['Why do some nutrients show “—”?', 'The food has no data for that nutrient. Nutriora never counts missing values as zero, so a day’s total may be marked * as possibly low.'],
  ['How accurate is photo scanning?', 'It’s an estimate. AI suggests foods and portions; nutrition then comes from the Nutriora catalogue. You review and correct everything before it’s added.'],
  ['Does activity change my calorie target?', 'No. Burned calories are shown beside your intake. Your target already allows for your usual activity level.'],
  ['My packaged food isn’t listed. What can I do?', 'Use “Scan nutrition label” (Add food → Pack label, or Brands & packaged). Photograph the panel on the back of the pack; the values are filled in for you to check, and the product is saved to My foods — with its barcode, if you add one, so typing or scanning it finds the product next time.'],
  ['Where is my data?', 'Your diary lives in this browser. Account features (activity, labs, plans, avatar, portraits) are stored in your account. You can export or delete both in App settings.'],
  ['Can Nutriora interpret my lab results?', 'No. It stores results exactly as you enter them and compares them only with the range printed on your report. Please discuss results with your doctor.'],
];
export function Help() {
  return (
    <div className="page narrow">
      <PageHead eyebrow="Support" title="Help & support" />
      <div className="stack">{FAQ.map(([q, a]) => <details key={q} className="glass card tight"><summary style={{ minHeight: 44, display: 'flex', alignItems: 'center', fontWeight: 700, cursor: 'pointer' }}>{q}</summary><p className="small">{a}</p></details>)}</div>
      <Disclaimer />
    </div>
  );
}
export function About() {
  return (
    <div className="page narrow">
      <PageHead eyebrow="About" title={BRAND} sub="Good food, tracked simply — an India-focused nutrition diary." />
      <section className="glass card small stack">
        <p><b>Indian dishes.</b> 982 recipes come from the <a href="https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB-" target="_blank" rel="noreferrer">Indian Nutrient Databank (INDB)</a> — Vijayakumar A, et al., <i>Current Developments in Nutrition</i> (2024), CC BY 4.0 — built on ICMR-NIN’s Indian Food Composition Tables. Values are per 100 g of the cooked recipe; INDB has no vitamin B12 data, and deep-fried dishes assume all frying oil is absorbed. A few internally inconsistent entries were left out.</p>
        <p><b>Basics.</b> Raw ingredients and common foods marked “Nutriora estimate” are approximate values compiled by us.</p>
        <p><b>Packaged foods.</b> From <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a> contributors (ODbL) — community data, often incomplete for Indian brands — or read from your own photo of the nutrition label.</p>
        <p><b>AI.</b> Photo, voice, diet-plan and lab-report features use AI and always ask you to review results. Portraits are artistic previews, not predictions.</p>
        <p><b>Not medical advice.</b> {BRAND} is for general tracking and does not diagnose or treat any condition.</p>
      </section>
      <Disclaimer />
    </div>
  );
}
