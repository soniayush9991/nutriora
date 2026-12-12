import { describe, expect, it } from 'vitest';
import { CATALOG, CATALOG_BY_ID } from '../src/data/foods';
import { mapOffNutriments, mapOffProduct } from '../src/data/off';
import { buildIndex, searchFoods } from '../src/data/search';
import { addDays, computeRecipe, estimateGoals, isHomeRoute, isValidDateKey, makeLog, periodStats, pushTargets, recipeAsFood, referenceTargets, scale, summarizeDays, sumLogs, targetsOn, validateQuantity } from '../src/domain/calc';
import { NUTRIENT_KEYS } from '../src/domain/nutrients';
import { num } from '../src/domain/format';
import { rangeStatus } from '../src/domain/wellness';
import type { FoodItem, FoodLog, Recipe } from '../src/domain/types';

const roti = CATALOG_BY_ID.get('cat:roti')!;
const log = (date: string, food: FoodItem, amount: number, id = Math.random().toString()): FoodLog => ({
  ...makeLog(food, { date, meal: 'lunch', servingLabel: 'x', servingAmount: amount, quantity: 1, provenance: 'manual' }), id, createdAt: '',
});

describe('portion calculations', () => {
  it('scales per-100 values by amount', () => {
    const n = scale(roti.per100, 80);
    expect(n.kcal).toBeCloseTo(237.6, 1);
  });
  it('keeps unknown nutrients unknown and flags incomplete totals', () => {
    const t = sumLogs([log('2026-01-01', roti, 40)]);
    expect(scale(roti.per100, 40).vitD).toBeUndefined();
    expect(t.incomplete.vitD).toBe(1);
    expect(t.incomplete.kcal).toBe(0);
  });
  it('rejects invalid quantities', () => {
    for (const bad of [0, -1, NaN, Infinity, 1e6]) expect(validateQuantity(bad)).not.toBeNull();
    expect(validateQuantity(0.25)).toBeNull();
  });
  it('entries keep their snapshot when the source food changes', () => {
    const food: FoodItem = { ...roti, per100: { kcal: 100 } };
    const l = log('2026-01-01', food, 100);
    food.per100.kcal = 999;
    expect(sumLogs([l]).values.kcal).toBe(100);
  });
});

describe('recipes', () => {
  const dal = CATALOG_BY_ID.get('cat:moong-dal')!;
  const rice = CATALOG_BY_ID.get('cat:rice-white')!;
  const base: Pick<Recipe, 'ingredients' | 'portions' | 'finishedWeight'> = { ingredients: [{ food: dal, amount: 100 }, { food: rice, amount: 200 }], portions: 2 };
  it('sums ingredients, divides per portion and per 100 g of finished weight', () => {
    const c = computeRecipe({ ...base, finishedWeight: 600 });
    const total = dal.per100.kcal! + 2 * rice.per100.kcal!;
    expect(c.total.kcal).toBeCloseTo(total, 5);
    expect(c.perPortion.kcal).toBeCloseTo(total / 2, 5);
    expect(c.per100.kcal).toBeCloseTo((total / 600) * 100, 5);
  });
  it('defaults finished weight to ingredient weight; changing it keeps totals', () => {
    expect(computeRecipe(base).finishedWeight).toBe(300);
    expect(computeRecipe({ ...base, finishedWeight: 450 }).total.kcal).toBeCloseTo(computeRecipe(base).total.kcal!, 5);
  });
  it('leaves a nutrient unknown if any ingredient lacks it', () => {
    const noKcal: FoodItem = { ...rice, per100: { protein: 2 } };
    const c = computeRecipe({ ingredients: [{ food: dal, amount: 50 }, { food: noKcal, amount: 50 }], portions: 1 });
    expect(c.total.kcal).toBeUndefined();
    expect(c.unknown).toContain('kcal');
    expect(c.total.protein).toBeDefined();
  });
  it('recipe food offers portion and whole-recipe servings', () => {
    const f = recipeAsFood({ id: 'r1', name: 'Test', ...base, finishedWeight: 600, createdAt: '', updatedAt: '' });
    expect(f.servings[0].amount).toBe(300);
    expect(f.servings[1].amount).toBe(600);
  });
});

describe('Open Food Facts mapping', () => {
  it('converts grams → mg/µg and salt → sodium', () => {
    const n = mapOffNutriments({ 'energy-kcal_100g': 450, sodium_100g: 0.4, 'vitamin-c_100g': 0.01, 'vitamin-d_100g': 0.000005 });
    expect(n.sodium).toBe(400);
    expect(n.vitC).toBe(10);
    expect(n.vitD).toBe(5);
    expect(mapOffNutriments({ salt_100g: 1 }).sodium).toBe(400);
  });
  it('does not invent missing nutrients and skips products with no data', () => {
    const p = mapOffProduct({ code: '1', product_name: 'X', nutriments: { 'energy-kcal_100g': 100 } })!;
    expect(Object.keys(p.per100)).toEqual(['kcal']);
    expect(mapOffProduct({ code: '2', product_name: 'Y', nutriments: {} })).toBeNull();
  });
  it('detects liquids and product servings', () => {
    const p = mapOffProduct({ code: '3', product_name: 'Juice', quantity: '200 ml', serving_quantity: 200, nutriments: { 'energy-kcal_100g': 40 } })!;
    expect(p.unit).toBe('ml');
    expect(p.servings[0].amount).toBe(200);
  });
});

