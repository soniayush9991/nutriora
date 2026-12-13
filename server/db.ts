// Tiny JSON-file store (single process). Swap for SQLite/Postgres when scaling; every query is user-scoped by callers.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ActivityRecord, IntakeRecord, LabRecord, SavedPlan } from '../src/domain/wellness.ts';
import type { Avatar } from '../src/domain/avatar.ts';
import type { AgentState } from './agent.ts';

export interface UserRec { id: string; email: string; passHash: string; salt: string; confirmed: boolean; createdAt: string; googleSub?: string; avatar?: Avatar; portrait?: { file: string; mime: string; updatedAt: string } }
export interface Db {
  users: UserRec[];
  sessions: { hash: string; userId: string; expires: number }[];
  tokens: { hash: string; userId: string; kind: 'confirm' | 'reset'; expires: number }[];
  activities: (ActivityRecord & { userId: string })[];
  intake: (IntakeRecord & { userId: string })[];
  labs: (LabRecord & { userId: string })[];
  plans: (SavedPlan & { userId: string })[];
  agent: Record<string, AgentState>;
}
const empty = (): Db => ({ users: [], sessions: [], tokens: [], activities: [], intake: [], labs: [], plans: [], agent: {} });

export class Store {
  data: Db;
  constructor(private path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.data = existsSync(path) ? { ...empty(), ...JSON.parse(readFileSync(path, 'utf8')) } : empty();
  }
  save() { const tmp = `${this.path}.tmp`; writeFileSync(tmp, JSON.stringify(this.data)); renameSync(tmp, this.path); }
}
