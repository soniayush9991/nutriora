import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CATALOG, CATALOG_BY_ID, CATEGORY_LABELS } from '../data/foods';
const CATALOG_COUNT = CATALOG.length;
import { searchFoods } from '../data/search';
import { recipeAsFood, scale, validateQuantity } from '../domain/calc';
import { num, nutrientText } from '../domain/format';
import { NUTRIENTS, NUTRIENT_KEYS, type NutrientKey } from '../domain/nutrients';
import { MEALS, type FoodCategory, type FoodItem, type FoodLog, type MealType, type NutrientMap, type Unit } from '../domain/types';
import { ApiError, api, errMsg } from '../store/api';
import { useAuth } from '../store/auth';
import { readNutritionLabel } from '../ai/client';
import { useNutri } from '../store/local';
import { CAT_EMOJI, ConfirmDialog, Dialog, Empty, Field, Icon, MEAL_LABEL, Notice, Seg, Spinner, Tabs, suggestedMeal, useToast } from './kit';

const SOURCE_LABEL = { catalog: 'Nutriora estimate', indb: 'INDB', off: 'Open Food Facts', label: 'Your entry', recipe: 'Recipe' } as const;
export const SourceBadge = ({ s }: { s: FoodItem['source'] }) => <span className={`pill ${s === 'off' ? 'amber' : s === 'catalog' ? 'grey' : s === 'indb' ? '' : 'berry'}`} title={s === 'indb' ? 'Indian Nutrient Databank (published, CC BY 4.0)' : s === 'catalog' ? 'Approximate value compiled by Nutriora' : undefined}>{SOURCE_LABEL[s]}</span>;

/** Rebuild a food from a diary entry's snapshot (keeps historical nutrition) while offering current serving choices. */
export function foodFromLog(l: FoodLog, current?: FoodItem): FoodItem {
  const own = { id: 'own', label: l.servingLabel, amount: l.servingAmount };
  const others = (current?.servings ?? []).filter((s) => s.amount !== l.servingAmount);
  return { id: l.foodId, name: l.snapshot.name, brand: l.snapshot.brand, source: l.snapshot.source, unit: l.snapshot.unit, per100: l.snapshot.per100, servings: [own, ...others, ...(others.some((s) => s.amount === 1) ? [] : [{ id: 'unit', label: `1 ${l.snapshot.unit}`, amount: 1 }])] };
}
export function useResolveFood() {
  const { state } = useNutri();
  return useCallback((id: string): FoodItem | undefined => {
    if (id.startsWith('cat:')) return CATALOG_BY_ID.get(id);
    if (id.startsWith('recipe:')) { const r = state.recipes.find((x) => `recipe:${x.id}` === id); return r ? recipeAsFood(r) : undefined; }
    return state.savedFoods.find((f) => f.id === id);
  }, [state.recipes, state.savedFoods]);
}

