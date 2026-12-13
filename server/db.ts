// Storage. Locally: a JSON file and in-memory limits (one long-running process).
// On serverless hosts: Redis over REST (server/kv.ts), because there is no disk and no shared memory.
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ActivityRecord, IntakeRecord, LabRecord, SavedPlan } from '../src/domain/wellness.ts';
import type { Avatar } from '../src/domain/avatar.ts';
import type { AgentState } from './agent.ts';
import { Limiter } from './http.ts';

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
export const emptyDb = (): Db => ({ users: [], sessions: [], tokens: [], activities: [], intake: [], labs: [], plans: [], agent: {} });

export interface Store {
  /** The records for the current request. */
  readonly data: Db;
  save(): void;
  /** True when requests must be wrapped in `run` and responses held until the data is written. */
  readonly remote: boolean;
  /** Loads the data, runs `fn`, and writes back if `save()` was called. `lock` serialises writers. */
  run(lock: boolean, fn: () => Promise<void>): Promise<void>;
  /** One-time values that expire (OAuth state). */
  putTemp(key: string, value: string, ttlMs: number): Promise<void>;
  takeTemp(key: string): Promise<string | null>;
  /** Rate limit: false once `key` has been hit more than `max` times in the window. */
  hit(key: string, max: number, windowMs: number): Promise<boolean>;
  /** Private binary files (portraits). */
  putBlob(name: string, data: Buffer): Promise<void>;
  getBlob(name: string): Promise<Buffer | null>;
  delBlob(name: string): Promise<void>;
  /** Development mail log. */
  log(line: string): void;
}

export class FileStore implements Store {
  readonly remote = false;
  data: Db;
  private path: string; private blobs: string;
  private temps = new Map<string, { value: string; expires: number }>();
  private limiters = new Map<string, Limiter>();
  constructor(private dir: string) {
    this.path = join(dir, 'db.json'); this.blobs = join(dir, 'portraits'); mkdirSync(this.blobs, { recursive: true });
    this.data = existsSync(this.path) ? { ...emptyDb(), ...JSON.parse(readFileSync(this.path, 'utf8')) } : emptyDb();
  }
  save() { const tmp = `${this.path}.tmp`; writeFileSync(tmp, JSON.stringify(this.data)); renameSync(tmp, this.path); }
  run(_lock: boolean, fn: () => Promise<void>) { return fn(); }
  async putTemp(key: string, value: string, ttlMs: number) {
    for (const [k, v] of this.temps) if (v.expires < Date.now()) this.temps.delete(k);
    this.temps.set(key, { value, expires: Date.now() + ttlMs });
  }
  async takeTemp(key: string) { const v = this.temps.get(key); this.temps.delete(key); return v && v.expires > Date.now() ? v.value : null; }
  async hit(key: string, max: number, windowMs: number) {
    const id = `${max}/${windowMs}`; let l = this.limiters.get(id);
    if (!l) this.limiters.set(id, (l = new Limiter(max, windowMs)));
    return l.check(key);
  }
  async putBlob(name: string, data: Buffer) { writeFileSync(join(this.blobs, name), data); }
  async getBlob(name: string) { try { return readFileSync(join(this.blobs, name)); } catch { return null; } }
  async delBlob(name: string) { try { unlinkSync(join(this.blobs, name)); } catch { /* already gone */ } }
  log(line: string) { writeFileSync(join(this.dir, 'outbox.log'), line, { flag: 'a' }); }
}
