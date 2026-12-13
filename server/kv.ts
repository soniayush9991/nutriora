// Redis-backed storage for serverless hosting, using the Upstash REST protocol (no client library).
// All records live in one JSON document: simple, and fine for a small app. Writers take a lock so parallel
// requests (possibly on different function instances) never overwrite each other.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { emptyDb, type Db, type Store } from './db.ts';
import { HttpError } from './http.ts';

export interface KvConfig { url: string; token: string }
const DB_KEY = 'nutriora:db', LOCK_KEY = 'nutriora:lock';
const LOCK_MS = 30_000, WAIT_MS = 10_000;
const RELEASE = 'if redis.call("get", KEYS[1]) == ARGV[1] then return redis.call("del", KEYS[1]) end return 0';

export class KvStore implements Store {
  readonly remote = true;
  private ctx = new AsyncLocalStorage<{ data: Db; dirty: boolean }>();
  constructor(private cfg: KvConfig) {}

  private async cmd(...args: (string | number)[]): Promise<any> {
    let j: any;
    try {
      const r = await fetch(this.cfg.url, { method: 'POST', headers: { authorization: `Bearer ${this.cfg.token}`, 'content-type': 'application/json' }, body: JSON.stringify(args), signal: AbortSignal.timeout(8_000) });
      j = await r.json();
      if (!r.ok || j.error) throw new Error(j.error ?? String(r.status));
    } catch (e) { console.error('storage', args[0], (e as Error).message); throw new HttpError(503, 'storage_unavailable', 'Storage is unavailable right now. Please try again.'); }
    return j.result;
  }
  private current() { const c = this.ctx.getStore(); if (!c) throw new Error('Data accessed outside a request.'); return c; }
  get data() { return this.current().data; }
  save() { this.current().dirty = true; }

  async run(lock: boolean, fn: () => Promise<void>) {
    const token = lock ? randomUUID() : null;
    if (token) {
      const giveUp = Date.now() + WAIT_MS;
      while ((await this.cmd('SET', LOCK_KEY, token, 'NX', 'PX', LOCK_MS)) !== 'OK') {
        if (Date.now() > giveUp) throw new HttpError(503, 'busy', 'The server is busy. Please try again.');
        await new Promise((r) => setTimeout(r, 40 + Math.random() * 80));
      }
    }
    try {
      const raw = await this.cmd('GET', DB_KEY);
      const c = { data: { ...emptyDb(), ...(raw ? JSON.parse(raw) : {}) } as Db, dirty: false };
      await this.ctx.run(c, fn);
      if (c.dirty) {
        if (!token) throw new Error('Tried to save during a read-only request.');
        await this.cmd('SET', DB_KEY, JSON.stringify(c.data));
      }
    } finally { if (token) await this.cmd('EVAL', RELEASE, 1, LOCK_KEY, token).catch(() => { /* it expires on its own */ }); }
  }
  async putTemp(key: string, value: string, ttlMs: number) { await this.cmd('SET', `nutriora:tmp:${key}`, value, 'PX', ttlMs); }
  async takeTemp(key: string) { return (await this.cmd('GETDEL', `nutriora:tmp:${key}`)) as string | null; }
  async hit(key: string, max: number, windowMs: number) {
    const k = `nutriora:rl:${max}:${windowMs}:${key}`;
    const n = Number(await this.cmd('INCR', k));
    if (n === 1) await this.cmd('PEXPIRE', k, windowMs);
    return n <= max;
  }
  async putBlob(name: string, data: Buffer) { await this.cmd('SET', `nutriora:blob:${name}`, data.toString('base64')); }
  async getBlob(name: string) { const v = await this.cmd('GET', `nutriora:blob:${name}`); return v ? Buffer.from(v, 'base64') : null; }
  async delBlob(name: string) { await this.cmd('DEL', `nutriora:blob:${name}`); }
  log() { /* serverless has no writable disk, and mail links must not be written to shared logs */ }
}
