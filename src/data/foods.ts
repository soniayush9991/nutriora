// Seed catalogue. DATA ONLY — no UI imports.
// Values are per 100 g (or 100 ml for liquids) and are APPROXIMATE reference values compiled
// in the style of IFCT / USDA FoodData Central; they are NOT an audited dataset.
// A nutrient that is omitted is UNKNOWN (never 0). Dishes flagged 'v' vary a lot by recipe.
// To expand: add rows, or generate rows from a CSV/JSON import and pass them to buildCatalog().

import type { FoodCategory, FoodItem, NutrientMap, Serving, Unit } from '../domain/types';
import { INDB_KEYS, INDB_ROWS, type IndbRow } from './indb';

export type Row = [
  id: string, name: string, aliases: string, category: FoodCategory,
  servings: string, // 'label:amount|label:amount' (first = default)
  per100: NutrientMap, variable?: 'v',
];

const LIQUID_IDS = new Set(['milk-whole', 'milk-toned', 'milk-skim', 'soy-milk', 'almond-milk', 'lassi-sweet', 'chaas', 'masala-chai', 'filter-coffee', 'rasam']);

export function buildCatalog(rows: Row[]): FoodItem[] {
  return rows.map(([id, name, aliases, category, servings, per100, v]) => {
    const unit: Unit = category === 'beverage' || LIQUID_IDS.has(id) ? 'ml' : 'g';
    const list = servings.split('|').map((s, i) => {
      const idx = s.lastIndexOf(':');
      return { id: `s${i}`, label: s.slice(0, idx), amount: Number(s.slice(idx + 1)) };
    });
    list.push({ id: 'unit', label: `1 ${unit}`, amount: 1 });
    return { id: `cat:${id}`, name, aliases: aliases ? aliases.split('|') : [], category, source: 'catalog' as const, unit, per100, servings: list, variable: v === 'v' };
  });
}

const I = 'indian' as const;
const INT = 'international' as const;

