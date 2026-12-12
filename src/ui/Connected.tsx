import { useState } from 'react';
import { Dialog, Icon, Notice, PageHead } from './kit';
import { go } from './router';

const APPS = [
  { id: 'nike', name: 'Nike Run Club', sub: 'Runs, walking and workouts', bg: '#111', fg: '#fff', mark: 'N', sample: true, note: 'Nike doesn’t offer a public data API, so a direct connection isn’t possible today.' },
  { id: 'strava', name: 'Strava', sub: 'Runs, rides and hikes', bg: '#fc5200', fg: '#fff', mark: 'S', sample: true, note: 'A Strava connection needs an approved Strava developer app and server-side sync, which haven’t been built yet.' },
  { id: 'gfit', name: 'Google Fit', sub: 'Activity, heart rate and steps', bg: '#fff', fg: '#1a73e8', mark: 'G', sample: false, note: 'Google has wound down the Google Fit APIs in favour of Health Connect, which works with Android apps rather than websites.' },
  { id: 'apple', name: 'Apple Health', sub: 'Activity, sleep and health data', bg: '#fff', fg: '#ff2d55', mark: '♥', sample: false, note: 'Apple Health data is only available to native iPhone apps, not web apps.' },
];

export function Connected() {
  const [info, setInfo] = useState<(typeof APPS)[number] | null>(null);
  return (
    <div className="page narrow">
      <PageHead eyebrow="Integrations" title="Connected apps" sub="Bring in activity and health data for a fuller picture — coming later." />
      <section className="glass card" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, overflow: 'hidden' }}>
        <div style={{ position: 'relative', width: 128, height: 100, flex: 'none' }} aria-hidden="true">
          {[['run', 4, 22], ['pulse', 46, 0], ['moon', 88, 22]].map(([ic, x, y]) => <span key={ic as string} className="frost" style={{ position: 'absolute', left: x as number, top: y as number, width: 40, height: 40, borderRadius: 12, display: 'grid', placeItems: 'center', color: 'var(--green-d)' }}><Icon name={ic as string} size={20} /></span>)}
          <span style={{ position: 'absolute', left: 42, top: 54, width: 46, height: 46, borderRadius: '50%', background: 'linear-gradient(150deg,#3f9443,#24692a)', color: '#fff', display: 'grid', placeItems: 'center', boxShadow: '0 0 0 8px rgba(76,175,80,.15)' }}><Icon name="leaf" size={22} /></span>
        </div>
        <ul className="small" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {['Auto-sync activity', 'Track calories burned', 'Richer insights'].map((t) => <li key={t} className="row nowrap" style={{ gap: 6 }}><Icon name="check" size={16} />{t}</li>)}
          <li className="tiny muted">Planned — not available yet</li>
        </ul>
      </section>
      <h2>Available integrations</h2>
      <ul className="list">
        {APPS.map((a) => (
          <li key={a.id} className="item-btn glass">
            <span className="thumb sm" style={{ background: a.bg, color: a.fg, fontWeight: 900, fontSize: '1.25rem', borderColor: 'rgba(0,0,0,.06)' }} aria-hidden="true">{a.mark}</span>
            <span className="item-main"><b>{a.name}</b><span className="small muted">{a.sub}</span></span>
            <button className="btn outline sm" onClick={() => setInfo(a)} aria-label={`${a.name}: not available yet — details`}>Not yet</button>
          </li>))}
      </ul>
      <h2>Connected apps</h2>
      <div className="glass card tight row nowrap"><Icon name="link" size={20} /><span className="small">No apps connected. You can log activities yourself on the <a href="#/activity">Physical activity</a> page.</span></div>
      <Notice kind="info">When integrations arrive, you’ll be able to connect several apps. Imported data will stay private and only be used for your own insights.</Notice>
      {info && <Dialog title={info.name} description="This connection isn’t available yet." onClose={() => setInfo(null)}>
        <p className="small">{info.note}</p>
        <p className="small">Until then you can log workouts manually{info.sample ? ', or add a clearly labelled sample workout to see how it would look' : ''}.</p>
        <button className="btn primary" onClick={() => go('/activity')}>Go to Physical activity</button>
      </Dialog>}
    </div>
  );
}