// ───────── serving + quantity dialog ─────────
export interface ServingChoice { servingLabel: string; servingAmount: number; quantity: number; meal: MealType }
const CUSTOM = '__custom';
export function ServingDialog({ food, initial, submitLabel, hideMeal, notice, onSubmit, onClose }: {
  food: FoodItem; initial?: Partial<ServingChoice>; submitLabel?: string; hideMeal?: boolean; notice?: string; onSubmit: (c: ServingChoice) => void; onClose: () => void;
}) {
  const initialServing = food.servings.find((s) => s.amount === initial?.servingAmount && s.label === initial?.servingLabel) ?? food.servings.find((s) => s.amount === initial?.servingAmount);
  const [sid, setSid] = useState<string>(initial?.servingAmount && !initialServing ? CUSTOM : initialServing?.id ?? food.servings[0].id);
  const [custom, setCustom] = useState(String(initial?.servingAmount && !initialServing ? initial.servingAmount : 100));
  const [qty, setQty] = useState(String(initial?.quantity ?? 1));
  const [meal, setMeal] = useState<MealType>(initial?.meal ?? suggestedMeal());
  const [all, setAll] = useState(false); const [touched, setTouched] = useState(false);
  const isCustom = sid === CUSTOM;
  const serving = isCustom ? { id: CUSTOM, label: `${num(Number(custom))} ${food.unit}`, amount: Number(custom) } : food.servings.find((s) => s.id === sid)!;
  const q = qty.trim() === '' ? NaN : Number(qty);
  const qErr = validateQuantity(q); const cErr = isCustom ? validateQuantity(Number(custom)) : null;
  const total = !qErr && !cErr ? serving.amount * q : 0;
  const nut: NutrientMap = useMemo(() => scale(food.per100, total), [food, total]);
  const bump = (d: number) => setQty(String(Math.max(0.25, Math.round(((Number.isFinite(q) ? q : 1) + d * 0.5) * 100) / 100)));
  const valid = !qErr && !cErr && total > 0 && total <= 100000;
  const unknown = NUTRIENT_KEYS.filter((k) => nut[k] === undefined);
  const submit = (e: FormEvent) => { e.preventDefault(); setTouched(true); if (valid) onSubmit({ servingLabel: serving.label, servingAmount: serving.amount, quantity: q, meal }); };
  return (
    <Dialog title={food.name} description={[food.brand, food.category ? CATEGORY_LABELS[food.category] : SOURCE_LABEL[food.source]].filter(Boolean).join(' · ')} onClose={onClose}>
      <form className="stack-lg" onSubmit={submit} noValidate>
        {(food.warning || food.variable) && <Notice kind="warn">{food.warning ?? 'Dishes vary by recipe and oil used — treat this as an approximation.'}</Notice>}
        {notice && <Notice kind="info">{notice}</Notice>}
        <div className="field"><span className="label" id="srv-l">Serving</span>
          <div className="row" role="group" aria-labelledby="srv-l">
            {food.servings.map((s) => <button type="button" key={s.id} className="chip" aria-pressed={sid === s.id} onClick={() => setSid(s.id)}>{s.label}</button>)}
            <button type="button" className="chip" aria-pressed={isCustom} onClick={() => setSid(CUSTOM)}>Custom amount</button>
          </div></div>
        {isCustom && <Field label={`Custom serving (${food.unit})`} error={touched ? cErr : null}>{(p) => <input {...p} className="input" inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} />}</Field>}
        <Field label="Quantity" error={touched || qty !== '1' ? qErr : null} hint={valid ? `Total ${num(total)} ${food.unit}` : undefined}>
          {(p) => <div className="row nowrap"><button type="button" className="icon-btn" onClick={() => bump(-1)} aria-label="Decrease quantity by 0.5"><Icon name="minus" /></button>
            <input {...p} className="input" inputMode="decimal" step="0.25" value={qty} onChange={(e) => setQty(e.target.value)} style={{ textAlign: 'center', fontWeight: 700 }} />
            <button type="button" className="icon-btn" onClick={() => bump(1)} aria-label="Increase quantity by 0.5"><Icon name="plus" /></button></div>}
        </Field>
        {!hideMeal && <div className="field"><span className="label" id="meal-l">Meal</span><div role="group" aria-labelledby="meal-l"><Seg label="Meal" value={meal} options={MEALS.map((m) => ({ id: m, label: MEAL_LABEL[m] }))} onChange={setMeal} /></div></div>}
        <div className="grid2" aria-live="polite">
          {(['kcal', 'protein', 'carbs', 'fat'] as NutrientKey[]).map((k) => <div key={k} className="card tight glass"><span className="small muted">{k === 'kcal' ? 'Calories' : k === 'protein' ? 'Protein' : k === 'carbs' ? 'Carbs' : 'Fat'}</span><b className="big-num" style={{ fontSize: '1.375rem' }}>{valid ? (nut[k] === undefined ? '—' : num(nut[k])) : '—'}</b><span className="tiny muted">{k === 'kcal' ? 'kcal' : 'g'}</span></div>)}
        </div>
        {valid && unknown.length > 0 && <p className="tiny muted">This food has no data for {unknown.length} nutrient{unknown.length > 1 ? 's' : ''}; they show “—” and are not counted as zero.</p>}
        <button type="button" className="btn link" onClick={() => setAll(!all)} aria-expanded={all}>{all ? 'Hide' : 'Show'} all nutrients</button>
        {all && <div className="table-wrap"><table className="table"><tbody>{NUTRIENTS.map((n) => <tr key={n.key}><td>{n.name}</td><td className="r">{valid ? nutrientText(n.key, nut[n.key]) : '—'}</td></tr>)}</tbody></table></div>}
        <button type="submit" className="btn primary block" disabled={touched && !valid}>{submitLabel ?? `Add to ${MEAL_LABEL[meal]}`}</button>
      </form>
    </Dialog>
  );
}

