import { useState } from 'react';
import { isValidDateKey, makeLog, todayKey } from '../domain/calc';
import { MEALS, type FoodItem, type MealType } from '../domain/types';
import { useNutri } from '../store/local';
import { FoodPicker, LabelDialog, ServingDialog } from './foods';
import { Icon, MEAL_LABEL, PageHead, useToast } from './kit';
import { go, useRoute } from './router';

export function AddFood() {
  const { params } = useRoute(); const { addLogs, upsertFood } = useNutri(); const toast = useToast();
  const dateParam = params.get('date'); const date = isValidDateKey(dateParam) ? dateParam : todayKey();
  const mealParam = params.get('meal') as MealType | null; const meal = MEALS.includes(mealParam as MealType) ? mealParam! : undefined;
  const [picked, setPicked] = useState<FoodItem | null>(null); const [scanLabel, setScanLabel] = useState(false);
  return (
    <div className="page narrow">
      <PageHead eyebrow="Food catalogue" title="Add food" right={<button className="btn secondary sm" onClick={() => go('/recipes')}><Icon name="pot" size={18} /> Recipes</button>} />
      {date !== todayKey() && <p className="pill amber" style={{ alignSelf: 'flex-start' }}>Logging for {date}</p>}
      <div className="grid3">
        <button className="btn secondary" style={{ flexDirection: 'column', gap: 4, borderRadius: 20, padding: '10px 6px' }} onClick={() => go('/voice')}><Icon name="mic" size={20} /><span className="small">Speak</span></button>
        <button className="btn secondary" style={{ flexDirection: 'column', gap: 4, borderRadius: 20, padding: '10px 6px' }} onClick={() => go('/scan')}><Icon name="camera" size={20} /><span className="small">Meal photo</span></button>
        <button className="btn secondary" style={{ flexDirection: 'column', gap: 4, borderRadius: 20, padding: '10px 6px' }} onClick={() => setScanLabel(true)}><Icon name="scan" size={20} /><span className="small">Pack label</span></button>
      </div>
      <FoodPicker onPick={setPicked} initialQuery={params.get('q') ?? ''} autoFocus onRecipes={() => go('/recipes')} />
      {scanLabel && <LabelDialog startScan onClose={() => setScanLabel(false)} onSaved={(f) => { upsertFood(f); setScanLabel(false); toast.show(`${f.name} saved to My foods`); setPicked(f); }} />}
      {picked && (
        <ServingDialog food={picked} initial={meal ? { meal } : undefined} onClose={() => setPicked(null)}
          onSubmit={(c) => {
            if (picked.source === 'off' || picked.source === 'label') upsertFood(picked); // reuse packaged foods next time
            addLogs([makeLog(picked, { date, meal: c.meal, servingLabel: c.servingLabel, servingAmount: c.servingAmount, quantity: c.quantity, provenance: picked.source === 'recipe' ? 'recipe' : 'manual' })]);
            toast.show(`Added ${picked.name} to ${MEAL_LABEL[c.meal]}`);
            setPicked(null); go(date === todayKey() ? '/' : `/diary/${date}`);
          }} />
      )}
    </div>
  );
}
