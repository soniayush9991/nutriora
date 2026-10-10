import { NUTRIENTS, NUTRIENT_KEYS, type NutrientKey } from './nutrients';
import type { FoodItem, FoodLog, NutrientMap, Profile, Recipe, Targets, TargetsEntry } from './types';

// ───────── dates (local calendar days; never UTC-sliced) ─────────
export const toDateKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function parseDateKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
/** True only for real calendar dates ("2026-02-30" is rejected, not just badly formatted text). */
export function isValidDateKey(k: unknown): k is string {
  if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
  return toDateKey(parseDateKey(k)) === k;
}
export function addDays(k: string, n: number): string { const d = parseDateKey(k); d.setDate(d.getDate() + n); return toDateKey(d); }
export function dateRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}
export const todayKey = () => toDateKey(new Date());

// ───────── validation ─────────
export const MAX_QTY = 10000;
export function validateQuantity(q: unknown): string | null {
  if (typeof q !== 'number' || !Number.isFinite(q)) return 'Enter a number.';
  if (q <= 0) return 'Enter an amount greater than 0.';
  if (q > MAX_QTY) return `Enter an amount of ${MAX_QTY} or less.`;
  return null;
}

// ───────── scaling ─────────
/** Nutrients for `amount` g/ml of a food with per-100 values. Unknown stays absent. */
export function scale(per100: NutrientMap, amount: number): NutrientMap {
  const out: NutrientMap = {};
  for (const k of NUTRIENT_KEYS) { const v = per100[k]; if (v !== undefined) out[k] = (v * amount) / 100; }
  return out;
}
export const logNutrients = (l: FoodLog): NutrientMap => scale(l.snapshot.per100, l.amount);

export interface Totals {
  values: Record<NutrientKey, number>;
  /** Entries that had no data for this nutrient — the total is then a lower bound. */
  incomplete: Record<NutrientKey, number>;
}
export function emptyTotals(): Totals {
  const values = {} as Totals['values']; const incomplete = {} as Totals['incomplete'];
  for (const k of NUTRIENT_KEYS) { values[k] = 0; incomplete[k] = 0; }
  return { values, incomplete };
}
export function sumLogs(logs: FoodLog[]): Totals {
  const t = emptyTotals();
  for (const l of logs) {
    const n = logNutrients(l);
    for (const k of NUTRIENT_KEYS) { if (n[k] === undefined) t.incomplete[k]++; else t.values[k] += n[k]!; }
  }
  return t;
}
export const anyIncomplete = (t: Totals) => NUTRIENT_KEYS.some((k) => t.incomplete[k] > 0);

export function makeLog(food: FoodItem, o: { date: string; meal: FoodLog['meal']; servingLabel: string; servingAmount: number; quantity: number; provenance: FoodLog['provenance'] }): Omit<FoodLog, 'id' | 'createdAt'> {
  return {
    date: o.date, meal: o.meal, foodId: food.id,
    snapshot: { name: food.name, brand: food.brand, unit: food.unit, source: food.source, per100: { ...food.per100 } },
    servingLabel: o.servingLabel, servingAmount: o.servingAmount, quantity: o.quantity,
    amount: o.servingAmount * o.quantity, provenance: o.provenance,
  };
}