describe('catalogue + search', () => {
  it('has unique ids, valid nutrient keys, Atwater-consistent energy', () => {
    expect(new Set(CATALOG.map((f) => f.id)).size).toBe(CATALOG.length);
    for (const f of CATALOG) {
      for (const k of Object.keys(f.per100)) expect(NUTRIENT_KEYS).toContain(k);
      const { kcal = 0, protein = 0, carbs = 0, fat = 0 } = f.per100;
      if (kcal >= 20) expect(Math.abs(protein * 4 + carbs * 4 + fat * 9 - kcal) / kcal, f.id).toBeLessThan(0.35);
    }
  });
  const idx = buildIndex(CATALOG);
  it('includes INDB dishes with attribution-ready ids, aliases and honest unknowns', () => {
    const indb = CATALOG.filter((f) => f.source === 'indb');
    expect(indb.length).toBeGreaterThan(900);
    for (const f of indb) { expect(f.id).toMatch(/^indb:/); expect(f.per100.b12).toBeUndefined(); }
    expect(searchFoods(idx, 'dhuli urad')[0].source).toBe('indb'); // Hindi alias from the parentheses
    expect(indb.filter((f) => f.warning).length).toBeGreaterThan(30); // deep-fried dishes flagged
  });
  it('finds aliases and alternate spellings', () => {
    expect(searchFoods(idx, 'chapathi')[0].name).toMatch(/chapati|roti/i);
    expect(searchFoods(idx, 'chapathi')[0].source).toBe('indb'); // published data ranks first
    expect(searchFoods(idx, 'panir')[0].id).toBe('cat:paneer');
    expect(searchFoods(idx, 'kela')[0].id).toBe('cat:banana');
    expect(searchFoods(idx, '', 'fruit').every((f) => f.category === 'fruit')).toBe(true);
  });
});

describe('goals', () => {
  it('estimates for adults and is reproducible', () => {
    const r = estimateGoals({ age: 30, sex: 'male', heightCm: 175, weightKg: 70, activity: 'moderate', goal: 'maintain' });
    expect(r.ok && r.estimate.targets.kcal).toBeGreaterThan(2300);
  });
  it('refuses under-18s and incomplete profiles', () => {
    expect(estimateGoals({ age: 16, sex: 'male', heightCm: 170, weightKg: 60 }).ok).toBe(false);
    expect(estimateGoals({}).ok).toBe(false);
  });
  it('applies a calorie floor', () => {
    const r = estimateGoals({ age: 80, sex: 'female', heightCm: 140, weightKg: 35, activity: 'seated', goal: 'lose' });
    expect(r.ok && r.estimate.targets.kcal).toBe(1200);
  });
  it('keeps the target that applied on each past day', () => {
    const a = referenceTargets(); const b = { ...a, kcal: 1500 };
    let h = pushTargets([], a, '2026-03-10');
    h = pushTargets(h, b, '2026-03-10'); // same-day edit replaces
    expect(targetsOn(h, '2026-03-01').kcal).toBe(1500);
    h = pushTargets(h, { ...a, kcal: 1800 }, '2026-03-20');
    expect(targetsOn(h, '2026-03-15').kcal).toBe(1500);
    expect(targetsOn(h, '2026-03-25').kcal).toBe(1800);
  });
});

describe('lab range comparison', () => {
  it('compares only with the printed range and says nothing without one', () => {
    expect(rangeStatus({ value: 22, refLow: 30, refHigh: 100 })).toBe('below');
    expect(rangeStatus({ value: 50, refLow: 30, refHigh: 100 })).toBe('within');
    expect(rangeStatus({ value: 120, refLow: undefined, refHigh: 100 })).toBe('above');
    expect(rangeStatus({ value: 5, refLow: undefined, refHigh: undefined })).toBeNull();
  });
});

describe('dates and history', () => {
  it('validates real calendar dates', () => {
    expect(isValidDateKey('2026-02-28')).toBe(true);
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });
  it('averages logged days only and uses per-day targets', () => {
    const rice = CATALOG_BY_ID.get('cat:rice-white')!;
    const logs = [log('2026-03-01', rice, 1000), log('2026-03-03', rice, 1000)]; // 1300 kcal
    const h = pushTargets([], { ...referenceTargets(), kcal: 1300 }, '2026-03-01');
    const days = summarizeDays(['2026-03-01', '2026-03-02', '2026-03-03'], logs, h);
    const s = periodStats(days);
    expect(s.loggedDays).toBe(2);
    expect(s.avg.kcal).toBeCloseTo(1300, 0);
    expect(s.kcalMetDays).toBe(2);
  });
  it('does not call a nutrient "below target" when foods lack data for it', () => {
    const rice = CATALOG_BY_ID.get('cat:rice-white')!; // has no vitamin D data
    const logs = ['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04'].map((d) => log(d, rice, 200));
    const days = summarizeDays(['2026-03-01', '2026-03-02', '2026-03-03', '2026-03-04'], logs, []);
    const s = periodStats(days);
    expect(s.below).not.toContain('vitD'); expect(s.unjudged).toContain('vitD'); expect(s.incomplete).toContain('vitD');
    expect(s.below).toContain('protein'); // protein data is complete and clearly under target
  });
  it('matches the home route and formats Indian numbers', () => {
    expect(isHomeRoute('/')).toBe(true);
    expect(isHomeRoute('/diary')).toBe(false);
    expect(num(123456)).toBe('1,23,456');
    expect(num(undefined)).toBe('—');
  });
});