// ───────── missing food: label entry ─────────
export function LabelDialog({ initial, onSaved, onClose, startScan, barcode: initialBarcode }: { initial?: FoodItem; onSaved: (f: FoodItem) => void; onClose: () => void; startScan?: boolean; barcode?: string }) {
  const { isDemo } = useAuth();
  const [barcode, setBarcode] = useState(initial?.barcode ?? initialBarcode ?? ''); const [serve, setServe] = useState<number | null>(null);
  const [scan, setScan] = useState<{ status: 'idle' | 'reading' | 'done' | 'error'; msg?: string; notes?: string[] }>({ status: 'idle' });
  const fileRef = useRef<HTMLInputElement>(null); const camRef = useRef<HTMLInputElement>(null); const ctl = useRef<AbortController | null>(null);
  useEffect(() => { if (startScan && !isDemo) camRef.current?.click(); return () => ctl.current?.abort(); }, [startScan, isDemo]);
  const [name, setName] = useState(initial?.name ?? ''); const [brand, setBrand] = useState(initial?.brand ?? '');
  const [amount, setAmount] = useState(initial ? '100' : ''); const [unit, setUnit] = useState<Unit>(initial?.unit ?? 'g');
  const [vals, setVals] = useState<Partial<Record<NutrientKey, string>>>(() => Object.fromEntries(Object.entries(initial?.per100 ?? {}).map(([k, v]) => [k, String(Math.round((v as number) * 1000) / 1000)])));
  const [touched, setTouched] = useState(false); const [more, setMore] = useState(false);
  const readLabel = async (file?: File) => {
    if (!file) return; setScan({ status: 'reading' }); ctl.current = new AbortController();
    try {
      const r = await readNutritionLabel(file, ctl.current.signal);
      const found = Object.keys(r.nutrients).length;
      if (!found) { setScan({ status: 'error', msg: 'No nutrition values could be read. Try a sharper, well-lit photo of the panel, or type the values in.', notes: r.notes }); return; }
      if (r.productName && !name.trim()) setName(r.productName);
      if (r.brand && !brand.trim()) setBrand(r.brand);
      if (r.barcode && !barcode) setBarcode(r.barcode);
      setAmount(String(r.basisAmount)); setUnit(r.unit); setServe(r.servingSize && r.basisAmount === 100 ? r.servingSize : null);
      setVals(Object.fromEntries(Object.entries(r.nutrients).map(([k, v]) => [k, String(v)])));
      if (Object.keys(r.nutrients).some((k) => !['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'].includes(k))) setMore(true);
      setScan({ status: 'done', msg: `Read ${found} value${found === 1 ? '' : 's'} for ${r.basisAmount} ${r.unit}. Check every number against the pack before saving.`, notes: r.notes });
    } catch (e) { if ((e as Error).name === 'AbortError') return; setScan({ status: 'error', msg: errMsg(e) }); }
  };
  const a = Number(amount);
  const errs: Record<string, string> = {};
  if (!name.trim()) errs.name = 'Enter the food name.';
  if (!(a > 0) || !Number.isFinite(a)) errs.amount = 'Enter the amount the label values are for (more than 0).';
  for (const n of NUTRIENTS) { const s = vals[n.key]; if (s !== undefined && s.trim() !== '' && !(Number.isFinite(Number(s)) && Number(s) >= 0)) errs[n.key] = 'Use a number, 0 or more — or leave blank.'; }
  if (!vals.kcal || vals.kcal.trim() === '') errs.kcal = 'Calories are required.';
  if (barcode && !/^\d{8,14}$/.test(barcode)) errs.barcode = 'Barcodes are 8–14 digits.';
  const valid = Object.keys(errs).length === 0;
  const save = (e: FormEvent) => {
    e.preventDefault(); setTouched(true); if (!valid) return;
    const per100: NutrientMap = {};
    for (const k of NUTRIENT_KEYS) { const s = vals[k]; if (s !== undefined && s.trim() !== '') per100[k] = Math.round(((Number(s) * 100) / a) * 1000) / 1000; } // blank stays unknown
    const extra = serve && serve !== a ? [{ id: 'serve', label: `1 serve (${num(serve)} ${unit})`, amount: serve }] : [];
    onSaved({ id: initial?.id ?? `label:${crypto.randomUUID()}`, name: name.trim(), brand: brand.trim() || undefined, barcode: /^\d{8,14}$/.test(barcode) ? barcode : undefined, source: 'label', unit, per100, servings: [...extra, ...(a === 100 ? [] : [{ id: 'serving', label: `1 label serving (${num(a)} ${unit})`, amount: a }]), { id: 'u100', label: `100 ${unit}`, amount: 100 }, { id: 'unit', label: `1 ${unit}`, amount: 1 }] });
  };
  const show = (k: string) => (touched ? errs[k] : undefined);
  return (
    <Dialog title={initial ? 'Edit saved food' : 'Add a missing food'} description={initial ? 'Values below are per 100 units.' : 'Copy the values printed on the label for the amount shown. Leave anything unavailable blank — blank is not treated as zero.'} onClose={onClose}>
      <form className="stack-lg" onSubmit={save} noValidate>
        {!initial && (
          <section className="glass card tight">
            <div className="row nowrap" style={{ gap: 8 }}><span style={{ color: 'var(--green)' }}><Icon name="scan" size={22} /></span><h3>Scan the nutrition label</h3></div>
            {isDemo ? <p className="small muted">Reading labels uses AI, which needs a real account. You can still type the values below.</p> : <>
              <p className="small muted">Photograph the nutrition panel on the back of the pack. We’ll fill in the values for you to check.</p>
              <input ref={camRef} hidden type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => { void readLabel(e.target.files?.[0]); e.target.value = ''; }} />
              <input ref={fileRef} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => { void readLabel(e.target.files?.[0]); e.target.value = ''; }} />
              <div className="row"><button type="button" className="btn primary sm" disabled={scan.status === 'reading'} onClick={() => camRef.current?.click()}><Icon name="camera" size={16} /> Take photo</button><button type="button" className="btn secondary sm" disabled={scan.status === 'reading'} onClick={() => fileRef.current?.click()}><Icon name="image" size={16} /> Choose photo</button></div>
              {scan.status === 'reading' && <Spinner label="Reading the label…" />}
              {scan.status === 'done' && <Notice kind="warn">{scan.msg}{scan.notes?.length ? <ul className="small" style={{ margin: '4px 0 0', paddingLeft: 18 }}>{scan.notes.map((n) => <li key={n}>{n}</li>)}</ul> : null}</Notice>}
              {scan.status === 'error' && <Notice kind="error">{scan.msg}</Notice>}
            </>}
          </section>)}
        <Field label="Food name (required)" error={show('name')}>{(p) => <input {...p} className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />}</Field>
        <Field label="Brand (optional)">{(p) => <input {...p} className="input" value={brand} onChange={(e) => setBrand(e.target.value)} />}</Field>
        <Field label="Barcode (optional)" hint="Saving it lets you find this product by typing or scanning the barcode next time." error={barcode && !/^\d{8,14}$/.test(barcode) ? 'Barcodes are 8–14 digits.' : null}>{(p) => <input {...p} className="input" inputMode="numeric" value={barcode} onChange={(e) => setBarcode(e.target.value.replace(/\s/g, ''))} />}</Field>
        <div className="grid2">
          <Field label={initial ? 'Values are per' : 'Label amount (required)'} error={show('amount')}>{(p) => <input {...p} className="input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} readOnly={!!initial} />}</Field>
          <Field label="Unit">{(p) => <select {...p} className="input" value={unit} onChange={(e) => setUnit(e.target.value as Unit)} disabled={!!initial}><option value="g">g</option><option value="ml">ml</option></select>}</Field>
        </div>
        {(['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] as NutrientKey[]).map((k) => <NutField key={k} k={k} vals={vals} setVals={setVals} err={show(k)} />)}
        <button type="button" className="btn link" onClick={() => setMore(!more)} aria-expanded={more}>{more ? 'Hide' : 'Show'} vitamins & minerals (optional)</button>
        {more && NUTRIENTS.filter((n) => !['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'].includes(n.key)).map((n) => <NutField key={n.key} k={n.key} vals={vals} setVals={setVals} err={show(n.key)} />)}
        {touched && !valid && <Notice kind="error">Please fix the highlighted fields.</Notice>}
        <button type="submit" className="btn primary block">Save food</button>
      </form>
    </Dialog>
  );
}
function NutField({ k, vals, setVals, err }: { k: NutrientKey; vals: Partial<Record<NutrientKey, string>>; setVals: (f: (v: Partial<Record<NutrientKey, string>>) => Partial<Record<NutrientKey, string>>) => void; err?: string }) {
  const n = NUTRIENTS.find((x) => x.key === k)!;
  return <Field label={`${n.name} (${n.unit})${k === 'kcal' ? ' — required' : ''}`} error={err}>{(p) => <input {...p} className="input" inputMode="decimal" value={vals[k] ?? ''} onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} />}</Field>;
}

// ───────── food rows ─────────
export const foodEmoji = (f: FoodItem) => (f.category ? CAT_EMOJI[f.category] : f.source === 'off' ? '🏷️' : f.source === 'recipe' ? '🍲' : '✍️');
export function FoodRow({ f, onClick, end }: { f: FoodItem; onClick: () => void; end?: React.ReactNode }) {
  const s0 = f.servings[0]; const per = f.per100.kcal === undefined ? undefined : (f.per100.kcal * s0.amount) / 100;
  const perLabel = s0.amount === 100 ? `per 100 ${f.unit}` : `per ${s0.label.replace(/^1 /, '').replace(/\s*\(.*\)$/, '')}`;
  return (
    <li><div className="item-btn glass" style={{ padding: 8, paddingRight: 10 }}>
      <button onClick={onClick} className="row nowrap grow" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', minHeight: 56, gap: 12 }} aria-label={`${f.name}, ${per === undefined ? 'calories unknown' : `${Math.round(per)} kcal ${perLabel}`}`}>
        <span className="thumb sm" aria-hidden="true">{foodEmoji(f)}</span>
        <span className="item-main"><b>{f.name}</b><span className="small muted">{[f.brand, f.category ? CATEGORY_LABELS[f.category] : null, f.barcode].filter(Boolean).join(' · ') || SOURCE_LABEL[f.source]}</span><span><SourceBadge s={f.source} /></span></span>
        <span className="item-end small" style={{ fontWeight: 800 }}>{per === undefined ? '—' : `${num(per)} kcal`}<small>{perLabel}</small></span>
      </button>
      <button className="icon-btn add" onClick={onClick} aria-label={`Add ${f.name}`}><Icon name="plus" size={18} /></button>
    </div>{end}</li>
  );
}

// ───────── picker ─────────
type Tab = 'everyday' | 'brands' | 'mine';
type LabelOpen = { initial?: FoodItem; startScan?: boolean; barcode?: string };
export function FoodPicker({ onPick, initialQuery = '', autoFocus, allowRecipes = true, onRecipes }: { onPick: (f: FoodItem) => void; initialQuery?: string; autoFocus?: boolean; allowRecipes?: boolean; onRecipes?: () => void }) {
  const [tab, setTab] = useState<Tab>('everyday'); const [label, setLabel] = useState<LabelOpen | null>(null);
  const { upsertFood } = useNutri(); const toast = useToast();
  return (
    <div className="stack-lg">
      <Tabs label="Search mode" value={tab} onChange={setTab} options={[{ id: 'everyday', label: 'Everyday' }, { id: 'brands', label: 'Packaged' }, { id: 'mine', label: 'My foods' }]} />
      {tab === 'everyday' && <Everyday onPick={onPick} initialQuery={initialQuery} autoFocus={autoFocus} />}
      {tab === 'brands' && <Brands onPick={onPick} onLabel={(o) => setLabel(o)} />}
      {tab === 'mine' && <MyFoods onPick={onPick} allowRecipes={allowRecipes} onRecipes={onRecipes} onEdit={(f) => setLabel({ initial: f })} />}
      <button className="btn secondary" onClick={() => setLabel({})}><Icon name="plus" size={18} /> Add a missing food</button>
      {label && <LabelDialog initial={label.initial} startScan={label.startScan} barcode={label.barcode} onClose={() => setLabel(null)} onSaved={(f) => { const isNew = !label.initial; upsertFood(f); setLabel(null); toast.show(`${f.name} saved to My foods`); if (isNew) onPick(f); }} />}
    </div>
  );
}

type Sort = 'relevance' | 'protein' | 'kcal';
function Everyday({ onPick, initialQuery, autoFocus }: { onPick: (f: FoodItem) => void; initialQuery: string; autoFocus?: boolean }) {
  const { index, state } = useNutri(); const resolve = useResolveFood();
  const [q, setQ] = useState(initialQuery); const [dq, setDq] = useState(initialQuery); const [cat, setCat] = useState<FoodCategory | 'all'>('all'); const [sort, setSort] = useState<Sort>('relevance'); const [sortOpen, setSortOpen] = useState(false);
  const t = useRef<number>();
  useEffect(() => { window.clearTimeout(t.current); t.current = window.setTimeout(() => setDq(q), 60); return () => window.clearTimeout(t.current); }, [q]);
  const saved = useMemo(() => state.savedFoods.filter((f) => dq.trim() && f.name.toLowerCase().includes(dq.trim().toLowerCase())), [state.savedFoods, dq]);
  const results = useMemo(() => {
    const r = searchFoods(index, dq, cat, 80);
    if (sort === 'protein') return [...r].sort((a, b) => (b.per100.protein ?? -1) - (a.per100.protein ?? -1));
    if (sort === 'kcal') return [...r].sort((a, b) => (a.per100.kcal ?? 1e9) - (b.per100.kcal ?? 1e9));
    return r;
  }, [index, dq, cat, sort]);
  const recents = useMemo(() => { const seen = new Set<string>(); const out: FoodItem[] = []; for (let i = state.logs.length - 1; i >= 0 && out.length < 8; i--) { const id = state.logs[i].foodId; if (seen.has(id)) continue; seen.add(id); const f = resolve(id); if (f) out.push(f); } return out; }, [state.logs, resolve]);
  const showRecents = !dq.trim() && cat === 'all' && sort === 'relevance' && recents.length > 0;
  const list = showRecents ? recents : [...saved, ...results];
  return (
    <div className="stack-lg">
      <div className="row nowrap">
        <label className="input-wrap grow"><span className="sr-only">Search foods</span><Icon name="search" size={20} /><input className="input" type="search" autoFocus={autoFocus} placeholder="Search dal, roti, ingredients…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button className="icon-btn frost" style={{ width: 50, height: 50 }} onClick={() => setSortOpen(true)} aria-label={`Sort results (now: ${sort})`}><Icon name="sliders" /></button>
      </div>
      <div className="chips" role="group" aria-label="Category filter" style={{ gap: 10 }}>
        <button className="cat-tile glass" aria-pressed={cat === 'all'} onClick={() => setCat('all')}><span className="em" aria-hidden="true">🍽️</span>All</button>
        {(Object.keys(CATEGORY_LABELS) as FoodCategory[]).map((c) => <button key={c} className="cat-tile glass" aria-pressed={cat === c} onClick={() => setCat(c)}><span className="em" aria-hidden="true">{CAT_EMOJI[c]}</span>{CATEGORY_LABELS[c]}</button>)}
      </div>
      <h3 className="muted small" aria-live="polite">{showRecents ? 'Recently logged' : !dq.trim() ? `Browse ${cat === 'all' ? 'all foods' : CATEGORY_LABELS[cat].toLowerCase()} — type to search ${CATALOG_COUNT.toLocaleString('en-IN')} foods` : `${list.length >= 80 ? 'Top 80' : list.length} match${list.length === 1 ? '' : 'es'}${sort !== 'relevance' ? ` · sorted by ${sort === 'protein' ? 'most protein' : 'fewest calories'} per 100 g` : ''}`}</h3>
      <ul className="list">{list.map((f) => <FoodRow key={f.id} f={f} onClick={() => onPick(f)} />)}</ul>
      {list.length === 0 && <Empty icon="search" title="No matching foods" text="Check the spelling, try another category, or search Brands & imports." />}
      {sortOpen && <Dialog title="Sort foods" onClose={() => setSortOpen(false)}>
        {([['relevance', 'Best match'], ['protein', 'Most protein per 100 g'], ['kcal', 'Fewest calories per 100 g']] as [Sort, string][]).map(([id, l]) => <button key={id} className="chip" style={{ width: '100%', justifyContent: 'flex-start', display: 'flex' }} aria-pressed={sort === id} onClick={() => { setSort(id); setSortOpen(false); }}>{l}</button>)}
        <p className="tiny muted">Foods with no data for the chosen nutrient are listed last.</p>
      </Dialog>}
    </div>
  );
}

function Brands({ onPick, onLabel }: { onPick: (f: FoodItem) => void; onLabel: (o: LabelOpen) => void }) {
  const { state } = useNutri();
  const [q, setQ] = useState(''); const [worldwide, setWorldwide] = useState(false); const [scanning, setScanning] = useState(false);
  const [st, setSt] = useState<{ status: 'idle' | 'loading' | 'done' | 'error'; items: FoodItem[]; page: number; more: boolean; error?: string; asked?: string; widened?: boolean; missingBarcode?: string }>({ status: 'idle', items: [], page: 1, more: false });
  const run = async (term0: string, page: number, append: boolean, ww = worldwide) => {
    const term = term0.trim(); if (term.length < 2) return;
    setSt((s) => ({ ...s, status: 'loading', error: undefined, asked: term, missingBarcode: undefined }));
    try {
      if (/^\d{8,14}$/.test(term)) {
        const mine = state.savedFoods.find((f) => f.barcode === term); // your own label entries first
        if (mine) { setSt({ status: 'done', items: [mine], page: 1, more: false, asked: term }); return; }
        try { const r = await api<{ product: FoodItem }>(`/api/off/barcode/${term}`); setSt({ status: 'done', items: [r.product], page: 1, more: false, asked: term }); }
        catch (e) { if (e instanceof ApiError && e.status === 404) setSt({ status: 'done', items: [], page: 1, more: false, asked: term, missingBarcode: term }); else throw e; }
        return;
      }
      const get = (w: boolean) => api<{ products: FoodItem[]; hasMore: boolean }>(`/api/off/search?q=${encodeURIComponent(term)}&page=${page}&worldwide=${w ? 1 : 0}`);
      let r = await get(ww); let widened = false;
      if (!ww && !append && r.products.length === 0) { r = await get(true); widened = true; } // few Indian listings: widen automatically, and say so
      const local = !append ? state.savedFoods.filter((f) => f.source === 'off' || f.source === 'label').filter((f) => `${f.name} ${f.brand ?? ''}`.toLowerCase().includes(term.toLowerCase())) : [];
      setSt((s) => ({ status: 'done', items: append ? [...s.items, ...r.products.filter((p) => !s.items.some((x) => x.id === p.id))] : [...local, ...r.products.filter((p) => !local.some((x) => x.id === p.id))], page, more: r.hasMore, asked: term, widened }));
    } catch (e) { setSt((s) => ({ ...s, status: 'error', items: append ? s.items : [], error: errMsg(e) })); }
  };
  const submit = (e: FormEvent) => { e.preventDefault(); void run(q, 1, false); };
  return (
    <div className="stack-lg">
      <section className="glass card">
        <h2>Packaged food not listed?</h2>
        <p className="small muted">Most Indian brands aren’t in any open database yet. Scan the pack instead — it’s saved to My foods for next time.</p>
        <div className="grid2">
          <button className="btn primary" onClick={() => onLabel({ startScan: true })} aria-label="Scan the nutrition label on the pack"><Icon name="scan" size={18} /> Scan label</button>
          <button className="btn secondary" onClick={() => setScanning(true)}><Icon name="list" size={18} /> Scan barcode</button>
        </div>
      </section>
      <form className="stack" onSubmit={submit}>
        <Field label="Brand, product or barcode" hint="Type a product name, a brand, or the 8–14 digit barcode.">{(p) => <span className="input-wrap"><Icon name="search" size={20} /><input {...p} className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. Amul, Parle-G, 8901058852523" /></span>}</Field>
        <label className="check"><input type="checkbox" checked={worldwide} onChange={(e) => setWorldwide(e.target.checked)} /><span>Search the worldwide catalogue{worldwide && <span className="hint" style={{ display: 'block' }}>Worldwide listings don’t guarantee a product is sold in India.</span>}</span></label>
        <button className="btn secondary" type="submit" disabled={st.status === 'loading' || q.trim().length < 2}>{st.status === 'loading' ? 'Searching…' : 'Search'}</button>
      </form>
      {st.status === 'loading' && <Spinner label="Searching products…" />}
      {st.status === 'error' && <Notice kind="error"><b>{st.error}</b> Your search “{st.asked}” is kept. <div className="row" style={{ marginTop: 8 }}><button className="btn secondary sm" onClick={() => run(st.asked ?? q, 1, false)}>Try again</button><button className="btn secondary sm" onClick={() => onLabel({ startScan: true })}>Scan the label instead</button></div></Notice>}
      {st.status === 'done' && st.widened && st.items.length > 0 && <Notice kind="info">No India-listed products matched, so these are from the worldwide catalogue. Check that the product and pack match yours.</Notice>}
      {st.status === 'done' && st.items.length === 0 && (st.missingBarcode
        ? <Empty icon="scan" title="We don’t know this barcode yet" text={`No product with usable nutrition data was found for ${st.missingBarcode}. Scan its label once and it’ll be found by this barcode from then on.`} action={<button className="btn primary" onClick={() => onLabel({ startScan: true, barcode: st.missingBarcode })}><Icon name="scan" size={18} /> Scan the label</button>} />
        : <Empty icon="search" title="No matching products" text={`Nothing found for “${st.asked}”. Try the brand name alone, or scan the pack’s nutrition label.`} action={<button className="btn primary" onClick={() => onLabel({ startScan: true })} aria-label="Scan the nutrition label on the pack"><Icon name="scan" size={18} /> Scan label</button>} />)}
      <ul className="list">{st.items.map((f) => <FoodRow key={f.id} f={f} onClick={() => onPick(f)} />)}</ul>
      {st.more && st.status === 'done' && <button className="btn secondary" onClick={() => run(st.asked ?? q, st.page + 1, true, st.widened || worldwide)}>More products</button>}
      {st.items.some((f) => f.source === 'off') && <p className="tiny muted">Product data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a> contributors (ODbL) — community data; check it against the pack.</p>}
      {scanning && <BarcodeScanner onClose={() => setScanning(false)} onCode={(code) => { setScanning(false); setQ(code); void run(code, 1, false); }} />}
    </div>
  );
}

/** Live camera barcode scanning where the browser supports it (Chrome/Edge on Android, recent desktop Chrome). Falls back to typing. */
function BarcodeScanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null); const [err, setErr] = useState<string | null>(null); const [typed, setTyped] = useState('');
  const Detector = typeof window !== 'undefined' ? (window as any).BarcodeDetector : undefined;
  useEffect(() => {
    if (!Detector) { setErr('This browser can’t read barcodes from the camera. Type the digits printed under the barcode instead.'); return; }
    let stream: MediaStream | null = null; let raf = 0; let live = true;
    (async () => {
      try {
        const det = new Detector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (!live || !video.current) return;
        video.current.srcObject = stream; await video.current.play();
        const tick = async () => {
          if (!live || !video.current) return;
          try { const codes = await det.detect(video.current); const c = codes.find((x: any) => /^\d{8,14}$/.test(x.rawValue)); if (c) { onCode(c.rawValue); return; } } catch { /* keep trying */ }
          raf = requestAnimationFrame(() => { void tick(); });
        };
        void tick();
      } catch (e) {
        setErr((e as Error).name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser settings, or type the barcode digits below.' : 'Couldn’t start the camera. Type the barcode digits below instead.');
      }
    })();
    return () => { live = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [Detector, onCode]);
  return (
    <Dialog title="Scan a barcode" description="Point your camera at the barcode on the pack." onClose={onClose}>
      {!err && <div className="frame" style={{ aspectRatio: '4 / 3', background: '#000' }}><video ref={video} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} aria-label="Camera preview" /><span className="corner c1" /><span className="corner c2" /><span className="corner c3" /><span className="corner c4" /></div>}
      {err && <Notice kind="info">{err}</Notice>}
      <form className="row nowrap" onSubmit={(e) => { e.preventDefault(); if (/^\d{8,14}$/.test(typed)) onCode(typed); }}>
        <label className="grow"><span className="sr-only">Barcode digits</span><input className="input" inputMode="numeric" placeholder="Or type the digits" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ''))} /></label>
        <button className="btn primary sm" disabled={!/^\d{8,14}$/.test(typed)}>Look up</button>
      </form>
    </Dialog>
  );
}