// ───────── recipes ─────────
export interface RecipeCalc {
  total: NutrientMap; // a nutrient is present only if EVERY ingredient has it
  unknown: NutrientKey[];
  ingredientWeight: number; // ml counted as g (1 ml ≈ 1 g fallback)
  finishedWeight: number;
  perPortion: NutrientMap;
  per100: NutrientMap;
}
export function computeRecipe(r: Pick<Recipe, 'ingredients' | 'portions' | 'finishedWeight'>): RecipeCalc {
  const total: NutrientMap = {}; const unknown: NutrientKey[] = [];
  const parts = r.ingredients.map((i) => scale(i.food.per100, i.amount));
  for (const k of NUTRIENT_KEYS) {
    if (parts.length && parts.every((p) => p[k] !== undefined)) total[k] = parts.reduce((s, p) => s + p[k]!, 0);
    else if (parts.length) unknown.push(k);
  }
  const ingredientWeight = r.ingredients.reduce((s, i) => s + i.amount, 0);
  const finishedWeight = r.finishedWeight && r.finishedWeight > 0 ? r.finishedWeight : ingredientWeight;
  const perPortion: NutrientMap = {}; const per100: NutrientMap = {};
  const portions = r.portions > 0 ? r.portions : 1;
  for (const k of NUTRIENT_KEYS) {
    const v = total[k]; if (v === undefined) continue;
    perPortion[k] = v / portions;
    if (finishedWeight > 0) per100[k] = (v / finishedWeight) * 100;
  }
  return { total, unknown, ingredientWeight, finishedWeight, perPortion, per100 };
}
export function recipeAsFood(r: Recipe): FoodItem {
  const c = computeRecipe(r);
  const portionWeight = c.finishedWeight / (r.portions > 0 ? r.portions : 1);
  return {
    id: `recipe:${r.id}`, name: r.name, source: 'recipe', unit: 'g', per100: c.per100,
    servings: [
      { id: 'portion', label: `1 portion (${Math.round(portionWeight)} g)`, amount: portionWeight },
      { id: 'whole', label: `Whole recipe (${Math.round(c.finishedWeight)} g)`, amount: c.finishedWeight },
      { id: 'unit', label: '1 g', amount: 1 },
    ],
  };
}

// ───────── goal estimation (estimate only; adults) ─────────
export const referenceTargets = (): Targets => Object.fromEntries(NUTRIENTS.map((x) => [x.key, x.defaultTarget])) as Targets;
const ACT = { seated: 1.2, light: 1.375, moderate: 1.55, active: 1.725, athlete: 1.9 } as const;
const GOAL_KCAL = { maintain: 0, custom: 0, lose: -400, gain: 300, muscle: 200 } as const;
const PROT_PER_KG = { maintain: 0.9, custom: 0.9, lose: 1.2, gain: 1.1, muscle: 1.6 } as const;
export const MIN_KCAL = 1200;
export const ADULT_AGE = 18;

