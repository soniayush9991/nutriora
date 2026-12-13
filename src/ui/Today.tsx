import { useMemo } from 'react';
import { anyIncomplete, sumLogs, todayKey } from '../domain/calc';
import { num } from '../domain/format';
import { NUTRIENT, type NutrientKey } from '../domain/nutrients';
import { MEALS } from '../domain/types';
import { useNutri } from '../store/local';
import { Carousel, MEAL_PHOTO, PHOTOS, PhotoThumb } from './media';
import { BriefingCard } from './Agent';
import { Disclaimer, Icon, MEAL_LABEL, NUTRIENT_ICON, Ring } from './kit';
import { go } from './router';

const MICROS: NutrientKey[] = ['iron', 'calcium', 'vitD', 'vitC'];
const MACROS: NutrientKey[] = ['protein', 'fat', 'carbs', 'fiber'];

export function Today() {
  const { state, targets } = useNutri(); const today = todayKey();
  const logs = useMemo(() => state.logs.filter((l) => l.date === today), [state.logs, today]);
  const t = useMemo(() => sumLogs(logs), [logs]);
  const kcal = t.values.kcal; const pct = targets.kcal ? (kcal / targets.kcal) * 100 : 0;
  const personalised = !!(state.profile.age && state.profile.heightCm && state.profile.weightKg && state.profile.sex) || state.targetsHistory.length > 0;
  const dateText = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
  const name = state.profile.name?.trim().split(' ')[0];
  return (
    <div className="page">
      <div className="title-block"><p className="small" style={{ fontWeight: 600 }}>{dateText}{name ? ` · Hi, ${name}` : ''}</p><h1>A little better, every day. <span aria-hidden="true">🌿</span></h1></div>
      <Carousel label="Meal inspiration" slides={[{ photo: PHOTOS.fruitPlate, caption: 'Colour on your plate, every meal' }, { photo: PHOTOS.tomatoSalad, caption: 'Fresh, simple, seasonal' }, { photo: PHOTOS.salmonPasta, caption: 'Balance protein, carbs and greens' }, { photo: PHOTOS.scaleBerries, caption: 'Portions you can trust' }]} />
      <div className="cols">
        <div className="stack-lg">
          <button className="glass card" style={{ textAlign: 'left', border: '1px solid var(--glass-edge)', color: 'inherit' }} onClick={() => go(`/diary/${today}`)} aria-label="Open today's nutrition details">
            <div className="row between"><h2>Today’s nutrition</h2><Icon name="chev" size={18} /></div>
            <div className="row" style={{ gap: 16, alignItems: 'center', justifyContent: 'center' }}>
              <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
                <Ring pct={pct} size={112} label={`${Math.round(pct)}% of calorie target`}><b style={{ fontSize: '1.5rem' }}>{Math.round(pct)}%</b></Ring>
                <span className="small" style={{ fontWeight: 700 }}>{num(kcal)} / {num(targets.kcal)} kcal</span>
              </div>
              <ul className="grow" style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 10, minWidth: 150 }}>
                {MACROS.map((k) => { const [ic, col] = NUTRIENT_ICON[k]!; return (
                  <li key={k} className="row between small"><span className="row nowrap" style={{ gap: 8 }}><span style={{ color: col }}><Icon name={ic} size={17} /></span><b style={{ fontWeight: 600 }}>{NUTRIENT[k].name}{t.incomplete[k] ? ' *' : ''}</b></span><span>{num(t.values[k])} / {num(targets[k])} g</span></li>); })}
              </ul>
            </div>
          </button>
          <BriefingCard />
          {!personalised && (
            <button className="list-row glass" onClick={() => go('/targets')}><span className="ic"><Icon name="target" size={26} /></span><span className="txt"><b>Personalise your targets</b><span>Add your details or keep the defaults.</span></span><Icon name="chev" size={18} /></button>
          )}
          <section className="stack" aria-labelledby="micro-h">
            <div className="row between"><h2 id="micro-h">Micronutrients</h2><a className="btn link" href={`#/diary/${today}`}>View all <Icon name="arrow" size={16} /></a></div>
            <div className="grid4">
              {MICROS.map((k) => { const [ic, col] = NUTRIENT_ICON[k]!; const n = NUTRIENT[k]; return (
                <div key={k} className="glass tile" style={{ alignItems: 'center', textAlign: 'center', padding: '12px 6px' }}>
                  <span style={{ color: col }}><Icon name={ic} size={24} /></span>
                  <b className="small" style={{ fontWeight: 700 }}>{n.short === n.name ? n.name.replace('Vitamin ', 'Vit ') : n.short}{t.incomplete[k] ? ' *' : ''}</b>
                  <span className="tiny muted">{num(t.values[k])} / {num(targets[k])} {n.unit}</span>
                </div>); })}
            </div>
            {anyIncomplete(t) && <p className="tiny muted">* Some foods you logged have no data for this nutrient, so the total may be low.</p>}
          </section>
        </div>
        <section className="stack" aria-labelledby="meals-h">
          <div className="row between"><h2 id="meals-h">Your meals</h2><a className="btn link" href="#/meals">Open <Icon name="arrow" size={16} /></a></div>
          {MEALS.map((m) => {
            const ml = logs.filter((l) => l.meal === m); const mk = sumLogs(ml).values.kcal;
            return (
              <button key={m} className="item-btn glass" onClick={() => go(ml.length ? `/diary/${today}` : `/add?meal=${m}`)}>
                <PhotoThumb photo={MEAL_PHOTO[m]} size={52} />
                <span className="item-main"><b>{MEAL_LABEL[m]}</b><span className="small muted">{ml.length ? ml.map((l) => l.snapshot.name.split(' (')[0]).join(', ') : 'Nothing logged yet · tap to add'}</span></span>
                <span className="item-end">{ml.length ? <>{num(mk)}<small>kcal</small></> : <span className="icon-btn add" aria-hidden="true"><Icon name="plus" size={18} /></span>}</span>
              </button>);
          })}
        </section>
      </div>
      <Disclaimer />
    </div>
  );
}
