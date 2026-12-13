import { useEffect, useState } from 'react';
import { DEFAULT_AVATAR, type Avatar } from '../domain/avatar';
import { useAuth } from '../store/auth';
import { useNutri } from '../store/local';
import { useWellness } from '../store/wellness';
import { AvatarArt } from './Avatar';
import { BRAND, Icon, ListRow } from './kit';
import { go } from './router';

export function useAvatar(): Avatar {
  const w = useWellness(); const [a, setA] = useState<Avatar>(DEFAULT_AVATAR);
  useEffect(() => { let live = true; w.getAvatar().then((x) => { if (live && x) setA(x); }).catch(() => {}); return () => { live = false; }; }, [w]);
  return a;
}
export const profileLine = (p: { age?: number; heightCm?: number; weightKg?: number }) => [p.age ? `${p.age} years` : null, p.heightCm ? `${p.heightCm} cm` : null, p.weightKg ? `${p.weightKg} kg` : null].filter(Boolean).join(' · ');

export function You() {
  const { state } = useNutri(); const { user, isDemo, logout } = useAuth(); const avatar = useAvatar(); const p = state.profile;
  const name = p.name?.trim() || (isDemo ? 'Demo guest' : user?.email.split('@')[0] ?? 'You');
  return (
    <div className="page narrow">
      <section className="glass card" style={{ flexDirection: 'row', alignItems: 'center', gap: 16, overflow: 'hidden' }}>
        <span style={{ borderRadius: '50%', overflow: 'hidden', flex: 'none', boxShadow: '0 6px 16px rgba(31,79,36,.18)' }}><AvatarArt a={avatar} size={96} /></span>
        <div className="stack" style={{ gap: 4, minWidth: 0 }}>
          <h2 style={{ fontSize: '1.375rem' }}>{name}</h2>
          <span className="small">{profileLine(p) || 'Add your details for estimated targets'}</span>
          <button className="btn primary sm" style={{ alignSelf: 'flex-start', minHeight: 40, marginTop: 4 }} onClick={() => go('/profile')}>Edit profile <Icon name="chev" size={16} /></button>
        </div>
      </section>
      <div className="stack">
        <ListRow icon="sparkle" title="Grocery agent" sub="Keeps staples stocked within your rules and budget" href="#/agent" />
        <ListRow icon="target" title="Goals & targets" sub="Calories, macros, and key nutrients" href="#/targets" />
        <ListRow icon="apple" title="Dietary preferences" sub="Veg, non-veg, Jain, allergies" href="#/profile?edit=diet" />
        <ListRow icon="medkit" title="Medical conditions" sub="Shared only to add clinician guidance" href="#/profile?edit=conditions" />
        <ListRow icon="fork" title="Lifestyle & meal routine" sub="Meals, snacks, activity level" href="#/profile?edit=lifestyle" />
        <ListRow icon="sparkle" title="Inspiration portrait" sub="AI artistic preview — not a prediction" href="#/portrait" />
      </div>
      <div className="stack">
        <ListRow icon="gear" title="App settings" sub="Motion, your data, account" href="#/settings" />
        <ListRow icon="link" title="Connected apps" sub="Nike, Strava, Google Fit, Apple Health" href="#/connected" />
        <ListRow icon="help" title="Help & support" sub="FAQs" href="#/help" />
        <ListRow icon="info" title={`About ${BRAND}`} href="#/about" />
      </div>
      <button className="btn secondary" onClick={() => void logout()}><Icon name="out" size={18} /> {isDemo ? 'Leave demo' : 'Sign out'}</button>
    </div>
  );
}