export interface Estimate { targets: Targets; bmr: number; tdee: number; notes: string[] }
export function estimateGoals(p: Profile): { ok: true; estimate: Estimate } | { ok: false; reason: string } {
  if (!p.age || !p.heightCm || !p.weightKg || !p.sex) return { ok: false, reason: 'Add age, height, weight and sex to estimate goals.' };
  if (p.age < ADULT_AGE) return { ok: false, reason: 'Goal estimates are only offered for adults (18+). Please speak to a doctor or registered dietitian about intake for younger people.' };
  if (p.age > 120 || p.heightCm < 100 || p.heightCm > 250 || p.weightKg < 30 || p.weightKg > 350) return { ok: false, reason: 'Check your age, height and weight — one of them is outside the supported range.' };
  const notes: string[] = [];
  const sexConst = p.sex === 'male' ? 5 : p.sex === 'female' ? -161 : -78;
  if (p.sex === 'other') notes.push('For “Other”, the equation uses the midpoint between its male and female constants. This is a simplification — treat the result as a rough starting point.');
  const bmr = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + sexConst;
  const tdee = bmr * ACT[p.activity ?? 'light'];
  const goal = p.goal ?? 'maintain';
  let kcal = Math.round((tdee + GOAL_KCAL[goal]) / 10) * 10;
  if (kcal < MIN_KCAL) { kcal = MIN_KCAL; notes.push(`The estimate was raised to a ${MIN_KCAL} kcal floor. Very low intakes should only be followed with professional guidance.`); }
  const protein = Math.round(PROT_PER_KG[goal] * p.weightKg);
  const fat = Math.round((kcal * 0.28) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  const t = referenceTargets();
  Object.assign(t, { kcal, protein, fat, carbs, fiber: Math.round((kcal / 1000) * 14) });
  if (p.sex === 'male') Object.assign(t, { iron: 9, zinc: 11, magnesium: 420 });
  if (p.sex === 'female') Object.assign(t, { iron: p.age < 51 ? 18 : 9, zinc: 8, magnesium: 320 });
  notes.push('Mifflin–St Jeor estimate × activity factor, adjusted for your goal (−400 / +300 / +200 kcal). Micronutrients use general adult reference values. Not medical advice.');
  return { ok: true, estimate: { targets: t, bmr, tdee, notes } };
}

// ───────── target history (so past days keep the target that applied then) ─────────
export function targetsOn(history: TargetsEntry[], date: string): Targets {
  if (!history.length) return referenceTargets();
  let pick = history[0];
  for (const h of history) if (h.from <= date) pick = h;
  return { ...referenceTargets(), ...pick.targets };
}
export function pushTargets(history: TargetsEntry[], targets: Targets, today: string): TargetsEntry[] {
  // days before the first entry fall back to it (see targetsOn); same-day edits replace the entry
  return [...history.filter((h) => h.from !== today), { from: today, targets }].sort((a, b) => a.from.localeCompare(b.from));
}

// ───────── history aggregation ─────────
export interface DaySummary { date: string; totals: Totals; logged: boolean; targets: Targets; kcalMet: boolean }
export const calorieMet = (kcal: number, target: number) => target > 0 && kcal >= target * 0.9 && kcal <= target * 1.1;

export function summarizeDays(dates: string[], logs: FoodLog[], history: TargetsEntry[]): DaySummary[] {
  const by = new Map<string, FoodLog[]>();
  for (const l of logs) { const a = by.get(l.date); if (a) a.push(l); else by.set(l.date, [l]); }
  return dates.map((date) => {
    const dayLogs = by.get(date) ?? [];
    const totals = sumLogs(dayLogs);
    const targets = targetsOn(history, date);
    // active day = calories > 0 (unknown-calorie-only days still count as logged so they appear)
    const logged = totals.values.kcal > 0 || dayLogs.length > 0;
    return { date, totals, logged, targets, kcalMet: logged && calorieMet(totals.values.kcal, targets.kcal) };
  });
}
export interface PeriodStats {
  days: number; loggedDays: number; avg: Record<NutrientKey, number>; kcalMetDays: number;
  below: NutrientKey[]; above: NutrientKey[]; incomplete: NutrientKey[];
  /** nutrients with fewer than 3 days of complete data — not judged, because unknown is not zero */
  unjudged: NutrientKey[];
}
/** Averages cover logged days only so skipped days don't drag averages toward zero. */
export function periodStats(days: DaySummary[]): PeriodStats {
  const logged = days.filter((d) => d.logged);
  const n = logged.length;
  const avg = emptyTotals().values;
  if (n) for (const k of NUTRIENT_KEYS) avg[k] = logged.reduce((s, d) => s + d.totals.values[k], 0) / n;
  const below: NutrientKey[] = []; const above: NutrientKey[] = []; const incomplete: NutrientKey[] = []; const unjudged: NutrientKey[] = [];
  for (const k of NUTRIENT_KEYS) {
    if (logged.some((d) => d.totals.incomplete[k] > 0)) incomplete.push(k);
    if (k === 'kcal' || n < 3) continue;
    // patterns only look at days where EVERY logged food had data for this nutrient
    const full = logged.filter((d) => d.totals.incomplete[k] === 0);
    if (full.length < 3) { unjudged.push(k); continue; }
    const u = full.filter((d) => d.totals.values[k] < d.targets[k] * 0.7).length;
    const o = full.filter((d) => d.totals.values[k] > d.targets[k] * 1.1).length;
    if (u / full.length >= 0.7) below.push(k);
    if (o / full.length >= 0.7) above.push(k);
  }
  return { days: days.length, loggedDays: n, avg, kcalMetDays: logged.filter((d) => d.kcalMet).length, below, above, incomplete, unjudged };
}

// ───────── routing helper (tested) ─────────
export function isHomeRoute(path: string): boolean { return path === '' || path === '/' || path === '/today'; }
