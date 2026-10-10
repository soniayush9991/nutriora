import { NUTRIENT, type NutrientKey } from './nutrients';

const IN = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const IN1 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 });
const IN2 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** Indian digit grouping; more precision for small values. Unknown → "—". */
export function num(v: number | undefined | null): string {
  if (v === undefined || v === null || !Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 100) return IN.format(v);
  if (a >= 10) return IN1.format(v);
  return IN2.format(v);
}
export function nutrientText(k: NutrientKey, v: number | undefined): string {
  return v === undefined ? '—' : `${num(v)} ${NUTRIENT[k].unit}`;
}
export function longDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
export function shortDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