function MyFoods({ onPick, allowRecipes, onRecipes, onEdit }: { onPick: (f: FoodItem) => void; allowRecipes: boolean; onRecipes?: () => void; onEdit: (f: FoodItem) => void }) {
  const { state, deleteFood } = useNutri(); const [del, setDel] = useState<FoodItem | null>(null); const toast = useToast();
  const recipes = allowRecipes ? state.recipes.map(recipeAsFood) : [];
  if (!state.savedFoods.length && !recipes.length) return <Empty icon="pot" title="No saved foods or recipes yet" text="Foods you add from a label, and packaged products you log, are kept here for next time." action={onRecipes ? <button className="btn secondary" onClick={onRecipes}>Create a recipe</button> : undefined} />;
  return (
    <div className="stack-lg">
      <ul className="list">
        {state.savedFoods.map((f) => <FoodRow key={f.id} f={f} onClick={() => onPick(f)} end={f.source === 'label' ? <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost sm" onClick={() => onEdit(f)}><Icon name="edit" size={16} /> Edit</button><button className="btn ghost sm" onClick={() => setDel(f)}><Icon name="trash" size={16} /> Delete</button></div> : <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn ghost sm" onClick={() => setDel(f)}><Icon name="trash" size={16} /> Remove</button></div>} />)}
        {recipes.map((f) => <FoodRow key={f.id} f={f} onClick={() => onPick(f)} />)}
      </ul>
      {del && <ConfirmDialog title="Delete saved food?" body="Meals you already logged keep their original nutrition." confirmLabel="Delete food" onClose={() => setDel(null)} onConfirm={() => { deleteFood(del.id); setDel(null); toast.show('Food deleted'); }} />}
    </div>
  );
}
