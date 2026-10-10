// Nutrient registry: single source of truth for keys, units, reference targets.
export type NutrientKey =
  | 'kcal' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sugar'
  | 'sodium' | 'potassium' | 'calcium' | 'iron' | 'magnesium' | 'zinc'
  | 'vitA' | 'vitC' | 'vitD' | 'vitE' | 'vitK'
  | 'b1' | 'b2' | 'b3' | 'b5' | 'b6' | 'b7' | 'b9' | 'b12';

export type NutrientGroup = 'energy' | 'macro' | 'mineral' | 'vitamin' | 'bvitamin';
export interface Nutrient {
  key: NutrientKey; name: string; short: string; unit: 'kcal' | 'g' | 'mg' | 'µg';
  group: NutrientGroup; defaultTarget: number;
  /** 'limit' nutrients are shown against an upper reference, with neutral wording. */
  kind: 'target' | 'limit';
}
const n = (key: NutrientKey, name: string, unit: Nutrient['unit'], group: NutrientGroup, defaultTarget: number, kind: Nutrient['kind'] = 'target', short = name): Nutrient =>
  ({ key, name, short, unit, group, defaultTarget, kind });

export const NUTRIENTS: Nutrient[] = [
  n('kcal', 'Calories', 'kcal', 'energy', 2000),
  n('protein', 'Protein', 'g', 'macro', 60),
  n('carbs', 'Carbs', 'g', 'macro', 260),
  n('fat', 'Fat', 'g', 'macro', 65),
  n('fiber', 'Fibre', 'g', 'macro', 30),
  n('sugar', 'Sugar', 'g', 'macro', 50, 'limit'),
  n('sodium', 'Sodium', 'mg', 'mineral', 2000, 'limit'),
  n('potassium', 'Potassium', 'mg', 'mineral', 3500),
  n('calcium', 'Calcium', 'mg', 'mineral', 1000),
  n('iron', 'Iron', 'mg', 'mineral', 18),
  n('magnesium', 'Magnesium', 'mg', 'mineral', 400),
  n('zinc', 'Zinc', 'mg', 'mineral', 11),
  n('vitA', 'Vitamin A', 'µg', 'vitamin', 900),
  n('vitC', 'Vitamin C', 'mg', 'vitamin', 90),
  n('vitD', 'Vitamin D', 'µg', 'vitamin', 15),
  n('vitE', 'Vitamin E', 'mg', 'vitamin', 15),
  n('vitK', 'Vitamin K', 'µg', 'vitamin', 120),
  n('b1', 'Vitamin B1 (thiamin)', 'mg', 'bvitamin', 1.2, 'target', 'B1'),
  n('b2', 'Vitamin B2 (riboflavin)', 'mg', 'bvitamin', 1.3, 'target', 'B2'),
  n('b3', 'Vitamin B3 (niacin)', 'mg', 'bvitamin', 16, 'target', 'B3'),
  n('b5', 'Vitamin B5 (pantothenic acid)', 'mg', 'bvitamin', 5, 'target', 'B5'),
  n('b6', 'Vitamin B6', 'mg', 'bvitamin', 1.3, 'target', 'B6'),
  n('b7', 'Vitamin B7 (biotin)', 'µg', 'bvitamin', 30, 'target', 'B7'),
  n('b9', 'Vitamin B9 (folate)', 'µg', 'bvitamin', 400, 'target', 'B9'),
  n('b12', 'Vitamin B12', 'µg', 'bvitamin', 2.4, 'target', 'B12'),
];
export const NUTRIENT_KEYS = NUTRIENTS.map((x) => x.key);
export const NUTRIENT = Object.fromEntries(NUTRIENTS.map((x) => [x.key, x])) as Record<NutrientKey, Nutrient>;
export const GROUP_LABELS: Record<NutrientGroup, string> = { energy: 'Energy', macro: 'Macros & related', mineral: 'Minerals', vitamin: 'Vitamins', bvitamin: 'B vitamins' };
/** Shown on Today. Fibre is a macro-related nutrient, not a micronutrient, so it sits in its own place. */
export const TODAY_MICROS: NutrientKey[] = ['iron', 'calcium', 'vitC', 'vitD', 'b12'];
export const MACRO_CARDS: NutrientKey[] = ['protein', 'carbs', 'fat', 'fiber'];