export const ROWS: Row[] = [
  // ---------------- INDIAN: breads, rice, breakfast ----------------
  ['roti', 'Roti / Chapati (whole wheat)', 'chapati|phulka|fulka|rotli|chapatti', I, '1 roti (40 g):40|1 small phulka (30 g):30',
    { kcal: 297, protein: 9.6, carbs: 52, fat: 5.8, fiber: 5, sugar: 1, sodium: 250, potassium: 250, calcium: 30, iron: 3.5, magnesium: 70, zinc: 2, b1: 0.35, b2: 0.1, b3: 3.5, b9: 30 }, 'v'],
  ['paratha', 'Plain Paratha', 'parantha|parotha|paratha plain', I, '1 paratha (60 g):60',
    { kcal: 326, protein: 7.5, carbs: 47, fat: 12, fiber: 3.5, sugar: 1.5, sodium: 330, potassium: 200, calcium: 25, iron: 2.8 }, 'v'],
  ['aloo-paratha', 'Aloo Paratha', 'potato paratha|alu paratha|aloo parantha', I, '1 paratha (90 g):90',
    { kcal: 250, protein: 5.5, carbs: 38, fat: 8.5, fiber: 3, sugar: 1.5, sodium: 320, potassium: 300, iron: 1.8 }, 'v'],
  ['puri', 'Puri', 'poori|poori bhaji', I, '1 puri (30 g):30',
    { kcal: 340, protein: 7, carbs: 45, fat: 15, fiber: 2.5, sodium: 280, iron: 2 }, 'v'],
  ['naan', 'Naan', 'nan|butter naan|tandoori naan', I, '1 naan (90 g):90',
    { kcal: 290, protein: 9, carbs: 50, fat: 5, fiber: 2, sugar: 4, sodium: 480, calcium: 70, iron: 2.5 }, 'v'],
  ['thepla', 'Thepla (methi)', 'methi thepla|gujarati thepla', I, '1 thepla (45 g):45',
    { kcal: 320, protein: 9, carbs: 45, fat: 11, fiber: 5, sodium: 350, iron: 3 }, 'v'],
  ['rice-white', 'Steamed Rice (white, cooked)', 'chawal|bhat|sadam|plain rice|boiled rice|anna', I, '1 katori (150 g):150|1 cup (160 g):160|1 plate (250 g):250',
    { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3, fiber: 0.4, sugar: 0, sodium: 1, potassium: 35, calcium: 10, iron: 0.2, magnesium: 12, zinc: 0.5, b1: 0.02, b3: 0.4, b9: 3 }],
  ['rice-brown', 'Brown Rice (cooked)', 'brown chawal', I, '1 katori (150 g):150|1 cup (195 g):195',
    { kcal: 123, protein: 2.7, carbs: 26, fat: 1, fiber: 1.8, sugar: 0.2, sodium: 4, potassium: 79, calcium: 3, iron: 0.6, magnesium: 44, zinc: 0.6, b1: 0.1, b3: 1.5, b6: 0.15 }],
  ['khichdi', 'Moong Dal Khichdi', 'khichadi|khichri|dal khichdi', I, '1 katori (200 g):200|1 bowl (300 g):300',
    { kcal: 110, protein: 4.2, carbs: 18, fat: 2.5, fiber: 2, sodium: 260, potassium: 150, iron: 1.1 }, 'v'],
  ['idli', 'Idli', 'idly|steamed rice cake|idli plain', I, '1 idli (40 g):40|2 idlis (80 g):80',
    { kcal: 130, protein: 4, carbs: 26, fat: 0.4, fiber: 1, sugar: 0.5, sodium: 200, potassium: 60, calcium: 15, iron: 0.7 }],
  ['dosa', 'Plain Dosa', 'dosai|dose|sada dosa', I, '1 dosa (80 g):80',
    { kcal: 168, protein: 3.9, carbs: 29, fat: 3.7, fiber: 1.2, sugar: 0.5, sodium: 280, potassium: 70, iron: 1 }, 'v'],
  ['masala-dosa', 'Masala Dosa', 'masala dose|potato dosa', I, '1 masala dosa (150 g):150',
    { kcal: 190, protein: 4, carbs: 28, fat: 7, fiber: 2, sugar: 1, sodium: 340, potassium: 220, iron: 1.2 }, 'v'],
  ['uttapam', 'Uttapam', 'uttappam|oothappam', I, '1 uttapam (110 g):110',
    { kcal: 150, protein: 4.5, carbs: 24, fat: 4, fiber: 1.5, sodium: 300, iron: 1 }, 'v'],
  ['medu-vada', 'Medu Vada', 'vada|uzhunnu vada|medhu vadai', I, '1 vada (60 g):60',
    { kcal: 250, protein: 8, carbs: 25, fat: 13, fiber: 3, sodium: 330, iron: 2 }, 'v'],
  ['upma', 'Upma', 'uppuma|rava upma|suji upma', I, '1 katori (150 g):150|1 bowl (250 g):250',
    { kcal: 120, protein: 3, carbs: 18, fat: 4, fiber: 1.5, sodium: 300, potassium: 90, iron: 0.9 }, 'v'],
  ['poha', 'Poha', 'pohe|aval|flattened rice|kanda poha|chivda poha', I, '1 plate (150 g):150|1 katori (100 g):100',
    { kcal: 130, protein: 2.6, carbs: 24, fat: 2.8, fiber: 1.4, sugar: 1, sodium: 250, potassium: 120, iron: 2.5 }, 'v'],
  ['dhokla', 'Dhokla', 'khaman dhokla|khaman', I, '1 piece (40 g):40|4 pieces (160 g):160',
    { kcal: 160, protein: 6, carbs: 25, fat: 4, fiber: 2, sugar: 3, sodium: 450, iron: 1.5 }, 'v'],
  ['besan-chilla', 'Besan Chilla', 'cheela|chilla|puda|pudla', I, '1 chilla (70 g):70',
    { kcal: 180, protein: 9, carbs: 20, fat: 7, fiber: 4, sodium: 250, iron: 2.2 }, 'v'],
  ['pav-bhaji', 'Pav Bhaji (bhaji only)', 'bhaji|pao bhaji', I, '1 katori bhaji (150 g):150',
    { kcal: 130, protein: 3, carbs: 16, fat: 6, fiber: 3, sugar: 4, sodium: 420, potassium: 300, vitC: 10 }, 'v'],
  ['pav', 'Pav (bread roll)', 'ladi pav|pao|bun', I, '1 pav (40 g):40',
    { kcal: 270, protein: 8, carbs: 50, fat: 3.5, fiber: 2.5, sugar: 5, sodium: 480 }],
  ['vada-pav', 'Vada Pav', 'wada pav|batata vada pav', I, '1 vada pav (140 g):140',
    { kcal: 210, protein: 5, carbs: 30, fat: 8, fiber: 2.5, sodium: 480 }, 'v'],
  ['samosa', 'Samosa (potato)', 'samosa aloo|singara', I, '1 samosa (60 g):60',
    { kcal: 262, protein: 4.5, carbs: 28, fat: 15, fiber: 2.5, sodium: 400, potassium: 250, iron: 1.4 }, 'v'],
  ['pakora', 'Vegetable Pakora', 'pakoda|bhajiya|bhajji|onion bhajia', I, '1 piece (25 g):25|1 plate (100 g):100',
    { kcal: 290, protein: 8, carbs: 28, fat: 16, fiber: 4, sodium: 420, iron: 2 }, 'v'],
  ['sprouts-moong', 'Moong Sprouts', 'sprouts|moong beans sprouted|ankurit moong', I, '1 katori (100 g):100',
    { kcal: 30, protein: 3, carbs: 6, fat: 0.2, fiber: 1.8, sugar: 4, sodium: 6, potassium: 150, calcium: 13, iron: 0.7, magnesium: 21, zinc: 0.4, vitC: 13, vitK: 33, b9: 61 }],

  // ---------------- INDIAN: dals & curries ----------------
  ['dal-tadka', 'Dal Tadka (toor dal)', 'daal|dal fry|arhar dal|toor dal cooked|tuvar dal|sambhar dal|varan', I, '1 katori (150 g):150|1 bowl (250 g):250',
    { kcal: 110, protein: 5.5, carbs: 14, fat: 3.5, fiber: 3, sugar: 1, sodium: 300, potassium: 280, calcium: 30, iron: 1.6, magnesium: 30, zinc: 0.8, b9: 70 }, 'v'],
  ['moong-dal', 'Moong Dal (cooked)', 'mung dal|green gram dal|yellow moong dal', I, '1 katori (150 g):150',
    { kcal: 105, protein: 7, carbs: 19, fat: 0.4, fiber: 7.6, sugar: 2, sodium: 2, potassium: 266, calcium: 27, iron: 1.4, magnesium: 48, zinc: 0.8, b1: 0.16, b9: 159 }],
  ['masoor-dal', 'Masoor Dal (cooked)', 'red lentils|lal dal|masur dal', I, '1 katori (150 g):150',
    { kcal: 116, protein: 9, carbs: 20, fat: 0.4, fiber: 8, sugar: 1.8, sodium: 2, potassium: 369, calcium: 19, iron: 3.3, magnesium: 36, zinc: 1.3, b1: 0.17, b9: 181 }],
  ['rajma', 'Rajma Curry', 'rajma masala|kidney bean curry|rajmah', I, '1 katori (150 g):150',
    { kcal: 120, protein: 5.5, carbs: 16, fat: 3.5, fiber: 4.5, sugar: 1.5, sodium: 280, potassium: 330, calcium: 30, iron: 1.8, magnesium: 35, zinc: 0.9, b9: 60 }, 'v'],
  ['chole', 'Chole / Chana Masala', 'chana masala|chickpea curry|chhole|kabuli chana curry', I, '1 katori (150 g):150',
    { kcal: 150, protein: 6.5, carbs: 20, fat: 5, fiber: 5.5, sugar: 3, sodium: 320, potassium: 300, calcium: 45, iron: 2.2, magnesium: 40, zinc: 1.2, b9: 80 }, 'v'],
  ['sambar', 'Sambar', 'sambhar|sambar curry', I, '1 katori (150 g):150|1 bowl (250 g):250',
    { kcal: 55, protein: 2.7, carbs: 8, fat: 1.5, fiber: 2, sugar: 2, sodium: 330, potassium: 220, calcium: 25, iron: 1, vitC: 4 }, 'v'],
  ['rasam', 'Rasam', 'charu|saaru|pepper water', I, '1 katori (150 g):150',
    { kcal: 30, protein: 1, carbs: 5, fat: 0.8, fiber: 0.8, sodium: 280, potassium: 120, vitC: 5 }, 'v'],
  ['kadhi', 'Kadhi (yogurt-besan)', 'karhi|punjabi kadhi|gujarati kadhi', I, '1 katori (150 g):150',
    { kcal: 90, protein: 3.5, carbs: 8, fat: 5, fiber: 0.8, sodium: 300, calcium: 60 }, 'v'],
  ['palak-paneer', 'Palak Paneer', 'spinach paneer|saag paneer', I, '1 katori (150 g):150',
    { kcal: 160, protein: 8, carbs: 6, fat: 12, fiber: 2, sugar: 2, sodium: 350, potassium: 350, calcium: 180, iron: 2, vitA: 280, vitC: 8, vitK: 150 }, 'v'],
  ['paneer-butter-masala', 'Paneer Butter Masala', 'paneer makhani|shahi paneer|paneer masala', I, '1 katori (150 g):150',
    { kcal: 190, protein: 7, carbs: 8, fat: 15, fiber: 1, sugar: 4, sodium: 400, calcium: 150 }, 'v'],
  ['aloo-gobi', 'Aloo Gobi', 'potato cauliflower sabzi|alu gobhi', I, '1 katori (150 g):150',
    { kcal: 85, protein: 2.5, carbs: 10, fat: 4, fiber: 2.5, sodium: 280, potassium: 320, vitC: 25 }, 'v'],
  ['bhindi-masala', 'Bhindi Masala', 'okra sabzi|bhindi fry|lady finger curry', I, '1 katori (120 g):120',
    { kcal: 90, protein: 2, carbs: 8, fat: 5.5, fiber: 3.5, sodium: 250, potassium: 250, vitC: 12 }, 'v'],
  ['baingan-bharta', 'Baingan Bharta', 'brinjal bharta|eggplant bharta|vangyache bharit', I, '1 katori (130 g):130',
    { kcal: 90, protein: 2, carbs: 8, fat: 6, fiber: 3, sodium: 260, potassium: 260 }, 'v'],
  ['mixed-veg-curry', 'Mixed Vegetable Curry', 'mix veg|sabzi|sabji|subzi|veg curry', I, '1 katori (150 g):150',
    { kcal: 85, protein: 2.5, carbs: 9, fat: 4.5, fiber: 3, sodium: 280, potassium: 280, vitA: 120, vitC: 10 }, 'v'],
  ['chicken-curry', 'Chicken Curry', 'murgh curry|kozhi curry|chicken masala|kombdi rassa', I, '1 katori (150 g):150|1 piece with gravy (120 g):120',
    { kcal: 130, protein: 12, carbs: 4, fat: 7.5, fiber: 1, sodium: 330, potassium: 230, iron: 1, zinc: 1.2, b3: 4, b12: 0.3 }, 'v'],
  ['butter-chicken', 'Butter Chicken', 'murgh makhani|chicken makhani', I, '1 katori (150 g):150',
    { kcal: 150, protein: 11, carbs: 5, fat: 10, sugar: 3, sodium: 380, calcium: 40 }, 'v'],
  ['tandoori-chicken', 'Tandoori Chicken', 'chicken tikka|tandoori murgh', I, '1 piece (100 g):100|1 leg piece (150 g):150',
    { kcal: 150, protein: 22, carbs: 3, fat: 5.5, sodium: 420, potassium: 280, iron: 1, zinc: 1.5, b3: 6, b12: 0.4 }, 'v'],
  ['mutton-curry', 'Mutton Curry', 'gosht|lamb curry|mutton masala|rogan josh', I, '1 katori (150 g):150',
    { kcal: 190, protein: 16, carbs: 4, fat: 12, sodium: 350, iron: 1.8, zinc: 3.5, b12: 1.5 }, 'v'],
  ['fish-curry', 'Fish Curry', 'meen curry|machher jhol|fish masala', I, '1 katori (150 g):150',
    { kcal: 120, protein: 14, carbs: 3, fat: 6, sodium: 320, potassium: 300, iron: 0.8, b12: 1.5, vitD: 3 }, 'v'],
  ['egg-bhurji', 'Egg Bhurji', 'anda bhurji|egg burji|scrambled eggs masala', I, '1 serving (2 eggs, 120 g):120',
    { kcal: 150, protein: 10, carbs: 3, fat: 11, fiber: 0.5, sodium: 300, calcium: 55, iron: 1.5, vitD: 2, b12: 1 }, 'v'],
  ['chicken-biryani', 'Chicken Biryani', 'murgh biryani|hyderabadi biryani|biriyani', I, '1 plate (300 g):300|1 katori (150 g):150',
    { kcal: 165, protein: 8, carbs: 22, fat: 5, fiber: 0.8, sodium: 350, potassium: 150, iron: 1, zinc: 1 }, 'v'],
  ['veg-biryani', 'Vegetable Biryani', 'veg pulao|veg biriyani', I, '1 plate (300 g):300|1 katori (150 g):150',
    { kcal: 150, protein: 3.5, carbs: 24, fat: 4.5, fiber: 1.5, sodium: 320, potassium: 130, iron: 0.8 }, 'v'],
  ['jeera-rice', 'Jeera Rice', 'cumin rice|zeera rice', I, '1 katori (150 g):150',
    { kcal: 150, protein: 2.8, carbs: 28, fat: 3, fiber: 0.5, sodium: 200, iron: 0.4 }, 'v'],
  ['raita', 'Raita', 'boondi raita|cucumber raita|veg raita', I, '1 katori (100 g):100',
    { kcal: 55, protein: 3, carbs: 5, fat: 2.5, sugar: 4, sodium: 150, potassium: 150, calcium: 100 }, 'v'],

  // ---------------- INDIAN: sweets, drinks ----------------
  ['gulab-jamun', 'Gulab Jamun', 'gulabjamun', I, '1 piece (50 g):50',
    { kcal: 320, protein: 5, carbs: 50, fat: 11, sugar: 38, sodium: 60, calcium: 70 }, 'v'],
  ['jalebi', 'Jalebi', 'jilebi|imarti', I, '1 piece (30 g):30',
    { kcal: 380, protein: 2.5, carbs: 70, fat: 10, sugar: 45, sodium: 20 }, 'v'],
  ['kheer', 'Kheer', 'payasam|rice kheer|paramannam|payesh', I, '1 katori (120 g):120',
    { kcal: 130, protein: 3.5, carbs: 20, fat: 4, sugar: 14, sodium: 45, calcium: 100 }, 'v'],
  ['laddu-besan', 'Besan Laddu', 'ladoo|laddoo|boondi ladoo', I, '1 laddu (40 g):40',
    { kcal: 450, protein: 8, carbs: 55, fat: 22, sugar: 35, sodium: 20, iron: 2 }, 'v'],
  ['lassi-sweet', 'Sweet Lassi', 'lassi|mithi lassi', I, '1 glass (250 ml):250',
    { kcal: 75, protein: 3, carbs: 12, fat: 1.8, sugar: 11, sodium: 50, calcium: 100 }, 'v'],
  ['chaas', 'Buttermilk (Chaas)', 'chaas|mattha|majjige|takra|chhaachh|buttermilk', I, '1 glass (200 ml):200',
    { kcal: 40, protein: 3.3, carbs: 4.8, fat: 0.9, sugar: 4.8, sodium: 105, potassium: 140, calcium: 116, b12: 0.4 }, 'v'],
  ['masala-chai', 'Masala Chai (with milk & sugar)', 'chai|cutting chai|tea with milk|doodh chai', I, '1 cup (150 ml):150|1 cutting (80 ml):80',
    { kcal: 45, protein: 1.5, carbs: 7, fat: 1.5, sugar: 6.5, sodium: 20, potassium: 70, calcium: 50 }, 'v'],
  ['filter-coffee', 'Filter Coffee (milk & sugar)', 'kaapi|south indian coffee|coffee with milk', I, '1 cup (150 ml):150',
    { kcal: 50, protein: 1.8, carbs: 7, fat: 1.8, sugar: 6.5, sodium: 25, potassium: 100, calcium: 60 }, 'v'],

  // ---------------- GRAINS / FLOURS ----------------
  ['atta', 'Whole Wheat Flour (atta, raw)', 'gehu atta|wheat flour', 'grain', '1 tbsp (10 g):10|1 cup (120 g):120',
    { kcal: 340, protein: 12, carbs: 71, fat: 1.7, fiber: 11, sugar: 0.4, sodium: 2, potassium: 360, calcium: 34, iron: 4.9, magnesium: 120, zinc: 2.7, b1: 0.4, b2: 0.15, b3: 5, b9: 44 }],
  ['besan', 'Gram Flour (besan)', 'chickpea flour|chana flour', 'grain', '1 tbsp (8 g):8|1 cup (90 g):90',
    { kcal: 387, protein: 22, carbs: 58, fat: 6.7, fiber: 11, sugar: 11, sodium: 64, potassium: 846, calcium: 45, iron: 4.9, magnesium: 166, zinc: 2.8, b1: 0.49, b9: 437 }],
  ['ragi-flour', 'Ragi (Finger Millet) Flour', 'nachni|mandua|finger millet|ragi atta', 'grain', '1 tbsp (10 g):10|1 cup (120 g):120',
    { kcal: 328, protein: 7.3, carbs: 72, fat: 1.3, fiber: 11, sodium: 11, potassium: 408, calcium: 344, iron: 3.9, magnesium: 137, zinc: 2.3 }],
  ['bajra-flour', 'Bajra (Pearl Millet) Flour', 'bajri|pearl millet', 'grain', '1 cup (120 g):120',
    { kcal: 361, protein: 11.6, carbs: 67, fat: 5, fiber: 11.3, sodium: 10, potassium: 307, calcium: 42, iron: 8, magnesium: 137, zinc: 3.1 }],
  ['jowar-flour', 'Jowar (Sorghum) Flour', 'jowari|sorghum|jola', 'grain', '1 cup (120 g):120',
    { kcal: 349, protein: 10.4, carbs: 72, fat: 1.9, fiber: 9.7, sodium: 7, potassium: 250, calcium: 25, iron: 4.1, magnesium: 171, zinc: 1.6 }],
  ['semolina', 'Semolina (Rava / Sooji)', 'rava|suji|sooji', 'grain', '1 tbsp (12 g):12|1 cup (160 g):160',
    { kcal: 360, protein: 12.7, carbs: 73, fat: 1.1, fiber: 3.9, sodium: 1, potassium: 186, calcium: 16, iron: 1.2, magnesium: 47, zinc: 1 }],
  ['oats', 'Rolled Oats (dry)', 'oatmeal|oats raw|quaker oats', 'grain', '1/2 cup (40 g):40|1 tbsp (7 g):7',
    { kcal: 389, protein: 16.9, carbs: 66, fat: 6.9, fiber: 10.6, sugar: 1, sodium: 2, potassium: 429, calcium: 54, iron: 4.7, magnesium: 177, zinc: 4, b1: 0.76, b5: 1.1, b6: 0.12, b9: 56 }],
  ['quinoa', 'Quinoa (cooked)', '', 'grain', '1 cup (185 g):185',
    { kcal: 120, protein: 4.4, carbs: 21, fat: 1.9, fiber: 2.8, sugar: 0.9, sodium: 7, potassium: 172, calcium: 17, iron: 1.5, magnesium: 64, zinc: 1.1, b9: 42 }],
  ['poha-dry', 'Poha (dry flattened rice)', 'beaten rice|chiwda raw', 'grain', '1 cup (80 g):80',
    { kcal: 346, protein: 6.6, carbs: 77, fat: 1.2, fiber: 2, sodium: 10, iron: 20 }],

  // ---------------- PULSES & LEGUMES (raw) ----------------
  ['toor-dal-raw', 'Toor Dal (raw)', 'arhar|tuvar|pigeon pea', 'pulse', '1 katori (100 g):100|1 tbsp (15 g):15',
    { kcal: 343, protein: 22, carbs: 63, fat: 1.5, fiber: 15, sugar: 2, sodium: 17, potassium: 1392, calcium: 130, iron: 5.2, magnesium: 183, zinc: 2.8, b1: 0.64, b9: 456 }],
  ['moong-raw', 'Moong (whole green gram, raw)', 'mung|green gram|sabut moong', 'pulse', '1 katori (100 g):100',
    { kcal: 347, protein: 24, carbs: 63, fat: 1.2, fiber: 16, sugar: 6.6, sodium: 15, potassium: 1246, calcium: 132, iron: 6.7, magnesium: 189, zinc: 2.7, b1: 0.62, b9: 625 }],
  ['chana-raw', 'Kabuli Chana (raw chickpeas)', 'chickpeas|garbanzo|chole raw', 'pulse', '1 katori (100 g):100',
    { kcal: 364, protein: 19, carbs: 61, fat: 6, fiber: 17, sugar: 11, sodium: 24, potassium: 875, calcium: 105, iron: 6.2, magnesium: 115, zinc: 3.4, b1: 0.48, b9: 557 }],
  ['rajma-raw', 'Rajma (raw kidney beans)', 'kidney beans', 'pulse', '1 katori (100 g):100',
    { kcal: 333, protein: 24, carbs: 60, fat: 0.8, fiber: 25, sugar: 2.2, sodium: 24, potassium: 1406, calcium: 143, iron: 8.2, magnesium: 140, zinc: 2.8, b1: 0.53, b9: 394 }],
  ['soya-chunks', 'Soya Chunks (dry)', 'soy nuggets|meal maker|nutrela', 'pulse', '1 cup dry (50 g):50',
    { kcal: 345, protein: 52, carbs: 33, fat: 0.5, fiber: 13, sugar: 0, sodium: 20, potassium: 2000, calcium: 350, iron: 20, magnesium: 220 }],
  ['tofu', 'Tofu (firm)', 'soya paneer|bean curd', 'pulse', '100 g:100|1 slice (85 g):85',
    { kcal: 76, protein: 8, carbs: 1.9, fat: 4.8, fiber: 0.3, sugar: 0.6, sodium: 7, potassium: 121, calcium: 350, iron: 5.4, magnesium: 30, zinc: 0.8 }],

  // ---------------- NUTS & SEEDS ----------------
  ['almonds', 'Almonds', 'badam', 'nuts_seeds', '1 almond (1.2 g):1.2|10 almonds (12 g):12|1 handful (28 g):28',
    { kcal: 579, protein: 21, carbs: 22, fat: 50, fiber: 12.5, sugar: 4, sodium: 1, potassium: 733, calcium: 269, iron: 3.7, magnesium: 270, zinc: 3.1, vitE: 25, b2: 1.1, b3: 3.6, b9: 44 }],
  ['cashews', 'Cashews', 'kaju', 'nuts_seeds', '10 cashews (15 g):15|1 handful (28 g):28',
    { kcal: 553, protein: 18, carbs: 30, fat: 44, fiber: 3.3, sugar: 6, sodium: 12, potassium: 660, calcium: 37, iron: 6.7, magnesium: 292, zinc: 5.8, vitK: 34 }],
  ['walnuts', 'Walnuts', 'akhrot', 'nuts_seeds', '1 walnut half (4 g):4|1 handful (28 g):28',
    { kcal: 654, protein: 15, carbs: 14, fat: 65, fiber: 6.7, sugar: 2.6, sodium: 2, potassium: 441, calcium: 98, iron: 2.9, magnesium: 158, zinc: 3.1, vitE: 0.7, vitK: 2.7, b6: 0.54, b9: 98 }],
  ['pistachios', 'Pistachios', 'pista', 'nuts_seeds', '1 handful (28 g):28',
    { kcal: 562, protein: 20, carbs: 28, fat: 45, fiber: 10, sugar: 8, sodium: 1, potassium: 1025, calcium: 105, iron: 3.9, magnesium: 121, zinc: 2.2, b6: 1.7 }],
  ['peanuts', 'Peanuts (roasted)', 'moongphali|groundnut|mungfali|shengdana', 'nuts_seeds', '1 handful (30 g):30|1 tbsp (10 g):10',
    { kcal: 585, protein: 24, carbs: 21, fat: 50, fiber: 8, sugar: 4, sodium: 6, potassium: 705, calcium: 92, iron: 4.6, magnesium: 168, zinc: 3.3, vitE: 8.3, b3: 13.5, b9: 240 }],
  ['peanut-butter', 'Peanut Butter', 'pb|nut butter', 'nuts_seeds', '1 tbsp (16 g):16',
    { kcal: 588, protein: 25, carbs: 20, fat: 50, fiber: 6, sugar: 9, sodium: 430, potassium: 650, calcium: 49, iron: 1.9, magnesium: 154, zinc: 2.9, vitE: 9 }],
  ['chia-seeds', 'Chia Seeds', 'sabja|chia', 'nuts_seeds', '1 tbsp (12 g):12',
    { kcal: 486, protein: 17, carbs: 42, fat: 31, fiber: 34, sugar: 0, sodium: 16, potassium: 407, calcium: 631, iron: 7.7, magnesium: 335, zinc: 4.6 }],
  ['flax-seeds', 'Flax Seeds', 'alsi|alsi seeds|linseed|javas', 'nuts_seeds', '1 tbsp (10 g):10',
    { kcal: 534, protein: 18, carbs: 29, fat: 42, fiber: 27, sugar: 1.6, sodium: 30, potassium: 813, calcium: 255, iron: 5.7, magnesium: 392, zinc: 4.3, b1: 1.6 }],
  ['sesame-seeds', 'Sesame Seeds', 'til|gingelly', 'nuts_seeds', '1 tbsp (9 g):9',
    { kcal: 573, protein: 18, carbs: 23, fat: 50, fiber: 12, sugar: 0.3, sodium: 11, potassium: 468, calcium: 975, iron: 14.6, magnesium: 351, zinc: 7.8 }],
  ['pumpkin-seeds', 'Pumpkin Seeds', 'pepitas|kaddu ke beej', 'nuts_seeds', '1 tbsp (9 g):9|1 handful (28 g):28',
    { kcal: 559, protein: 30, carbs: 11, fat: 49, fiber: 6, sugar: 1.4, sodium: 7, potassium: 809, calcium: 46, iron: 8.8, magnesium: 592, zinc: 7.8 }],

  // ---------------- FRUITS ----------------
  ['banana', 'Banana', 'kela|vazhaipazham', 'fruit', '1 medium (118 g):118|1 small (80 g):80',
    { kcal: 89, protein: 1.1, carbs: 23, fat: 0.3, fiber: 2.6, sugar: 12, sodium: 1, potassium: 358, calcium: 5, iron: 0.3, magnesium: 27, zinc: 0.15, vitA: 3, vitC: 8.7, vitE: 0.1, vitK: 0.5, b1: 0.03, b2: 0.07, b3: 0.67, b5: 0.33, b6: 0.37, b9: 20 }],
  ['apple', 'Apple', 'seb|sev', 'fruit', '1 medium (180 g):180',
    { kcal: 52, protein: 0.3, carbs: 14, fat: 0.2, fiber: 2.4, sugar: 10, sodium: 1, potassium: 107, calcium: 6, iron: 0.1, magnesium: 5, zinc: 0.04, vitA: 3, vitC: 4.6, vitE: 0.2, vitK: 2.2, b1: 0.02, b2: 0.03, b3: 0.09, b5: 0.06, b6: 0.04, b9: 3 }],
  ['mango', 'Mango', 'aam|mamidi|mavinahannu', 'fruit', '1 medium (200 g):200|1 cup sliced (165 g):165',
    { kcal: 60, protein: 0.8, carbs: 15, fat: 0.4, fiber: 1.6, sugar: 14, sodium: 1, potassium: 168, calcium: 11, iron: 0.2, magnesium: 10, zinc: 0.09, vitA: 54, vitC: 36, vitE: 0.9, vitK: 4.2, b1: 0.03, b2: 0.04, b3: 0.67, b5: 0.2, b6: 0.12, b9: 43 }],
  ['orange', 'Orange', 'santra|narangi|mosambi|sweet lime', 'fruit', '1 medium (130 g):130',
    { kcal: 47, protein: 0.9, carbs: 12, fat: 0.1, fiber: 2.4, sugar: 9, sodium: 0, potassium: 181, calcium: 40, iron: 0.1, magnesium: 10, zinc: 0.07, vitA: 11, vitC: 53, vitE: 0.2, b1: 0.09, b2: 0.04, b3: 0.28, b5: 0.25, b6: 0.06, b9: 30 }],
  ['papaya', 'Papaya', 'papita|pappali', 'fruit', '1 cup cubes (140 g):140|1 katori (100 g):100',
    { kcal: 43, protein: 0.5, carbs: 11, fat: 0.3, fiber: 1.7, sugar: 8, sodium: 8, potassium: 182, calcium: 20, iron: 0.25, magnesium: 21, zinc: 0.08, vitA: 47, vitC: 61, vitE: 0.3, vitK: 2.6, b1: 0.02, b3: 0.36, b9: 37 }],
  ['guava', 'Guava', 'amrood|peru|jamphal|segappu koyya', 'fruit', '1 medium (100 g):100',
    { kcal: 68, protein: 2.6, carbs: 14, fat: 1, fiber: 5.4, sugar: 9, sodium: 2, potassium: 417, calcium: 18, iron: 0.3, magnesium: 22, zinc: 0.23, vitA: 31, vitC: 228, vitE: 0.7, vitK: 2.6, b3: 1.1, b6: 0.11, b9: 49 }],
  ['grapes', 'Grapes', 'angoor|draksha', 'fruit', '1 cup (150 g):150|10 grapes (50 g):50',
    { kcal: 69, protein: 0.7, carbs: 18, fat: 0.2, fiber: 0.9, sugar: 16, sodium: 2, potassium: 191, calcium: 10, iron: 0.4, magnesium: 7, vitC: 3.2, vitK: 14.6 }],
  ['watermelon', 'Watermelon', 'tarbooz|kalingad', 'fruit', '1 cup diced (150 g):150|1 slice (280 g):280',
    { kcal: 30, protein: 0.6, carbs: 7.6, fat: 0.2, fiber: 0.4, sugar: 6.2, sodium: 1, potassium: 112, calcium: 7, iron: 0.2, magnesium: 10, vitA: 28, vitC: 8.1 }],
  ['pomegranate', 'Pomegranate', 'anar|dalimb', 'fruit', '1 medium (280 g):280|1 katori seeds (100 g):100',
    { kcal: 83, protein: 1.7, carbs: 19, fat: 1.2, fiber: 4, sugar: 14, sodium: 3, potassium: 236, calcium: 10, iron: 0.3, magnesium: 12, vitC: 10, vitK: 16, b9: 38 }],
  ['pineapple', 'Pineapple', 'ananas', 'fruit', '1 cup chunks (165 g):165', { kcal: 50, protein: 0.5, carbs: 13, fat: 0.1, fiber: 1.4, sugar: 10, sodium: 1, potassium: 109, calcium: 13, iron: 0.3, magnesium: 12, vitC: 48 }],
  ['chikoo', 'Chikoo (Sapota)', 'sapota|chiku|sapodilla', 'fruit', '1 medium (100 g):100', { kcal: 83, protein: 0.4, carbs: 20, fat: 1.1, fiber: 5.3, sugar: 14, sodium: 12, potassium: 193, calcium: 21, iron: 0.8, vitC: 14.7 }],
  ['dates', 'Dates (Khajoor)', 'khajur|khajoor|medjool', 'fruit', '1 date (8 g):8|3 dates (24 g):24',
    { kcal: 282, protein: 2.5, carbs: 75, fat: 0.4, fiber: 8, sugar: 63, sodium: 2, potassium: 696, calcium: 39, iron: 1, magnesium: 54, zinc: 0.4, vitK: 2.7 }],
  ['avocado', 'Avocado', '', 'fruit', '1/2 avocado (100 g):100', { kcal: 160, protein: 2, carbs: 8.5, fat: 15, fiber: 6.7, sugar: 0.7, sodium: 7, potassium: 485, calcium: 12, iron: 0.6, magnesium: 29, zinc: 0.6, vitC: 10, vitE: 2.1, vitK: 21, b5: 1.4, b6: 0.26, b9: 81 }],
  ['coconut-water', 'Coconut Water', 'nariyal pani|tender coconut|elaneer', 'beverage', '1 glass (250 ml):250', { kcal: 19, protein: 0.7, carbs: 3.7, fat: 0.2, fiber: 1.1, sugar: 2.6, sodium: 105, potassium: 250, calcium: 24, magnesium: 25, vitC: 2.4 }],

  // ---------------- VEGETABLES ----------------
  ['potato-boiled', 'Potato (boiled)', 'aloo|alu|batata', 'vegetable', '1 medium (150 g):150', { kcal: 87, protein: 1.9, carbs: 20, fat: 0.1, fiber: 1.8, sugar: 0.9, sodium: 5, potassium: 379, calcium: 5, iron: 0.3, magnesium: 22, zinc: 0.3, vitC: 13, vitK: 2, b6: 0.27, b9: 9 }],
  ['sweet-potato', 'Sweet Potato (boiled)', 'shakarkandi|ratalu', 'vegetable', '1 medium (130 g):130', { kcal: 76, protein: 1.4, carbs: 18, fat: 0.1, fiber: 2.5, sugar: 5.7, sodium: 27, potassium: 230, calcium: 27, iron: 0.7, vitA: 961, vitC: 12.8, vitK: 2.3 }],
  ['onion', 'Onion', 'pyaz|kanda|vengayam|ulli', 'vegetable', '1 medium (110 g):110|1/2 cup chopped (80 g):80', { kcal: 40, protein: 1.1, carbs: 9.3, fat: 0.1, fiber: 1.7, sugar: 4.2, sodium: 4, potassium: 146, calcium: 23, iron: 0.2, magnesium: 10, vitC: 7.4, b6: 0.12, b9: 19 }],
  ['tomato', 'Tomato', 'tamatar|thakkali', 'vegetable', '1 medium (120 g):120', { kcal: 18, protein: 0.9, carbs: 3.9, fat: 0.2, fiber: 1.2, sugar: 2.6, sodium: 5, potassium: 237, calcium: 10, iron: 0.3, magnesium: 11, vitA: 42, vitC: 14, vitE: 0.5, vitK: 7.9, b9: 15 }],
  ['spinach', 'Spinach', 'palak|keerai', 'vegetable', '1 cup raw (30 g):30|1 katori cooked (100 g):100', { kcal: 23, protein: 2.9, carbs: 3.6, fat: 0.4, fiber: 2.2, sugar: 0.4, sodium: 79, potassium: 558, calcium: 99, iron: 2.7, magnesium: 79, zinc: 0.5, vitA: 469, vitC: 28, vitE: 2, vitK: 483, b2: 0.19, b6: 0.2, b9: 194 }],
  ['carrot', 'Carrot', 'gajar', 'vegetable', '1 medium (60 g):60', { kcal: 41, protein: 0.9, carbs: 10, fat: 0.2, fiber: 2.8, sugar: 4.7, sodium: 69, potassium: 320, calcium: 33, iron: 0.3, magnesium: 12, zinc: 0.24, vitA: 835, vitC: 5.9, vitE: 0.7, vitK: 13.2, b3: 0.98, b6: 0.14, b9: 19 }],
  ['cucumber', 'Cucumber', 'kheera|kakdi|vellarikai', 'vegetable', '1 medium (200 g):200|1/2 cup slices (50 g):50', { kcal: 15, protein: 0.7, carbs: 3.6, fat: 0.1, fiber: 0.5, sugar: 1.7, sodium: 2, potassium: 147, calcium: 16, iron: 0.3, magnesium: 13, vitC: 2.8, vitK: 16.4 }],
  ['cauliflower', 'Cauliflower (raw)', 'gobi|phool gobi|gobhi', 'vegetable', '1 cup (100 g):100', { kcal: 25, protein: 1.9, carbs: 5, fat: 0.3, fiber: 2, sugar: 1.9, sodium: 30, potassium: 299, calcium: 22, iron: 0.4, magnesium: 15, vitC: 48, vitK: 15.5, b9: 57 }],
  ['cabbage', 'Cabbage', 'patta gobi|band gobi|muttaikose', 'vegetable', '1 cup shredded (70 g):70', { kcal: 25, protein: 1.3, carbs: 5.8, fat: 0.1, fiber: 2.5, sugar: 3.2, sodium: 18, potassium: 170, calcium: 40, iron: 0.5, magnesium: 12, vitC: 36, vitK: 76, b9: 43 }],
  ['broccoli', 'Broccoli', '', 'vegetable', '1 cup (90 g):90', { kcal: 34, protein: 2.8, carbs: 6.6, fat: 0.4, fiber: 2.6, sugar: 1.7, sodium: 33, potassium: 316, calcium: 47, iron: 0.7, magnesium: 21, zinc: 0.4, vitA: 31, vitC: 89, vitE: 0.8, vitK: 102, b9: 63 }],
  ['okra', 'Okra (raw)', 'bhindi|lady finger|vendakkai', 'vegetable', '1 cup (100 g):100', { kcal: 33, protein: 1.9, carbs: 7.5, fat: 0.2, fiber: 3.2, sugar: 1.5, sodium: 7, potassium: 299, calcium: 82, iron: 0.6, magnesium: 57, vitA: 36, vitC: 23, vitK: 31, b9: 60 }],
  ['green-peas', 'Green Peas', 'matar|mattar|batani', 'vegetable', '1 katori (80 g):80', { kcal: 81, protein: 5.4, carbs: 14, fat: 0.4, fiber: 5.1, sugar: 5.7, sodium: 5, potassium: 244, calcium: 25, iron: 1.5, magnesium: 33, zinc: 1.2, vitA: 38, vitC: 40, vitK: 25, b1: 0.27, b9: 65 }],
  ['capsicum', 'Capsicum (green)', 'shimla mirch|bell pepper|donne menasinakayi', 'vegetable', '1 medium (120 g):120', { kcal: 20, protein: 0.9, carbs: 4.6, fat: 0.2, fiber: 1.7, sugar: 2.4, sodium: 3, potassium: 175, calcium: 10, iron: 0.3, magnesium: 10, vitA: 18, vitC: 80, vitK: 7.4 }],
  ['brinjal', 'Brinjal (Eggplant)', 'baingan|vangi|kathirikai|aubergine', 'vegetable', '1 medium (200 g):200', { kcal: 25, protein: 1, carbs: 5.9, fat: 0.2, fiber: 3, sugar: 3.5, sodium: 2, potassium: 229, calcium: 9, iron: 0.2, magnesium: 14, vitC: 2.2, vitK: 3.5 }],
  ['bottle-gourd', 'Bottle Gourd', 'lauki|dudhi|ghia|sorakkai', 'vegetable', '1 katori cooked (120 g):120', { kcal: 14, protein: 0.6, carbs: 3.4, fat: 0, fiber: 0.5, sugar: 2.5, sodium: 2, potassium: 150, calcium: 26, iron: 0.2, magnesium: 11, vitC: 10 }],
  ['beetroot', 'Beetroot', 'chukandar', 'vegetable', '1 medium (80 g):80', { kcal: 43, protein: 1.6, carbs: 10, fat: 0.2, fiber: 2.8, sugar: 6.8, sodium: 78, potassium: 325, calcium: 16, iron: 0.8, magnesium: 23, vitC: 4.9, b9: 109 }],
  ['mushroom', 'Mushrooms (button)', 'khumb|khumbi', 'vegetable', '1 cup (70 g):70', { kcal: 22, protein: 3.1, carbs: 3.3, fat: 0.3, fiber: 1, sugar: 2, sodium: 5, potassium: 318, calcium: 3, iron: 0.5, magnesium: 9, zinc: 0.5, vitD: 0.2, b2: 0.4, b3: 3.6, b5: 1.5, b9: 17 }],

  // ---------------- DAIRY & ALTERNATIVES ----------------
  ['milk-whole', 'Milk (full cream / buffalo)', 'doodh|dudh|paal|full fat milk', 'dairy', '1 glass (200 ml):200|1 cup (240 ml):240',
    { kcal: 97, protein: 3.7, carbs: 5, fat: 6.5, sugar: 5, sodium: 45, potassium: 150, calcium: 120, magnesium: 11, zinc: 0.5, vitA: 50, vitD: 0.1, b2: 0.17, b12: 0.4 }, 'v'],
  ['milk-toned', 'Milk (toned)', 'toned doodh|cow milk', 'dairy', '1 glass (200 ml):200|1 cup (240 ml):240',
    { kcal: 58, protein: 3.1, carbs: 4.8, fat: 3, sugar: 4.8, sodium: 44, potassium: 150, calcium: 120, magnesium: 11, zinc: 0.4, vitA: 30, vitD: 0.1, b2: 0.17, b12: 0.4 }, 'v'],
  ['milk-skim', 'Milk (skimmed)', 'double toned|fat free milk', 'dairy', '1 glass (200 ml):200', { kcal: 35, protein: 3.4, carbs: 5, fat: 0.1, sugar: 5, sodium: 42, potassium: 156, calcium: 122, magnesium: 11, vitA: 60, vitD: 1, b2: 0.14, b12: 0.5 }],
  ['curd', 'Curd / Dahi (plain)', 'dahi|yogurt|yoghurt|perugu|thayir|dahi plain', 'dairy', '1 katori (100 g):100|1 cup (245 g):245|1 tbsp (15 g):15',
    { kcal: 61, protein: 3.5, carbs: 4.7, fat: 3.3, sugar: 4.7, sodium: 46, potassium: 155, calcium: 121, magnesium: 12, zinc: 0.6, vitA: 27, b2: 0.14, b5: 0.6, b12: 0.4 }, 'v'],
  ['greek-yogurt', 'Greek Yogurt (plain)', 'hung curd|strained yogurt|greek dahi', 'dairy', '1 cup (170 g):170|1 katori (100 g):100', { kcal: 59, protein: 10, carbs: 3.6, fat: 0.4, sugar: 3.2, sodium: 36, potassium: 141, calcium: 110, magnesium: 11, zinc: 0.5, b12: 0.75 }],
  ['paneer', 'Paneer', 'cottage cheese|indian cottage cheese|panir', 'dairy', '1 cube (25 g):25|100 g:100|1 katori cubes (100 g):100',
    { kcal: 296, protein: 18, carbs: 3.5, fat: 23, sugar: 2.5, sodium: 25, potassium: 100, calcium: 480, iron: 0.5, magnesium: 20, zinc: 2.4, vitA: 150, b2: 0.3, b12: 0.8 }],
  ['ghee', 'Ghee', 'clarified butter|tup|neyyi', 'dairy', '1 tsp (5 g):5|1 tbsp (14 g):14', { kcal: 900, protein: 0, carbs: 0, fat: 100, sugar: 0, sodium: 2, vitA: 840, vitE: 2.8, vitK: 8.6 }],
  ['butter', 'Butter', 'makhan|amul butter', 'dairy', '1 tsp (5 g):5|1 tbsp (14 g):14', { kcal: 717, protein: 0.9, carbs: 0.1, fat: 81, sugar: 0.1, sodium: 640, potassium: 24, calcium: 24, vitA: 684, vitE: 2.3, vitK: 7 }],
  ['cheese-cheddar', 'Cheddar Cheese', 'cheese|amul cheese', 'dairy', '1 slice (20 g):20|1 cube (25 g):25', { kcal: 403, protein: 25, carbs: 1.3, fat: 33, sugar: 0.5, sodium: 621, potassium: 98, calcium: 721, iron: 0.7, magnesium: 28, zinc: 3.1, vitA: 265, vitK: 2.8, b2: 0.43, b12: 1.1 }],
  ['soy-milk', 'Soy Milk (unsweetened)', 'soya milk', 'dairy', '1 glass (250 ml):250', { kcal: 41, protein: 3.3, carbs: 2.5, fat: 2.2, fiber: 0.6, sugar: 0.6, sodium: 51, potassium: 118, calcium: 25, iron: 0.6, magnesium: 15, b2: 0.1 }],
  ['almond-milk', 'Almond Milk (unsweetened)', 'badam milk unsweetened', 'dairy', '1 glass (250 ml):250', { kcal: 15, protein: 0.6, carbs: 0.6, fat: 1.2, fiber: 0.2, sugar: 0, sodium: 72, potassium: 67, calcium: 184, vitE: 5 }],

  // ---------------- MEAT, POULTRY, SEAFOOD, EGGS ----------------
  ['egg-boiled', 'Egg (boiled)', 'anda|ande|muttai|hard boiled egg', 'meat_egg_fish', '1 large egg (50 g):50|2 eggs (100 g):100',
    { kcal: 155, protein: 13, carbs: 1.1, fat: 11, fiber: 0, sugar: 1.1, sodium: 124, potassium: 126, calcium: 50, iron: 1.2, magnesium: 10, zinc: 1.1, vitA: 160, vitD: 2.2, vitE: 1, vitK: 0.3, b1: 0.07, b2: 0.46, b3: 0.07, b5: 1.4, b6: 0.12, b7: 20, b9: 44, b12: 1.1 }],
  ['egg-omelette', 'Egg Omelette (1 egg, oil)', 'omelet|masala omelette|anda omelette', 'meat_egg_fish', '1 omelette (60 g):60', { kcal: 190, protein: 11, carbs: 1, fat: 15, sodium: 190, potassium: 130, calcium: 55, iron: 1.4, vitD: 1.9, b12: 1 }, 'v'],
  ['egg-white', 'Egg White', 'anda safedi', 'meat_egg_fish', '1 egg white (33 g):33', { kcal: 52, protein: 11, carbs: 0.7, fat: 0.2, sugar: 0.7, sodium: 166, potassium: 163, calcium: 7, iron: 0.1, magnesium: 11, b2: 0.44, b3: 0.1, b9: 4 }],
  ['chicken-breast', 'Chicken Breast (cooked)', 'murgh|grilled chicken|boiled chicken', 'meat_egg_fish', '1 breast (120 g):120|100 g:100', { kcal: 165, protein: 31, carbs: 0, fat: 3.6, sugar: 0, sodium: 74, potassium: 256, calcium: 15, iron: 1, magnesium: 29, zinc: 1, b3: 13.7, b5: 1, b6: 0.6, b12: 0.3 }],
  ['mutton', 'Mutton / Goat (cooked, lean)', 'bakra|lamb|goat meat', 'meat_egg_fish', '100 g:100|1 piece (40 g):40', { kcal: 143, protein: 27, carbs: 0, fat: 3, sodium: 86, potassium: 344, calcium: 17, iron: 3.7, magnesium: 22, zinc: 5, b3: 6, b12: 2.3 }],
  ['rohu', 'Rohu Fish (cooked)', 'rohu|rui|freshwater fish|meen', 'meat_egg_fish', '1 piece (100 g):100', { kcal: 97, protein: 17, carbs: 0, fat: 2.5, sodium: 60, potassium: 300, calcium: 650, iron: 1, magnesium: 30, b12: 2, vitD: 4 }, 'v'],
  ['salmon', 'Salmon (cooked)', '', 'meat_egg_fish', '1 fillet (150 g):150', { kcal: 206, protein: 22, carbs: 0, fat: 12, sodium: 61, potassium: 384, calcium: 12, iron: 0.3, magnesium: 30, zinc: 0.6, vitA: 50, vitD: 11, vitE: 3.5, b3: 8, b5: 1.7, b6: 0.8, b9: 26, b12: 3.2 }],
  ['prawns', 'Prawns / Shrimp (cooked)', 'jhinga|shrimp|chemmeen|kolambi', 'meat_egg_fish', '100 g:100|1 piece (10 g):10', { kcal: 99, protein: 24, carbs: 0.2, fat: 0.3, sodium: 111, potassium: 259, calcium: 70, iron: 0.5, magnesium: 35, zinc: 1.6, vitE: 1.4, b3: 2.6, b12: 1.1 }],
  ['tuna-canned', 'Tuna (canned in water)', 'tinned tuna', 'meat_egg_fish', '1 can drained (110 g):110', { kcal: 116, protein: 26, carbs: 0, fat: 0.8, sodium: 247, potassium: 237, calcium: 11, iron: 1.4, magnesium: 27, zinc: 0.8, vitD: 1.7, b3: 13, b12: 2.2 }],

  // ---------------- INTERNATIONAL ----------------
  ['bread-white', 'White Bread', 'bread slice|pav bread', INT, '1 slice (30 g):30|2 slices (60 g):60', { kcal: 265, protein: 9, carbs: 49, fat: 3.2, fiber: 2.7, sugar: 5, sodium: 491, potassium: 115, calcium: 144, iron: 3.6, magnesium: 23, zinc: 0.7, b1: 0.4, b2: 0.3, b3: 4.7, b9: 111 }],
  ['bread-brown', 'Whole Wheat / Brown Bread', 'multigrain bread|atta bread', INT, '1 slice (30 g):30|2 slices (60 g):60', { kcal: 252, protein: 12, carbs: 43, fat: 3.5, fiber: 7, sugar: 6, sodium: 450, potassium: 250, calcium: 100, iron: 2.5, magnesium: 80, zinc: 1.8, b1: 0.4, b3: 5 }],
  ['pasta-cooked', 'Pasta (cooked)', 'spaghetti|penne|macaroni', INT, '1 cup (140 g):140|1 plate (200 g):200', { kcal: 158, protein: 5.8, carbs: 31, fat: 0.9, fiber: 1.8, sugar: 0.6, sodium: 1, potassium: 44, calcium: 7, iron: 1.3, magnesium: 18, zinc: 0.5, b1: 0.1, b9: 7 }],
  ['pizza-margherita', 'Pizza (cheese / margherita)', 'pizza slice', INT, '1 slice (107 g):107', { kcal: 266, protein: 11, carbs: 33, fat: 10, fiber: 2.3, sugar: 3.6, sodium: 598, potassium: 172, calcium: 188, iron: 2.5, magnesium: 20, zinc: 1.2, vitA: 80, b12: 0.5 }, 'v'],
  ['burger-veg', 'Veg Burger', 'aloo tikki burger|veg burger', INT, '1 burger (150 g):150', { kcal: 240, protein: 7, carbs: 33, fat: 9, fiber: 3, sugar: 5, sodium: 520 }, 'v'],
  ['burger-chicken', 'Chicken Burger', 'chicken sandwich burger', INT, '1 burger (180 g):180', { kcal: 250, protein: 14, carbs: 26, fat: 10, fiber: 1.5, sugar: 4, sodium: 580, iron: 2 }, 'v'],
  ['fries', 'French Fries', 'chips|finger chips|potato fries', INT, '1 medium serving (115 g):115', { kcal: 312, protein: 3.4, carbs: 41, fat: 15, fiber: 3.8, sugar: 0.3, sodium: 210, potassium: 579, iron: 0.9, vitC: 4.7 }, 'v'],
  ['fried-rice', 'Veg Fried Rice', 'chinese fried rice|schezwan rice', INT, '1 plate (250 g):250|1 katori (150 g):150', { kcal: 163, protein: 3.8, carbs: 26, fat: 4.8, fiber: 1.2, sodium: 450, potassium: 100, iron: 0.9 }, 'v'],
  ['hakka-noodles', 'Hakka Noodles (veg)', 'chowmein|chow mein|noodles', INT, '1 plate (250 g):250', { kcal: 150, protein: 4, carbs: 24, fat: 4.5, fiber: 1.5, sodium: 480, iron: 1 }, 'v'],
  ['cornflakes', 'Corn Flakes', 'cereal|kelloggs|cornflakes', INT, '1 bowl (30 g):30', { kcal: 357, protein: 7.5, carbs: 84, fat: 0.4, fiber: 3.3, sugar: 8, sodium: 729, potassium: 100, calcium: 4, iron: 29, b1: 1.3, b2: 1.4, b3: 15, b6: 1.7, b9: 833, b12: 4.8, vitD: 10 }],
  ['sandwich-veg', 'Veg Sandwich (grilled)', 'vegetable sandwich|bombay sandwich', INT, '1 sandwich (150 g):150', { kcal: 210, protein: 6, carbs: 30, fat: 7.5, fiber: 3, sugar: 4, sodium: 520 }, 'v'],
  ['pancake', 'Pancakes', 'hotcakes', INT, '1 pancake (60 g):60', { kcal: 227, protein: 6.4, carbs: 28, fat: 10, fiber: 1.3, sugar: 6, sodium: 439, calcium: 130, iron: 1.5 }, 'v'],
  ['olive-oil', 'Olive Oil', 'oil|cooking oil|vegetable oil|tel', INT, '1 tsp (4.5 g):4.5|1 tbsp (13.5 g):13.5', { kcal: 884, protein: 0, carbs: 0, fat: 100, sodium: 2, vitE: 14, vitK: 60 }],
  ['sugar', 'Sugar (white)', 'chini|cheeni|shakkar', INT, '1 tsp (4 g):4|1 tbsp (12 g):12', { kcal: 387, protein: 0, carbs: 100, fat: 0, sugar: 100, sodium: 1 }],
  ['honey', 'Honey', 'shahad|madhu', INT, '1 tsp (7 g):7|1 tbsp (21 g):21', { kcal: 304, protein: 0.3, carbs: 82, fat: 0, sugar: 82, sodium: 4, potassium: 52, calcium: 6, iron: 0.4 }],
  ['dark-chocolate', 'Dark Chocolate (70%)', 'chocolate', INT, '1 square (10 g):10|1 bar (40 g):40', { kcal: 598, protein: 7.8, carbs: 46, fat: 43, fiber: 11, sugar: 24, sodium: 20, potassium: 715, calcium: 73, iron: 11.9, magnesium: 228, zinc: 3.3 }],
  ['ice-cream', 'Ice Cream (vanilla)', 'icecream|kulfi', INT, '1 scoop (66 g):66|1 cup (132 g):132', { kcal: 207, protein: 3.5, carbs: 24, fat: 11, sugar: 21, sodium: 80, potassium: 199, calcium: 128, vitA: 118, b2: 0.3, b12: 0.5 }, 'v'],

  // ---------------- PACKAGED / COMMON ----------------
  ['instant-noodles', 'Instant Noodles (dry, e.g. Maggi)', 'maggi|maggie|2 minute noodles|instant ramen', 'packaged', '1 pack (70 g):70', { kcal: 440, protein: 9, carbs: 62, fat: 17, fiber: 3, sugar: 3, sodium: 1700, iron: 3 }, 'v'],
  ['biscuit-marie', 'Marie Biscuit', 'tea biscuit|parle g|glucose biscuit', 'packaged', '1 biscuit (7 g):7|4 biscuits (28 g):28', { kcal: 440, protein: 7, carbs: 76, fat: 12, fiber: 2, sugar: 20, sodium: 400, iron: 2.5 }, 'v'],
  ['potato-chips', 'Potato Chips', 'wafers|crisps|lays', 'packaged', '1 small pack (28 g):28|1 large pack (50 g):50', { kcal: 536, protein: 7, carbs: 53, fat: 35, fiber: 4.4, sugar: 0.3, sodium: 525, potassium: 1275, iron: 1.5, vitC: 20 }, 'v'],
  ['namkeen', 'Bhujia / Namkeen mix', 'sev|bhujia|chivda|mixture', 'packaged', '1 handful (30 g):30', { kcal: 520, protein: 14, carbs: 45, fat: 32, fiber: 5, sodium: 900, iron: 3 }, 'v'],
  ['protein-powder', 'Whey Protein Powder', 'whey|protein shake powder', 'packaged', '1 scoop (30 g):30', { kcal: 400, protein: 80, carbs: 8, fat: 6, sugar: 5, sodium: 200, calcium: 400, potassium: 500 }, 'v'],
  ['cola', 'Cola / Soft Drink', 'coke|pepsi|soda|thums up|aerated drink', 'beverage', '1 can (330 ml):330|1 glass (250 ml):250', { kcal: 42, protein: 0, carbs: 10.6, fat: 0, sugar: 10.6, sodium: 4, potassium: 2 }],
  ['orange-juice', 'Orange Juice (packaged)', 'fruit juice|real juice|santra juice', 'beverage', '1 glass (200 ml):200', { kcal: 45, protein: 0.7, carbs: 10, fat: 0.2, fiber: 0.2, sugar: 8.4, sodium: 1, potassium: 200, calcium: 11, vitC: 50, b9: 30 }, 'v'],
  ['black-coffee', 'Black Coffee / Black Tea (no sugar)', 'americano|black tea|green tea', 'beverage', '1 cup (200 ml):200', { kcal: 1, protein: 0.1, carbs: 0, fat: 0, sodium: 2, potassium: 49, magnesium: 3, b2: 0.2, b3: 0.2 }],
];

