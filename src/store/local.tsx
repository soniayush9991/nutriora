// Browser-backed nutrition data (diary, profile, targets, saved foods, recipes), isolated per account / demo scope.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { CATALOG } from '../data/foods';
import { buildIndex } from '../data/search';
import { pushTargets, referenceTargets, todayKey } from '../domain/calc';
import type { FoodItem, FoodLog, Profile, Recipe, Targets, TargetsEntry } from '../domain/types';

export interface LocalState { v: 1; profile: Profile; targetsHistory: TargetsEntry[]; logs: FoodLog[]; savedFoods: FoodItem[]; recipes: Recipe[]; favorites: string[]; settings: { reduceMotion?: boolean } }
const empty = (): LocalState => ({ v: 1, profile: {}, targetsHistory: [], logs: [], savedFoods: [], recipes: [], favorites: [], settings: {} });
const keyFor = (scope: string) => `nutriora:v1:${scope}`;

export function loadState(scope: string): { state: LocalState; unavailable: boolean } {
  try {
    const raw = localStorage.getItem(keyFor(scope));
    if (!raw) return { state: empty(), unavailable: false };
    const p = JSON.parse(raw) as LocalState;
    return { state: { ...empty(), ...p }, unavailable: false };
  } catch { return { state: empty(), unavailable: true }; }
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));

interface Ctx {
  state: LocalState; storageProblem: 'unavailable' | 'save-failed' | null;
  targets: Targets;
  index: ReturnType<typeof buildIndex>; allFoods: FoodItem[];
  addLogs: (l: Omit<FoodLog, 'id' | 'createdAt'>[]) => FoodLog[];
  updateLog: (id: string, patch: Partial<FoodLog>) => void;
  deleteLog: (id: string) => FoodLog | undefined;
  restoreLogs: (l: FoodLog[]) => void;
  setProfile: (p: Profile) => void;
  saveTargets: (t: Targets) => void;
  upsertFood: (f: FoodItem) => void;
  deleteFood: (id: string) => void;
  saveRecipe: (r: Omit<Recipe, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Recipe;
  deleteRecipe: (id: string) => void;
  toggleFavorite: (id: string) => void;
  setSettings: (s: LocalState['settings']) => void;
  eraseAll: () => void;
}
const NutriCtx = createContext<Ctx | null>(null);
const CATALOG_INDEX = buildIndex(CATALOG);

export function NutriProvider({ scope, children }: { scope: string; children: ReactNode }) {
  const initial = useMemo(() => loadState(scope), [scope]);
  const [state, setState] = useState<LocalState>(initial.state);
  const [problem, setProblem] = useState<Ctx['storageProblem']>(initial.unavailable ? 'unavailable' : null);

  useEffect(() => {
    try { localStorage.setItem(keyFor(scope), JSON.stringify(state)); if (problem === 'save-failed') setProblem(null); }
    catch { setProblem((p) => p ?? 'save-failed'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, scope]);

  const addLogs: Ctx['addLogs'] = useCallback((ls) => {
    const now = new Date().toISOString();
    const made = ls.map((l) => ({ ...l, id: uid(), createdAt: now }));
    setState((s) => ({ ...s, logs: [...s.logs, ...made] }));
    return made;
  }, []);
  const updateLog = useCallback((id: string, patch: Partial<FoodLog>) => setState((s) => ({ ...s, logs: s.logs.map((l) => (l.id === id ? { ...l, ...patch } : l)) })), []);
  const deleteLog = useCallback((id: string) => {
    let removed: FoodLog | undefined;
    setState((s) => { removed = s.logs.find((l) => l.id === id); return { ...s, logs: s.logs.filter((l) => l.id !== id) }; });
    return removed;
  }, []);
  const restoreLogs = useCallback((ls: FoodLog[]) => setState((s) => ({ ...s, logs: [...s.logs, ...ls] })), []);
  const setProfile = useCallback((profile: Profile) => setState((s) => ({ ...s, profile })), []);
  const saveTargets = useCallback((t: Targets) => setState((s) => ({ ...s, targetsHistory: pushTargets(s.targetsHistory, t, todayKey()) })), []);
  const upsertFood = useCallback((f: FoodItem) => setState((s) => ({ ...s, savedFoods: [...s.savedFoods.filter((x) => x.id !== f.id), f] })), []);
  const deleteFood = useCallback((id: string) => setState((s) => ({ ...s, savedFoods: s.savedFoods.filter((x) => x.id !== id) })), []);
  const saveRecipe: Ctx['saveRecipe'] = useCallback((r) => {
    const now = new Date().toISOString();
    const rec: Recipe = { ...r, id: r.id ?? uid(), createdAt: now, updatedAt: now };
    setState((s) => {
      const prev = s.recipes.find((x) => x.id === rec.id);
      return { ...s, recipes: [...s.recipes.filter((x) => x.id !== rec.id), { ...rec, createdAt: prev?.createdAt ?? now }] };
    });
    return rec;
  }, []);
  const deleteRecipe = useCallback((id: string) => setState((s) => ({ ...s, recipes: s.recipes.filter((r) => r.id !== id) })), []);
  const toggleFavorite = useCallback((id: string) => setState((s) => ({ ...s, favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id] })), []);
  const setSettings = useCallback((settings: LocalState['settings']) => setState((s) => ({ ...s, settings })), []);
  const eraseAll = useCallback(() => { try { localStorage.removeItem(keyFor(scope)); } catch { /* ignore */ } setState(empty()); }, [scope]);

  const targets = useMemo(() => {
    const h = state.targetsHistory; return h.length ? { ...referenceTargets(), ...h[h.length - 1].targets } : referenceTargets();
  }, [state.targetsHistory]);
  const allFoods = useMemo(() => CATALOG, []);
  const value = useMemo<Ctx>(() => ({ state, storageProblem: problem, targets, index: CATALOG_INDEX, allFoods, addLogs, updateLog, deleteLog, restoreLogs, setProfile, saveTargets, upsertFood, deleteFood, saveRecipe, deleteRecipe, toggleFavorite, setSettings, eraseAll }),
    [state, problem, targets, allFoods, addLogs, updateLog, deleteLog, restoreLogs, setProfile, saveTargets, upsertFood, deleteFood, saveRecipe, deleteRecipe, toggleFavorite, setSettings, eraseAll]);
  return <NutriCtx.Provider value={value}>{children}</NutriCtx.Provider>;
}
export function useNutri(): Ctx { const c = useContext(NutriCtx); if (!c) throw new Error('NutriProvider missing'); return c; }
