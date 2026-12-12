// Wellness records + shared validators (used by the server AND the in-memory demo store).
import { NUTRIENT, NUTRIENT_KEYS, type NutrientKey } from './nutrients';
import { isValidDateKey } from './calc';

type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim().length > 0 && v.length <= max ? v.trim() : null);
const optText = (v: unknown, max: number): string | undefined | null => (v === undefined || v === null || v === '' ? undefined : typeof v === 'string' && v.length <= max ? v.trim() : null);
const optNum = (v: unknown): number | undefined | null => (v === undefined || v === null || v === '' ? undefined : typeof v === 'number' && Number.isFinite(v) ? v : null);

// ── activity ──
export const ACTIVITY_TYPES = [
  { id: 'walk', label: 'Walk', met: 3.5 }, { id: 'run', label: 'Run / jog', met: 9.8 }, { id: 'cycle', label: 'Cycling', met: 7.5 },
  { id: 'yoga', label: 'Yoga', met: 2.5 }, { id: 'strength', label: 'Strength training', met: 5 }, { id: 'swim', label: 'Swimming', met: 7 },
  { id: 'sport', label: 'Sport / games', met: 7 }, { id: 'other', label: 'Other', met: 4 },
] as const;
export interface ActivityRecord { id: string; date: string; name: string; type: string; minutes: number; kcal: number; source: 'manual' | 'sample'; sampleFrom?: 'Strava' | 'Nike' }
/** Rough MET estimate: kcal = MET × kg × hours. Shown as an estimate the user can edit. */
export function estimateBurn(type: string, minutes: number, weightKg: number): number {
  const met = ACTIVITY_TYPES.find((t) => t.id === type)?.met ?? 4;
  return Math.round(met * weightKg * (minutes / 60));
}
export function validateActivity(v: any): Result<Omit<ActivityRecord, 'id'>> {
  if (!v || !isValidDateKey(v.date)) return fail('Choose a valid date.');
  const name = text(v.name, 80); if (!name) return fail('Enter an activity name (up to 80 characters).');
  if (!ACTIVITY_TYPES.some((t) => t.id === v.type)) return fail('Choose an activity type.');
  if (typeof v.minutes !== 'number' || !Number.isFinite(v.minutes) || v.minutes < 1 || v.minutes > 1440) return fail('Duration must be between 1 and 1,440 minutes.');
  if (typeof v.kcal !== 'number' || !Number.isFinite(v.kcal) || v.kcal < 0 || v.kcal > 10000) return fail('Calories burned must be between 0 and 10,000.');
  const source = v.source === 'sample' ? 'sample' : 'manual';
  const sampleFrom = source === 'sample' && (v.sampleFrom === 'Strava' || v.sampleFrom === 'Nike') ? v.sampleFrom : undefined;
  return { ok: true, value: { date: v.date, name, type: v.type, minutes: Math.round(v.minutes), kcal: Math.round(v.kcal), source, sampleFrom } };
}

// ── additional dietary intake (kept OUT of diary totals) ──
export interface IntakeRecord { id: string; date: string; nutrient: NutrientKey; amount: number; unit: string; note?: string }
export function validateIntake(v: any): Result<Omit<IntakeRecord, 'id'>> {
  if (!v || !isValidDateKey(v.date)) return fail('Choose a valid date.');
  if (!NUTRIENT_KEYS.includes(v.nutrient)) return fail('Choose a nutrient.');
  if (typeof v.amount !== 'number' || !Number.isFinite(v.amount) || v.amount <= 0 || v.amount > 1e6) return fail('Enter an amount greater than 0.');
  const note = optText(v.note, 200); if (note === null) return fail('Note must be 200 characters or fewer.');
  return { ok: true, value: { date: v.date, nutrient: v.nutrient, amount: v.amount, unit: NUTRIENT[v.nutrient as NutrientKey].unit, note } };
}

// ── lab results (measured; never merged with intake) ──
export interface LabRecord { id: string; testName: string; value: number; unit: string; date: string; refLow?: number; refHigh?: number; note?: string }
export function validateLab(v: any): Result<Omit<LabRecord, 'id'>> {
  if (!v || !isValidDateKey(v.date)) return fail('Choose a valid test date.');
  const testName = text(v.testName, 80); if (!testName) return fail('Enter the test name.');
  const unit = text(v.unit, 20); if (!unit) return fail('Enter the unit exactly as printed on the report.');
  if (typeof v.value !== 'number' || !Number.isFinite(v.value)) return fail('Enter the measured result as a number.');
  const refLow = optNum(v.refLow), refHigh = optNum(v.refHigh);
  if (refLow === null || refHigh === null) return fail('Reference range values must be numbers.');
  if (refLow !== undefined && refHigh !== undefined && refLow > refHigh) return fail('Reference low must not exceed reference high.');
  const note = optText(v.note, 300); if (note === null) return fail('Note must be 300 characters or fewer.');
  return { ok: true, value: { testName, value: v.value, unit, date: v.date, refLow, refHigh, note } };
}

