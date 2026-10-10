// Open Food Facts mapping. Pure functions (tested); network access goes through our server proxy.
import type { FoodItem, NutrientMap } from '../domain/types';

/** OFF reports vitamins/minerals in GRAMS per 100 g; convert to our units. */
const OFF_FIELDS: [keyof NutrientMap, string, number][] = [
  ['kcal', 'energy-kcal_100g', 1], ['protein', 'proteins_100g', 1], ['carbs', 'carbohydrates_100g', 1], ['fat', 'fat_100g', 1],
  ['fiber', 'fiber_100g', 1], ['sugar', 'sugars_100g', 1],
  ['sodium', 'sodium_100g', 1000], ['potassium', 'potassium_100g', 1000], ['calcium', 'calcium_100g', 1000], ['iron', 'iron_100g', 1000],
  ['magnesium', 'magnesium_100g', 1000], ['zinc', 'zinc_100g', 1000],
  ['vitA', 'vitamin-a_100g', 1e6], ['vitC', 'vitamin-c_100g', 1000], ['vitD', 'vitamin-d_100g', 1e6], ['vitE', 'vitamin-e_100g', 1000], ['vitK', 'vitamin-k_100g', 1e6],
  ['b1', 'vitamin-b1_100g', 1000], ['b2', 'vitamin-b2_100g', 1000], ['b3', 'vitamin-pp_100g', 1000], ['b5', 'pantothenic-acid_100g', 1000],
  ['b6', 'vitamin-b6_100g', 1000], ['b7', 'biotin_100g', 1e6], ['b9', 'vitamin-b9_100g', 1e6], ['b12', 'vitamin-b12_100g', 1e6],
];
const round = (v: number) => Math.round(v * 1000) / 1000;

export function mapOffNutriments(nu: Record<string, unknown> | undefined): NutrientMap {
  const out: NutrientMap = {};
  if (!nu) return out;
  for (const [key, field, mult] of OFF_FIELDS) {
    const raw = nu[field];
    const v = typeof raw === 'string' ? Number(raw) : raw;
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) out[key] = round(v * mult);
  }
  if (out.kcal === undefined) { // kJ-only labels
    const kj = Number(nu['energy-kj_100g'] ?? nu['energy_100g']);
    if (Number.isFinite(kj) && kj > 0) out.kcal = round(kj / 4.184);
  }
  if (out.sodium === undefined) { // salt (g) → sodium (mg): salt / 2.5
    const salt = Number(nu['salt_100g']);
    if (nu['salt_100g'] !== undefined && Number.isFinite(salt) && salt >= 0) out.sodium = round((salt / 2.5) * 1000);
  }
  return out;
}

export interface OffProduct { code?: string; product_name?: string; product_name_en?: string; brands?: string; serving_quantity?: string | number; serving_size?: string; quantity?: string; nutriments?: Record<string, unknown> }

export function mapOffProduct(p: OffProduct): FoodItem | null {
  const name = (p.product_name || p.product_name_en || '').trim();
  const code = String(p.code ?? '').trim();
  if (!name || !code) return null;
  const per100 = mapOffNutriments(p.nutriments);
  if (Object.keys(per100).length === 0) return null;
  const qty = `${p.quantity ?? ''} ${p.serving_size ?? ''}`.toLowerCase();
  const unit = /\b\d+(\.\d+)?\s*(ml|cl|l)\b/.test(qty) && !/\bg\b/.test(qty) ? 'ml' : 'g';
  const servings = [{ id: 'u100', label: `100 ${unit}`, amount: 100 }];
  const sq = Number(p.serving_quantity);
  if (Number.isFinite(sq) && sq > 0 && sq <= 2000) servings.unshift({ id: 'prod', label: `1 serving${p.serving_size ? ` (${p.serving_size})` : ` (${sq} ${unit})`}`, amount: sq });
  servings.push({ id: 'unit', label: `1 ${unit}`, amount: 1 });
  return {
    id: `off:${code}`, name, brand: p.brands?.split(',')[0]?.trim() || undefined, barcode: code, source: 'off', unit, per100, servings,
    warning: 'Community-contributed product data (Open Food Facts) — check it against the pack.',
  };
}
