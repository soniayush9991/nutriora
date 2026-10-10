import { useMemo, useState } from 'react';
import { computeRecipe, makeLog, recipeAsFood, todayKey, validateQuantity } from '../domain/calc';
import { num, nutrientText } from '../domain/format';
import { NUTRIENTS } from '../domain/nutrients';
import type { FoodItem, Recipe, RecipeIngredient } from '../domain/types';
import { useNutri } from '../store/local';
import { FoodPicker, ServingDialog } from './foods';
import { ConfirmDialog, Dialog, Empty, Field, Icon, MEAL_LABEL, Notice, PageHead, useToast } from './kit';
import { back, go } from './router';

export function RecipeList() {
  const { state, deleteRecipe, addLogs } = useNutri(); const toast = useToast();
  const [del, setDel] = useState<Recipe | null>(null); const [logging, setLogging] = useState<Recipe | null>(null);
  return (
    <div className="page narrow">
      <PageHead eyebrow="Cooking" title="My recipes" onBack={() => back('/add')} right={state.recipes.length > 0 ? <button className="btn primary sm" onClick={() => go('/recipes/new')}><Icon name="plus" size={16} /> New</button> : undefined} />
      {state.recipes.length === 0 ? <section className="glass card"><Empty icon="pot" title="Your recipe collection" text="Build homemade dishes from ingredients and get nutrition per portion." action={<button className="btn primary" onClick={() => go('/recipes/new')}>New recipe</button>} /></section> : (
        <ul className="list">
          {state.recipes.map((r) => { const c = computeRecipe(r); return (
            <li key={r.id} className="glass card tight">
              <div className="row between nowrap"><div className="item-main"><b>{r.name}</b><span className="small muted">{r.ingredients.length} ingredient{r.ingredients.length === 1 ? '' : 's'} · {r.portions} portion{r.portions === 1 ? '' : 's'} · {c.perPortion.kcal === undefined ? '— kcal' : `${num(c.perPortion.kcal)} kcal`} per portion</span></div>
                <div className="row nowrap"><button className="icon-btn plain" aria-label={`Edit ${r.name}`} onClick={() => go(`/recipes/${r.id}`)}><Icon name="edit" /></button><button className="icon-btn plain" aria-label={`Delete ${r.name}`} onClick={() => setDel(r)}><Icon name="trash" /></button></div></div>
              <button className="btn primary block" onClick={() => setLogging(r)}>Log recipe</button>
            </li>); })}
        </ul>)}
      {del && <ConfirmDialog title="Delete recipe?" body="Previously logged meals keep their original nutrition." confirmLabel="Delete recipe" onClose={() => setDel(null)} onConfirm={() => { deleteRecipe(del.id); setDel(null); toast.show('Recipe deleted'); }} />}
      {logging && (() => { const f = recipeAsFood(logging); return <ServingDialog food={f} onClose={() => setLogging(null)} onSubmit={(c) => { addLogs([makeLog(f, { date: todayKey(), meal: c.meal, servingLabel: c.servingLabel, servingAmount: c.servingAmount, quantity: c.quantity, provenance: 'recipe' })]); toast.show(`Added ${logging.name} to ${MEAL_LABEL[c.meal]}`); setLogging(null); go('/'); }} />; })()}
    </div>
  );
}

