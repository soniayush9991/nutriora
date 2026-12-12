import { useMemo, useState } from 'react';
import { computeRecipe, makeLog, recipeAsFood, todayKey, validateQuantity } from '../domain/calc';
import { num, nutrientText } from '../domain/format';
import { NUTRIENTS } from '../domain/nutrients';
import type { FoodItem, Recipe, RecipeIngredient } from '../domain/types';
import { useNutri } from '../store/local';
import { FoodPicker, ServingDialog } from './foods';
import { ConfirmDialog, Dialog, Empty, Field, Icon, MEAL_LABEL, Notice, PageHead, Tabs, useToast } from './kit';
import { CURATED, recipeEmoji } from '../data/recipes';
import { go } from './router';

export function RecipeList() {
  const { state, deleteRecipe, addLogs, saveRecipe, toggleFavorite } = useNutri(); const toast = useToast();
  const [tab, setTab] = useState<'mine' | 'nutriora'>(() => (state.recipes.length ? 'mine' : 'nutriora'));
  const [q, setQ] = useState(''); const [favOnly, setFavOnly] = useState(false);
  const [del, setDel] = useState<Recipe | null>(null); const [logging, setLogging] = useState<Recipe | null>(null); const [menu, setMenu] = useState<Recipe | null>(null);
  const source: (Recipe & { emoji?: string; blurb?: string; photo?: string })[] = tab === 'mine' ? state.recipes : CURATED;
  const list = source.filter((r) => r.name.toLowerCase().includes(q.trim().toLowerCase()) && (!favOnly || state.favorites.includes(r.id)));
  return (
    <div className="page narrow">
      <PageHead eyebrow="Food & recipes" title="My recipes" sub="Save your favourite recipes and log them in a tap." />
      <Tabs label="Recipe collection" value={tab} onChange={setTab} options={[{ id: 'mine', label: 'My recipes', icon: 'bookmark' }, { id: 'nutriora', label: 'Saved from Nutriora', icon: 'leaf' }]} />
      <div className="row nowrap">
        <label className="input-wrap grow"><span className="sr-only">Search recipes</span><Icon name="search" size={20} /><input className="input" type="search" placeholder="Search recipes…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button className="icon-btn frost" style={{ width: 50, height: 50 }} aria-pressed={favOnly} aria-label={favOnly ? 'Showing favourites only' : 'Show favourites only'} onClick={() => setFavOnly(!favOnly)}><span style={{ color: favOnly ? 'var(--red)' : undefined }}><Icon name="heart" /></span></button>
      </div>
      {list.length === 0 ? (
        <section className="glass card">{tab === 'mine' && state.recipes.length === 0
          ? <Empty icon="pot" title="Your recipe collection" text="Build homemade dishes from ingredients and get nutrition per portion — or start from one of ours." action={<div className="row" style={{ justifyContent: 'center' }}><button className="btn primary" onClick={() => go('/recipes/new')}>New recipe</button><button className="btn secondary" onClick={() => setTab('nutriora')}>Browse Nutriora recipes</button></div>} />
          : <Empty icon="search" title="No matching recipes" text={favOnly ? 'No favourites match. Tap the heart on a recipe to favourite it.' : 'Try another name.'} />}</section>
      ) : (
        <ul className="list">
          {list.map((r) => { const c = computeRecipe(r); const fav = state.favorites.includes(r.id); return (
            <li key={r.id} className="glass" style={{ borderRadius: 22, padding: 8, display: 'flex', gap: 12, alignItems: 'center' }}>
              {r.photo ? <button onClick={() => setLogging(r)} aria-label={`Log ${r.name}`} style={{ padding: 0, border: 0, background: 'none', cursor: 'pointer', flex: 'none' }}><img className="photo-thumb" src={r.photo} alt="" loading="lazy" style={{ width: 92, height: 82, objectPosition: '50% 60%' }} /></button> : <button className="thumb lg" onClick={() => setLogging(r)} aria-label={`Log ${r.name}`} style={{ cursor: 'pointer' }}>{r.emoji ?? recipeEmoji(r.name)}</button>}
              <div className="item-main">
                <b>{r.name}</b>
                <span className="small">{c.perPortion.kcal === undefined ? '— kcal' : `${num(c.perPortion.kcal)} kcal`} · P {c.perPortion.protein === undefined ? '—' : Math.round(c.perPortion.protein)}g · C {c.perPortion.carbs === undefined ? '—' : Math.round(c.perPortion.carbs)}g · F {c.perPortion.fat === undefined ? '—' : Math.round(c.perPortion.fat)}g</span>
                <span className="tiny muted">{r.blurb ?? `${r.ingredients.length} ingredient${r.ingredients.length === 1 ? '' : 's'} · ${r.portions} portion${r.portions === 1 ? '' : 's'}`}</span>
              </div>
              <div className="stack" style={{ gap: 2 }}>
                <button className="icon-btn plain" aria-pressed={fav} aria-label={fav ? `Remove ${r.name} from favourites` : `Favourite ${r.name}`} onClick={() => toggleFavorite(r.id)}><span style={{ color: fav ? 'var(--red)' : undefined, display: 'grid' }}><svg width="20" height="20" viewBox="0 0 24 24" fill={fav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z" /></svg></span></button>
                <button className="icon-btn plain" aria-label={`More options for ${r.name}`} onClick={() => setMenu(r)}><Icon name="dots" /></button>
              </div>
            </li>); })}
        </ul>)}
      <button className="btn outline block" onClick={() => go('/recipes/new')}><Icon name="pot" size={18} /> Create new recipe</button>
      <p className="tiny muted">Recipe nutrition is the sum of its catalogue ingredients — approximate, and cooking losses aren’t estimated.</p>
      {menu && <Dialog title={menu.name} onClose={() => setMenu(null)}>
        <button className="btn primary" onClick={() => { setLogging(menu); setMenu(null); }}>Log this recipe</button>
        {tab === 'nutriora'
          ? <button className="btn secondary" onClick={() => { const { id: _i, createdAt: _c, updatedAt: _u, ...rest } = menu; const copy = saveRecipe({ name: rest.name, ingredients: rest.ingredients, portions: rest.portions, finishedWeight: rest.finishedWeight }); setMenu(null); toast.show('Copied to My recipes — edit it to match how you cook'); go(`/recipes/${copy.id}`); }}><Icon name="copy" size={18} /> Copy to My recipes & edit</button>
          : <><button className="btn secondary" onClick={() => go(`/recipes/${menu.id}`)}><Icon name="edit" size={18} /> Edit recipe</button><button className="btn danger-outline" onClick={() => { setDel(menu); setMenu(null); }}><Icon name="trash" size={18} /> Delete recipe</button></>}
      </Dialog>}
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
  if (id && !existing) return <div className="page narrow"><PageHead title="Recipe not found" /><Empty icon="pot" title="This recipe no longer exists" action={<button className="btn primary" onClick={() => go('/recipes')}>My recipes</button>} /></div>;

  const amounts = ings.map((i) => Number(i.amount)); const p = Number(portions); const fw = finished.trim() === '' ? undefined : Number(finished);
  const errs = { name: name.trim() ? null : 'Give your recipe a name.', ings: ings.length ? null : 'Add at least one ingredient.', amounts: amounts.map((a) => validateQuantity(a)), portions: !Number.isInteger(p) || p < 1 || p > 100 ? 'Enter a whole number of portions (1–100).' : null, finished: fw !== undefined && validateQuantity(fw) ? 'Enter a finished weight greater than 0, or leave it blank.' : null };
  const valid = !errs.name && !errs.ings && !errs.portions && !errs.finished && errs.amounts.every((e) => !e);
  const draft = useMemo(() => ({ ingredients: ings.map((i): RecipeIngredient => ({ food: i.food, amount: Number(i.amount) > 0 ? Number(i.amount) : 0 })), portions: p >= 1 ? p : 1, finishedWeight: fw && fw > 0 ? fw : undefined }), [ings, p, fw]);
  const calc = useMemo(() => computeRecipe(draft), [draft]);
  const save = () => { setTouched(true); if (!valid) return; saveRecipe({ id, name: name.trim(), ...draft }); toast.show('Recipe saved'); go('/recipes'); };
  return (
    <div className="page narrow">
      <PageHead eyebrow="Food & recipes" title={existing ? 'Edit recipe' : 'New recipe'} />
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
