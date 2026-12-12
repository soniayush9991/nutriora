import type { FoodCategory, FoodItem } from '../domain/types';

/** Loose phonetic key so "chapati/chapathi", "paneer/panir", "dal/daal" collide. */
export function phon(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, '')
    .replace(/ph/g, 'f').replace(/w/g, 'v').replace(/oo/g, 'u').replace(/ee/g, 'i').replace(/aa/g, 'a')
    .replace(/([a-z])h/g, '$1').replace(/z/g, 'j').replace(/y/g, 'i').replace(/([a-z0-9])\1+/g, '$1');
}
export interface Indexed { food: FoodItem; names: string[]; phon: string[] }
export const buildIndex = (foods: FoodItem[]): Indexed[] => foods.map((food) => {
  const names = [food.name, ...(food.aliases ?? []), ...(food.brand ? [food.brand] : [])].map((n) => n.toLowerCase());
  return { food, names, phon: names.map(phon) };
});
function score(q: string, qp: string, name: string, pn: string): number {
  if (name === q) return 100;
  if (name.startsWith(q)) return 90;
  if (name.split(/[\s/()-]+/).some((w) => w.startsWith(q))) return 80;
  if (name.includes(q)) return 60;
  if (pn.startsWith(qp)) return 70;
  if (pn.split(' ').some((w) => w.startsWith(qp))) return 55;
  if (pn.includes(qp)) return 45;
  return 0;
}
export function searchFoods(index: Indexed[], query: string, category: FoodCategory | 'all' = 'all', limit = 50): FoodItem[] {
  const pool = category === 'all' ? index : index.filter((i) => i.food.category === category);
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!tokens.length) return pool.slice(0, limit).map((i) => i.food);
  const out: { f: FoodItem; s: number }[] = [];
  for (const it of pool) {
    let total = 0;
    for (const t of tokens) {
      const tp = phon(t); let best = 0;
      for (let i = 0; i < it.names.length; i++) best = Math.max(best, score(t, tp, it.names[i], it.phon[i]) - (i === 0 ? 0 : 3));
      if (best <= 0) { total = 0; break; }
      total += best;
    }
    if (total > 0) out.push({ f: it.food, s: total / tokens.length + (it.food.source === 'indb' && !it.food.warning ? 2 : 0) }); // published data wins ties, except oil-inflated fried dishes
  }
  return out.sort((a, b) => b.s - a.s || a.f.name.length - b.f.name.length).slice(0, limit).map((x) => x.f);
}