export function RecipeEditor({ id }: { id?: string }) {
  const { state, saveRecipe } = useNutri(); const toast = useToast();
  const existing = id ? state.recipes.find((r) => r.id === id) : undefined;
  const [name, setName] = useState(existing?.name ?? ''); const [ings, setIngs] = useState<{ food: FoodItem; amount: string }[]>(existing?.ingredients.map((i) => ({ food: i.food, amount: String(i.amount) })) ?? []);
  const [portions, setPortions] = useState(String(existing?.portions ?? 2)); const [finished, setFinished] = useState(existing?.finishedWeight ? String(existing.finishedWeight) : '');
  const [picking, setPicking] = useState(false); const [touched, setTouched] = useState(false);
  if (id && !existing) return <div className="page narrow"><PageHead title="Recipe not found" onBack={() => go('/recipes')} /><Empty icon="pot" title="This recipe no longer exists" action={<button className="btn primary" onClick={() => go('/recipes')}>My recipes</button>} /></div>;

  const amounts = ings.map((i) => Number(i.amount)); const p = Number(portions); const fw = finished.trim() === '' ? undefined : Number(finished);
  const errs = { name: name.trim() ? null : 'Give your recipe a name.', ings: ings.length ? null : 'Add at least one ingredient.', amounts: amounts.map((a) => validateQuantity(a)), portions: !Number.isInteger(p) || p < 1 || p > 100 ? 'Enter a whole number of portions (1–100).' : null, finished: fw !== undefined && validateQuantity(fw) ? 'Enter a finished weight greater than 0, or leave it blank.' : null };
  const valid = !errs.name && !errs.ings && !errs.portions && !errs.finished && errs.amounts.every((e) => !e);
  const draft = useMemo(() => ({ ingredients: ings.map((i): RecipeIngredient => ({ food: i.food, amount: Number(i.amount) > 0 ? Number(i.amount) : 0 })), portions: p >= 1 ? p : 1, finishedWeight: fw && fw > 0 ? fw : undefined }), [ings, p, fw]);
  const calc = useMemo(() => computeRecipe(draft), [draft]);
  const save = () => { setTouched(true); if (!valid) return; saveRecipe({ id, name: name.trim(), ...draft }); toast.show('Recipe saved'); go('/recipes'); };
  return (
    <div className="page narrow">
      <PageHead eyebrow="Cooking" title={existing ? 'Edit recipe' : 'New recipe'} onBack={() => go('/recipes')} />
      <section className="glass card">
        <Field label="Recipe name" error={touched ? errs.name : null}>{(pr) => <input {...pr} className="input" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <h2>Ingredients</h2>
        <p className="small muted">Choose the ingredient as used: dry, raw or cooked.</p>
        {ings.length === 0 && <p className="small muted">No ingredients yet.</p>}
        <ul className="list">{ings.map((i, idx) => (
          <li key={idx} className="card tight glass"><div className="row between nowrap"><b style={{ minWidth: 0 }}>{i.food.name}</b><button className="icon-btn plain" onClick={() => setIngs(ings.filter((_, j) => j !== idx))} aria-label={`Remove ${i.food.name}`}><Icon name="trash" /></button></div>
            <Field label={`Amount (${i.food.unit})`} error={touched ? errs.amounts[idx] : null}>{(pr) => <input {...pr} className="input" inputMode="decimal" value={i.amount} onChange={(e) => setIngs(ings.map((x, j) => (j === idx ? { ...x, amount: e.target.value } : x)))} />}</Field></li>))}</ul>
        {touched && errs.ings && <p className="err"><Icon name="alert" size={14} />{errs.ings}</p>}
        <button className="btn secondary" onClick={() => setPicking(true)}><Icon name="plus" size={18} /> Ingredient</button>
        <div className="grid2">
          <Field label="Number of portions" error={touched ? errs.portions : null}>{(pr) => <input {...pr} className="input" inputMode="numeric" value={portions} onChange={(e) => setPortions(e.target.value)} />}</Field>
          <Field label="Finished weight (g)" error={touched ? errs.finished : null} hint={`Blank = ${num(calc.ingredientWeight)} g (sum of ingredients)`}>{(pr) => <input {...pr} className="input" inputMode="decimal" value={finished} onChange={(e) => setFinished(e.target.value)} />}</Field>
        </div>
      </section>
      <section className="glass card" aria-live="polite">
        <h2>Nutrition per portion</h2>
        {ings.length === 0 ? <p className="small muted">Add ingredients to see nutrition.</p> : (
          <>
            {calc.unknown.length > 0 && <Notice kind="warn">{calc.unknown.length} nutrient{calc.unknown.length > 1 ? 's are' : ' is'} unknown because at least one ingredient has no data for {calc.unknown.length > 1 ? 'them' : 'it'}. They show “—”, not zero.</Notice>}
            <div className="table-wrap"><table className="table"><tbody>{NUTRIENTS.map((n) => <tr key={n.key}><td>{n.name}</td><td className="r">{nutrientText(n.key, calc.perPortion[n.key])}</td></tr>)}</tbody></table></div>
          </>)}
        <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
          <li>Ingredient nutrition is summed, then divided by portions.</li><li>Measure the finished dish for accurate gram-based logging.</li><li>Liquids count as roughly 1 ml = 1 g when estimating weight.</li><li>Cooking losses of nutrients are not estimated.</li>
        </ul>
      </section>
      <div className="row"><button className="btn secondary grow" onClick={() => go('/recipes')}>Cancel</button><button className="btn primary grow" onClick={save}>Save recipe</button></div>
      {touched && !valid && <Notice kind="error">Please fix the highlighted fields.</Notice>}
      {picking && <Dialog title="Add an ingredient" onClose={() => setPicking(false)} wide><FoodPicker allowRecipes={false} onPick={(f) => { setIngs([...ings, { food: f, amount: '100' }]); setPicking(false); }} /></Dialog>}
    </div>
  );
}
