import type { AgentPrefs, Order, PantryItem, PlanLine, Product, Store, Wallet } from '../domain/agent';
import type { NutrientKey } from '../domain/nutrients';
import { api } from '../store/api';

export interface AgentView {
  enabled: boolean; sandbox: true; now: string; confidenceGate: number; prefs: AgentPrefs;
  wallet: Wallet & { last4: string; cardLabel: string };
  pantry: (PantryItem & { stockNow: number; daysLeft: number | null })[];
  pending: (PlanLine & { why: string; createdAt: string })[];
  orders: (Order & { temps?: number[] })[];
  log: { at: string; text: string; kind: string }[];
  briefing: string | null; spend: { week: number; month: number }; stores: Store[];
}
export const agentApi = {
  get: () => api<AgentView>('/api/agent'),
  catalog: () => api<{ stores: Store[]; products: Product[] }>('/api/agent/catalog'),
  setup: (prefs: Partial<AgentPrefs>, staples: { category: string; name: string; dailyUse: number; daysOnHand: number }[], gaps: NutrientKey[]) => api<AgentView>('/api/agent/setup', { method: 'POST', body: { prefs, staples, gaps } }),
  prefs: (p: Partial<AgentPrefs>) => api<AgentView>('/api/agent/prefs', { method: 'PUT', body: p }),
  wallet: (w: Partial<Wallet>) => api<AgentView>('/api/agent/wallet', { method: 'PUT', body: w }),
  run: (gaps: NutrientKey[]) => api<AgentView>('/api/agent/run', { method: 'POST', body: { gaps } }),
  approve: (ids: string[], choices: Record<string, string> = {}) => api<AgentView>('/api/agent/approve', { method: 'POST', body: { ids, choices } }),
  decline: (ids: string[]) => api<AgentView>('/api/agent/decline', { method: 'POST', body: { ids } }),
  addStaple: (b: { category: string; name: string; dailyUse: number; daysOnHand: number }) => api<AgentView>('/api/agent/pantry', { method: 'POST', body: b }),
  patchStaple: (id: string, b: { ranOut?: boolean; dailyUse?: number; daysOnHand?: number; packsPerOrder?: number }) => api<AgentView>(`/api/agent/pantry/${id}`, { method: 'PATCH', body: b }),
  removeStaple: (id: string) => api<AgentView>(`/api/agent/pantry/${id}`, { method: 'DELETE' }),
  advance: (minutes: number) => api<AgentView>('/api/agent/sandbox/advance', { method: 'POST', body: { minutes } }),
  reset: () => api<AgentView>('/api/agent/reset', { method: 'POST' }),
};
