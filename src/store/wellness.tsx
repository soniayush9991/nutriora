// Wellness records: server-backed for real accounts, temporary in-memory for the demo.
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { Avatar } from '../domain/avatar';
import { validateActivity, validateIntake, validateLab, type ActivityRecord, type IntakeRecord, type LabRecord, type SavedPlan, type DietPlan, type PlanInput } from '../domain/wellness';
import { api } from './api';
import { useAuth } from './auth';

type NoId<T> = Omit<T, 'id'>;
export interface WellnessApi {
  demo: boolean;
  getAvatar(): Promise<Avatar | null>; saveAvatar(a: Avatar): Promise<Avatar>;
  listActivities(): Promise<ActivityRecord[]>; addActivity(a: NoId<ActivityRecord>): Promise<ActivityRecord>; deleteActivity(id: string): Promise<void>;
  listIntake(): Promise<IntakeRecord[]>; addIntake(a: any): Promise<IntakeRecord>; deleteIntake(id: string): Promise<void>;
  listLabs(): Promise<LabRecord[]>; addLab(a: any): Promise<LabRecord>; deleteLab(id: string): Promise<void>;
  listPlans(): Promise<SavedPlan[]>; savePlan(title: string, input: Omit<PlanInput, 'context'>, plan: DietPlan): Promise<SavedPlan>; deletePlan(id: string): Promise<void>;
}

const remote: WellnessApi = {
  demo: false,
  getAvatar: async () => (await api('/api/wellness/avatar')).avatar,
  saveAvatar: async (a) => (await api('/api/wellness/avatar', { method: 'PUT', body: a })).avatar,
  listActivities: async () => (await api('/api/wellness/activities')).items,
  addActivity: async (a) => (await api('/api/wellness/activities', { method: 'POST', body: a })).item,
  deleteActivity: async (id) => { await api(`/api/wellness/activities/${id}`, { method: 'DELETE' }); },
  listIntake: async () => (await api('/api/wellness/intake')).items,
  addIntake: async (a) => (await api('/api/wellness/intake', { method: 'POST', body: a })).item,
  deleteIntake: async (id) => { await api(`/api/wellness/intake/${id}`, { method: 'DELETE' }); },
  listLabs: async () => (await api('/api/wellness/labs')).items,
  addLab: async (a) => (await api('/api/wellness/labs', { method: 'POST', body: a })).item,
  deleteLab: async (id) => { await api(`/api/wellness/labs/${id}`, { method: 'DELETE' }); },
  listPlans: async () => (await api('/api/wellness/plans')).items,
  savePlan: async (title, input, plan) => (await api('/api/wellness/plans', { method: 'POST', body: { title, input, plan } })).item,
  deletePlan: async (id) => { await api(`/api/wellness/plans/${id}`, { method: 'DELETE' }); },
};

/** Demo: lives in memory only, vanishes on reload, never touches the server or a real account. */
function memoryApi(): WellnessApi {
  let avatar: Avatar | null = null; let activities: ActivityRecord[] = []; let intake: IntakeRecord[] = []; let labs: LabRecord[] = []; let plans: SavedPlan[] = [];
  let n = 0; const id = () => `demo-${++n}`;
  const check = <T,>(r: { ok: true; value: T } | { ok: false; error: string }): T => { if (!r.ok) throw new Error(r.error); return r.value; };
  const byDate = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);
  return {
    demo: true,
    getAvatar: async () => avatar, saveAvatar: async (a) => (avatar = a),
    listActivities: async () => [...activities].sort(byDate),
    addActivity: async (a) => { const r = { id: id(), ...check(validateActivity(a)) }; activities.push(r); return r; },
    deleteActivity: async (i) => { activities = activities.filter((x) => x.id !== i); },
    listIntake: async () => [...intake].sort(byDate),
    addIntake: async (a) => { const r = { id: id(), ...check(validateIntake(a)) }; intake.push(r); return r; },
    deleteIntake: async (i) => { intake = intake.filter((x) => x.id !== i); },
    listLabs: async () => [...labs].sort(byDate),
    addLab: async (a) => { const r = { id: id(), ...check(validateLab(a)) }; labs.push(r); return r; },
    deleteLab: async (i) => { labs = labs.filter((x) => x.id !== i); },
    listPlans: async () => [...plans], savePlan: async (title, input, plan) => { const r: SavedPlan = { id: id(), createdAt: new Date().toISOString(), title, input, plan }; plans.unshift(r); return r; },
    deletePlan: async (i) => { plans = plans.filter((x) => x.id !== i); },
  };
}

const Ctx = createContext<WellnessApi | null>(null);
export function WellnessProvider({ children }: { children: ReactNode }) {
  const { isDemo } = useAuth();
  const value = useMemo(() => (isDemo ? memoryApi() : remote), [isDemo]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useWellness(): WellnessApi { const c = useContext(Ctx); if (!c) throw new Error('WellnessProvider missing'); return c; }
