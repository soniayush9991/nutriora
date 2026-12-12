// Starter recipes ("Saved from Nutriora"), built from catalogue ingredients so nutrition is computed, not typed in.
import type { Recipe } from '../domain/types';
import { CATALOG_BY_ID } from './foods';

type Def = { id: string; name: string; emoji: string; photo?: string; blurb: string; portions: number; finishedWeight?: number; ing: [string, number][] };
const DEFS: Def[] = [
  { id: 'nutriora-quinoa-bowl', name: 'Quinoa Salad Bowl', emoji: '🥗', photo: '/images/tomato-salad.jpg', blurb: 'Quinoa, crunchy vegetables and a little olive oil.', portions: 1, ing: [['quinoa', 150], ['cucumber', 60], ['tomato', 60], ['capsicum', 40], ['sprouts-moong', 40], ['olive-oil', 5]] },
  { id: 'nutriora-paneer-bhurji', name: 'Paneer Bhurji', emoji: '🍳', blurb: 'Crumbled paneer with onion, tomato and capsicum.', portions: 1, ing: [['paneer', 100], ['onion', 40], ['tomato', 60], ['capsicum', 30], ['ghee', 5]] },
  { id: 'nutriora-veg-oats', name: 'Vegetable Oats', emoji: '🥣', photo: '/images/oat-bowl.jpg', blurb: 'Savoury oats with carrot and peas.', portions: 1, finishedWeight: 260, ing: [['oats', 40], ['carrot', 30], ['green-peas', 30], ['onion', 20], ['ghee', 3]] },
  { id: 'nutriora-moong-chilla', name: 'Moong Dal Chilla', emoji: '🥞', blurb: 'Soaked moong batter pancakes, two per portion.', portions: 1, ing: [['moong-raw', 60], ['onion', 20], ['tomato', 20], ['olive-oil', 5]] },
  { id: 'nutriora-poha-peanuts', name: 'Poha with Peanuts', emoji: '🍚', blurb: 'Kanda poha with peas and roasted peanuts.', portions: 1, finishedWeight: 190, ing: [['poha-dry', 60], ['peanuts', 12], ['onion', 30], ['green-peas', 20], ['olive-oil', 5]] },
  { id: 'nutriora-rajma-chawal', name: 'Rajma Chawal', emoji: '🍛', blurb: 'Rajma curry with steamed rice.', portions: 1, ing: [['rajma', 150], ['rice-white', 150]] },
  { id: 'nutriora-sprout-salad', name: 'Sprouts Chaat', emoji: '🥙', photo: '/images/bean-salad.jpg', blurb: 'Moong sprouts, cucumber, tomato and onion.', portions: 1, ing: [['sprouts-moong', 100], ['cucumber', 50], ['tomato', 40], ['onion', 20]] },
];
export interface CuratedRecipe extends Recipe { emoji: string; blurb: string; photo?: string }
export const CURATED: CuratedRecipe[] = DEFS.map((d) => ({
  id: d.id, name: d.name, emoji: d.emoji, photo: d.photo, blurb: d.blurb, portions: d.portions, finishedWeight: d.finishedWeight, createdAt: '', updatedAt: '',
  ingredients: d.ing.map(([id, amount]) => { const food = CATALOG_BY_ID.get(`cat:${id}`); if (!food) throw new Error(`Unknown ingredient ${id}`); return { food, amount }; }),
}));
export const recipeEmoji = (name: string) => { const n = name.toLowerCase(); return /dal|rajma|chole|curry|sabzi/.test(n) ? '🍛' : /salad|chaat/.test(n) ? '🥗' : /oat|porridge|khichdi/.test(n) ? '🥣' : /egg|bhurji/.test(n) ? '🍳' : /chilla|dosa|roti|paratha/.test(n) ? '🫓' : /rice|poha|pulao|biryani/.test(n) ? '🍚' : '🍲'; };
