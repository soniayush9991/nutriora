// SANDBOX ONLY — simulated stores and illustrative prices. No real merchant, product or price is implied.
// Real stores plug in later behind the same Store/Product shape (a "store adapter").
import type { Product, Store } from '../domain/agent';
import type { NutrientKey } from '../domain/nutrients';

export const SANDBOX_STORES: Store[] = [
  { id: 'mandi', name: 'Sabzi Mandi Co-op', kind: 'local', deliveryFee: 20, freeAbove: 300, slots: ['morning', 'evening'], etaMins: 45, mcc: '5411' },
  { id: 'organic', name: 'Green Leaf Organics', kind: 'organic', deliveryFee: 49, freeAbove: 999, slots: ['afternoon', 'evening'], etaMins: 90, mcc: '5499' },
  { id: 'super', name: 'DailyBasket Supermart', kind: 'general', deliveryFee: 30, freeAbove: 499, slots: ['morning', 'afternoon', 'evening'], etaMins: 60, mcc: '5411' },
];

type Cat = { id: string; name: string; size: string; price: number; tags: string[]; hi?: NutrientKey[]; produce?: boolean; stores?: string[] };
export const CATEGORIES: Cat[] = [
  { id: 'milk', name: 'Toned milk', size: '1 L', price: 58, tags: ['dairy', 'chilled'], hi: ['calcium', 'protein'] },
  { id: 'curd', name: 'Curd (dahi)', size: '400 g', price: 45, tags: ['dairy', 'chilled'], hi: ['calcium'] },
  { id: 'paneer', name: 'Fresh paneer', size: '200 g', price: 90, tags: ['dairy', 'chilled'], hi: ['protein', 'calcium'] },
  { id: 'eggs', name: 'Eggs', size: '6 pcs', price: 48, tags: ['egg', 'chilled'], hi: ['protein', 'b12', 'vitD'] },
  { id: 'ghee', name: 'Cow ghee', size: '500 ml', price: 330, tags: ['dairy'] },
  { id: 'atta', name: 'Whole wheat atta', size: '5 kg', price: 260, tags: ['gluten'], hi: ['fiber', 'iron'] },
  { id: 'rice', name: 'Basmati rice', size: '1 kg', price: 120, tags: [] },
  { id: 'toor', name: 'Toor dal', size: '1 kg', price: 165, tags: [], hi: ['protein', 'fiber', 'b9'] },
  { id: 'moong', name: 'Moong dal', size: '1 kg', price: 150, tags: [], hi: ['protein', 'fiber', 'iron'] },
  { id: 'chana', name: 'Kabuli chana', size: '1 kg', price: 140, tags: [], hi: ['protein', 'fiber', 'iron'] },
  { id: 'oats', name: 'Rolled oats', size: '1 kg', price: 190, tags: ['gluten'], hi: ['fiber', 'magnesium'] },
  { id: 'ragi', name: 'Ragi flour', size: '1 kg', price: 95, tags: [], hi: ['calcium', 'fiber', 'iron'] },
  { id: 'bread', name: 'Multigrain bread', size: '400 g', price: 55, tags: ['gluten'], stores: ['super', 'organic'] },
  { id: 'banana', name: 'Bananas', size: '1 dozen', price: 60, tags: [], hi: ['potassium'], produce: true },
  { id: 'apple', name: 'Apples', size: '1 kg', price: 180, tags: [], produce: true },
  { id: 'onion', name: 'Onions', size: '1 kg', price: 40, tags: ['root_veg'], produce: true },
  { id: 'potato', name: 'Potatoes', size: '1 kg', price: 35, tags: ['root_veg'], produce: true },
  { id: 'tomato', name: 'Tomatoes', size: '1 kg', price: 45, tags: [], hi: ['vitC'], produce: true },
  { id: 'spinach', name: 'Spinach (palak)', size: '250 g', price: 25, tags: [], hi: ['iron', 'vitK', 'b9'], produce: true },
  { id: 'peanut_oil', name: 'Groundnut oil', size: '1 L', price: 210, tags: ['seed_oil'] },
  { id: 'coconut_oil', name: 'Coconut oil', size: '500 ml', price: 180, tags: [] },
  { id: 'almonds', name: 'Almonds', size: '250 g', price: 260, tags: ['nuts'], hi: ['vitE', 'magnesium'] },
  { id: 'peanut_butter', name: 'Peanut butter', size: '350 g', price: 175, tags: ['nuts'], hi: ['protein'] },
  { id: 'soy_milk', name: 'Soy milk', size: '1 L', price: 120, tags: ['chilled'], hi: ['protein', 'calcium'], stores: ['super', 'organic'] },
  { id: 'tofu', name: 'Tofu', size: '200 g', price: 95, tags: ['chilled'], hi: ['protein', 'calcium', 'iron'], stores: ['super', 'organic'] },
  { id: 'soya_chunks', name: 'Soya chunks', size: '200 g', price: 55, tags: [], hi: ['protein', 'iron'] },
  { id: 'chicken', name: 'Chicken breast', size: '500 g', price: 240, tags: ['meat', 'chilled'], hi: ['protein', 'b3'], stores: ['super', 'mandi'] },
  { id: 'fish', name: 'Rohu fish', size: '500 g', price: 220, tags: ['fish', 'chilled'], hi: ['protein', 'vitD', 'b12'], stores: ['mandi'] },
  { id: 'honey', name: 'Honey', size: '250 g', price: 160, tags: ['honey'] },
  { id: 'sprouts', name: 'Moong sprouts', size: '200 g', price: 35, tags: ['chilled'], hi: ['protein', 'vitC', 'b9'], produce: true },
];
const STYLE: Record<string, { mult: number; produceFresh: number; fresh: number; carbon: number; brand: string; extra: string[] }> = {
  mandi: { mult: 0.9, produceFresh: 0.95, fresh: 0.78, carbon: 0.25, brand: 'Co-op farms', extra: ['local', 'plastic_free'] },
  organic: { mult: 1.35, produceFresh: 0.9, fresh: 0.88, carbon: 0.45, brand: 'Green Leaf', extra: ['organic'] },
  super: { mult: 1.0, produceFresh: 0.7, fresh: 0.82, carbon: 0.6, brand: 'DailyBasket', extra: [] },
};
const hash = (s: string) => { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Catalog for a given day. Stock varies by day (deterministic) so substitutions really happen. */
export function sandboxCatalog(day: string): Product[] {
  const out: Product[] = [];
  for (const c of CATEGORIES) for (const st of SANDBOX_STORES) {
    if (c.stores && !c.stores.includes(st.id)) continue;
    if (st.id === 'mandi' && ['ghee', 'peanut_butter', 'soy_milk', 'tofu', 'honey'].includes(c.id)) continue;
    const sty = STYLE[st.id]; const h = hash(`${c.id}:${st.id}`); const jitter = ((h % 11) - 5) / 100;
    const price = Math.max(10, Math.round(c.price * (sty.mult + jitter)));
    out.push({
      sku: `${st.id}:${c.id}`, store: st.id, category: c.id, name: c.name, brand: sty.brand, size: c.size,
      price, mrp: Math.round(price * 1.12), inStock: hash(`${c.id}:${st.id}:${day}`) % 9 !== 0,
      freshness: Math.round((c.produce ? sty.produceFresh : sty.fresh) * 100) / 100, carbonKg: Math.round((sty.carbon + (h % 7) / 20) * 100) / 100,
      tags: [...c.tags, ...sty.extra], highlights: c.hi ?? [],
    });
  }
  return out;
}
export const STARTER_STAPLES: { category: string; name: string; dailyUse: number }[] = [
  { category: 'milk', name: 'Milk', dailyUse: 0.5 }, { category: 'curd', name: 'Curd', dailyUse: 0.25 }, { category: 'eggs', name: 'Eggs', dailyUse: 0.34 },
  { category: 'atta', name: 'Atta', dailyUse: 0.04 }, { category: 'toor', name: 'Toor dal', dailyUse: 0.05 }, { category: 'rice', name: 'Rice', dailyUse: 0.1 },
  { category: 'banana', name: 'Bananas', dailyUse: 0.15 }, { category: 'tomato', name: 'Tomatoes', dailyUse: 0.12 }, { category: 'onion', name: 'Onions', dailyUse: 0.12 },
  { category: 'spinach', name: 'Spinach', dailyUse: 0.3 },
];
