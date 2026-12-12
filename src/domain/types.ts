import type { NutrientKey } from './nutrients';

/** Partial on purpose: a missing key means UNKNOWN, never zero. */
export type NutrientMap = Partial<Record<NutrientKey, number>>;
export type Unit = 'g' | 'ml';

export type FoodCategory =
  | 'indian' | 'grain' | 'pulse' | 'vegetable' | 'fruit' | 'dairy'
  | 'meat_egg_fish' | 'nuts_seeds' | 'international' | 'packaged' | 'beverage';
export type FoodSource = 'catalog' | 'indb' | 'off' | 'label' | 'recipe';

export interface Serving { id: string; label: string; amount: number } // amount in g or ml

export interface FoodItem {
  id: string; // cat:… | off:<barcode> | label:<uuid> | recipe:<id>
  name: string;
  brand?: string;
  barcode?: string;
  category?: FoodCategory;
  aliases?: string[];
  source: FoodSource;
  unit: Unit;
  per100: NutrientMap; // per 100 g / 100 ml
  servings: Serving[]; // first is default
  variable?: boolean;
  warning?: string;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export const MEALS: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export type Provenance = 'manual' | 'photo' | 'voice' | 'recipe' | 'copied';

/** A diary entry. The nutrient snapshot is stored with the entry so history never changes when foods/recipes are edited. */
export interface FoodLog {
  id: string;
  date: string; // local YYYY-MM-DD
  meal: MealType;
  foodId: string;
  snapshot: { name: string; brand?: string; unit: Unit; source: FoodSource; per100: NutrientMap };
  servingLabel: string;
  servingAmount: number;
  quantity: number;
  amount: number; // total g/ml = servingAmount * quantity
  provenance: Provenance;
  createdAt: string; // ISO
}

export interface RecipeIngredient { food: FoodItem; amount: number }
export interface Recipe {
  id: string; name: string; ingredients: RecipeIngredient[]; portions: number;
  finishedWeight?: number; createdAt: string; updatedAt: string;
}

export type Sex = 'female' | 'male' | 'other';
export type Activity = 'seated' | 'light' | 'moderate' | 'active' | 'athlete';
export type Diet = 'vegetarian' | 'eggetarian' | 'non_vegetarian' | 'vegan' | 'jain';
export type Goal = 'maintain' | 'lose' | 'gain' | 'muscle' | 'custom';
export interface Profile {
  name?: string; age?: number; heightCm?: number; weightKg?: number;
  sex?: Sex; activity?: Activity; diet?: Diet; goal?: Goal;
  /** free-text description of what the person is aiming for, e.g. "lean, better endurance" */
  goalNote?: string;
  allergies?: string;
  /** self-reported conditions; only used to show "check with a clinician" guidance, never to tailor treatment */
  conditions?: string;
  mealsPerDay?: number; snacksPerDay?: number; routineNote?: string;
}
export type Targets = Record<NutrientKey, number>;
export interface TargetsEntry { from: string; targets: Targets } // effective from this date