const BOWLISH = new Set(['bowl', 'small bowl', 'soup bowl', 'big bowl', 'large bowl']);
const FRIED_NOTE = 'INDB assumes all the frying oil stays in the food, so calories and fat may be higher than what you actually ate.';
export function buildIndb(rows: IndbRow[]): FoodItem[] {
  return rows.map(([code, name, aliases, category, serving, fried, vals]) => {
    const per100: NutrientMap = {};
    INDB_KEYS.forEach((k, i) => { const v = vals[i]; if (v !== null && v !== undefined) per100[k] = v; });
    const servings: Serving[] = [];
    if (serving) servings.push({ id: 'indb', label: `1 ${serving[0]} (~${serving[1]} g)`, amount: serving[1] });
    if (!serving || BOWLISH.has(serving[0])) servings.push(category === 'beverage' ? { id: 'glass', label: '1 glass (200 g)', amount: 200 } : { id: 'katori', label: '1 katori (150 g)', amount: 150 });
    servings.push({ id: 'u100', label: '100 g', amount: 100 }, { id: 'unit', label: '1 g', amount: 1 });
    return { id: `indb:${code}`, name, aliases: aliases ? aliases.split('|') : [], category, source: 'indb' as const, unit: 'g' as const, per100, servings, variable: true, warning: fried ? FRIED_NOTE : undefined };
  });
}

/** Hand-compiled basics (raw ingredients, common foods) + the Indian Nutrient Databank's 1,014 recipes. */
export const BASICS: FoodItem[] = buildCatalog(ROWS);
export const INDB_FOODS: FoodItem[] = buildIndb(INDB_ROWS);
export const CATALOG: FoodItem[] = [...BASICS, ...INDB_FOODS];
export const CATALOG_BY_ID: Map<string, FoodItem> = new Map(CATALOG.map((f) => [f.id, f]));

export const CATEGORY_LABELS: Record<FoodCategory, string> = {
  indian: 'Indian dishes', grain: 'Grains & cereals', pulse: 'Pulses & legumes', vegetable: 'Vegetables', fruit: 'Fruits',
  dairy: 'Dairy & alternatives', meat_egg_fish: 'Meat, fish & eggs', nuts_seeds: 'Nuts & seeds', international: 'International',
  packaged: 'Snacks & packaged', beverage: 'Beverages',
};
