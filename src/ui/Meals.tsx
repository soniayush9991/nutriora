import { useMemo } from 'react';
import { addDays, isValidDateKey, sumLogs, todayKey } from '../domain/calc';
import { num } from '../domain/format';
import { MEALS } from '../domain/types';
import { useNutri } from '../store/local';
import { Icon, MEAL_LABEL, PageHead, Ring } from './kit';
import { MEAL_PHOTO, PhotoThumb } from './media';
import { go, useRoute } from './router';

export function Meals() {
  const { params } = useRoute(); const { state, targets } = useNutri(); const today = todayKey();
  const raw = params.get('date'); const date = isValidDateKey(raw) && raw <= today ? raw : today;
  const logs = useMemo(() => state.logs.filter((l) => l.date === date), [state.logs, date]);
  const t = useMemo(() => sumLogs(logs), [logs]);
  const pct = targets.kcal ? (t.values.kcal / targets.kcal) * 100 : 0;
  const label = new Date(date + 'T00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const setDate = (d: string) => go(`/meals?date=${d}`);
  return (
    <div className="page narrow">
      <PageHead eyebrow={date === today ? 'Today’s meals' : 'Meals'} title="Your meals" sub="Track, edit or add to your meals for this day." />
      <div className="row nowrap">
        <button className="icon-btn frost" style={{ width: 48, height: 48 }} aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="left" /></button>
        <label className="glass grow row nowrap" style={{ borderRadius: 999, justifyContent: 'center', minHeight: 48, padding: '0 12px', position: 'relative' }}>
          <Icon name="cal" size={18} /><b>{label}</b>
          <input type="date" aria-label="Choose date" max={today} value={date} onChange={(e) => isValidDateKey(e.target.value) && setDate(e.target.value)} style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }} />
        </label>
        <button className="icon-btn frost" style={{ width: 48, height: 48 }} aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><Icon name="right" /></button>
      </div>
      <section className="glass card">
        <div className="row nowrap" style={{ gap: 18 }}>
          <Ring pct={pct} size={104} label={`${Math.round(pct)}% of calorie target`}><b style={{ fontSize: '1.375rem' }}>{Math.round(pct)}%</b></Ring>
          <div className="stack" style={{ gap: 8 }}>
            <div><b style={{ fontSize: '1.25rem' }}>{num(t.values.kcal)}</b> <span className="muted">/ {num(targets.kcal)} kcal</span></div>
            <div className="row small" style={{ gap: 12, fontWeight: 700 }}>
              <span className="row" style={{ gap: 5 }}><i className="dot" style={{ background: 'var(--protein)' }} />{num(t.values.protein)} g<span className="sr-only"> protein</span></span>
              <span className="row" style={{ gap: 5 }}><i className="dot" style={{ background: 'var(--carbs)' }} />{num(t.values.carbs)} g<span className="sr-only"> carbs</span></span>
              <span className="row" style={{ gap: 5 }}><i className="dot" style={{ background: 'var(--fat)' }} />{num(t.values.fat)} g<span className="sr-only"> fat</span></span>
            </div>
            <span className="tiny muted" aria-hidden="true">Protein · Carbs · Fat</span>
          </div>
        </div>
      </section>
      <ul className="list">
        {MEALS.map((m) => { const ml = logs.filter((l) => l.meal === m); const k = sumLogs(ml).values.kcal; return (
          <li key={m}><button className="item-btn glass" style={{ minHeight: 88 }} onClick={() => go(ml.length ? `/diary/${date}` : `/add?meal=${m}&date=${date}`)}>
            <PhotoThumb photo={MEAL_PHOTO[m]} size={68} />
            <span className="item-main"><b style={{ fontSize: '1.0625rem' }}>{MEAL_LABEL[m]}</b><span className="small muted">{ml.length ? ml.map((l) => l.snapshot.name.split(' (')[0]).join(', ') : 'Nothing logged yet'}</span></span>
            <span className="row nowrap" style={{ gap: 6 }}><b className="small">{ml.length ? `${num(k)} kcal` : ''}</b><Icon name={ml.length ? 'chev' : 'plus'} size={18} /></span>
          </button></li>); })}
      </ul>
      <button className="btn primary block" onClick={() => go(`/add?date=${date}`)}><Icon name="plus" size={20} /> Add a meal</button>
      <a className="btn link" href={`#/diary/${date}`} style={{ alignSelf: 'center' }}>Edit entries & all nutrients</a>
    </div>
  );
}