// ── diet plans ──
export interface PlanInput {
  diet: string; goal: string; allergies: string; conditions: string; lifestyle: string; includeContext: boolean;
  adultConfirmed: boolean; consent: boolean; context?: string;
}
export interface PlanItem { food: string; quantity: string; kcal?: number; protein?: number; carbs?: number; fat?: number }
export interface PlanMeal { meal: string; items: PlanItem[] }
export interface DietPlan { summary: string; meals: PlanMeal[]; totals: { kcal?: number; protein?: number; carbs?: number; fat?: number }; notes: string[]; clinicianReview: boolean }
export interface SavedPlan { id: string; createdAt: string; title: string; input: Omit<PlanInput, 'context'>; plan: DietPlan }

export function validatePlanInput(v: any): Result<PlanInput> {
  if (!v) return fail('Missing details.');
  if (v.adultConfirmed !== true) return fail('Please confirm you are 18 or older.');
  if (v.consent !== true) return fail('Please consent to sharing these details to generate a plan.');
  const f = (x: unknown, max: number) => (typeof x === 'string' && x.length <= max ? x.trim() : null);
  const diet = f(v.diet, 40), goal = f(v.goal, 60), allergies = f(v.allergies, 300), conditions = f(v.conditions, 500), lifestyle = f(v.lifestyle, 300), context = f(v.context ?? '', 800);
  if ([diet, goal, allergies, conditions, lifestyle, context].some((x) => x === null) || !diet || !goal) return fail('Some fields are missing or too long.');
  return { ok: true, value: { diet, goal, allergies: allergies!, conditions: conditions!, lifestyle: lifestyle!, includeContext: !!v.includeContext, adultConfirmed: true, consent: true, context: context! } };
}
export function parsePlan(raw: string): DietPlan | null {
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    const j = JSON.parse(raw.slice(a, b + 1));
    if (!Array.isArray(j.meals) || j.meals.length === 0) return null;
    const meals: PlanMeal[] = j.meals.map((m: any) => ({ meal: String(m.meal ?? 'Meal').slice(0, 40), items: (Array.isArray(m.items) ? m.items : []).map((i: any) => ({
      food: String(i.food ?? '').slice(0, 120), quantity: String(i.quantity ?? '').slice(0, 60),
      kcal: Number.isFinite(i.kcal) ? i.kcal : undefined, protein: Number.isFinite(i.protein) ? i.protein : undefined, carbs: Number.isFinite(i.carbs) ? i.carbs : undefined, fat: Number.isFinite(i.fat) ? i.fat : undefined,
    })).filter((i: PlanItem) => i.food) })).filter((m: PlanMeal) => m.items.length);
    if (!meals.length) return null;
    return { summary: String(j.summary ?? '').slice(0, 400), meals, totals: { kcal: Number(j.totals?.kcal) || undefined, protein: Number(j.totals?.protein) || undefined, carbs: Number(j.totals?.carbs) || undefined, fat: Number(j.totals?.fat) || undefined }, notes: (Array.isArray(j.notes) ? j.notes : []).map((n: unknown) => String(n).slice(0, 300)).slice(0, 8), clinicianReview: j.clinicianReview === true };
  } catch { return null; }
}
export const hasMedicalDisclosure = (conditions: string) => /\S/.test(conditions) && !/^(none|no|nil|n\/a|na|-)\.?$/i.test(conditions.trim());

/** Position of a lab value against the range PRINTED on the report. Purely factual; never a judgement or diagnosis. */
export function rangeStatus(r: Pick<LabRecord, 'value' | 'refLow' | 'refHigh'>): 'below' | 'within' | 'above' | null {
  if (r.refLow === undefined && r.refHigh === undefined) return null;
  if (r.refLow !== undefined && r.value < r.refLow) return 'below';
  if (r.refHigh !== undefined && r.value > r.refHigh) return 'above';
  return 'within';
}
