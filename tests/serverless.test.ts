// The Vercel setup: no disk, no timers, data in Redis, and each request may land on a different instance.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createApp, type AppOptions } from '../server/index';

// ── in-memory stand-in for the Upstash REST API ──
const kv = new Map<string, { v: string; until: number }>();
const read = (k: string) => { const e = kv.get(k); if (e && e.until < Date.now()) kv.delete(k); return kv.get(k)?.v ?? null; };
function command([op, ...a]: any[]): unknown {
  switch (op) {
    case 'GET': return read(a[0]);
    case 'GETDEL': { const v = read(a[0]); kv.delete(a[0]); return v; }
    case 'SET': {
      if (a.includes('NX') && read(a[0]) !== null) return null;
      const px = a.indexOf('PX'); kv.set(a[0], { v: String(a[1]), until: px > 0 ? Date.now() + Number(a[px + 1]) : Infinity }); return 'OK';
    }
    case 'DEL': return kv.delete(a[0]) ? 1 : 0;
    case 'INCR': { const n = Number(read(a[0]) ?? 0) + 1; kv.set(a[0], { v: String(n), until: kv.get(a[0])?.until ?? Infinity }); return n; }
    case 'PEXPIRE': { const e = kv.get(a[0]); if (e) e.until = Date.now() + Number(a[1]); return 1; }
    case 'EVAL': return read(a[2]) === a[3] ? (kv.delete(a[2]), 1) : 0;
  }
  throw new Error(`unexpected command ${op}`);
}
let email = 'vera@example.com';
const mock = createServer(async (req, res) => {
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks).toString();
  res.setHeader('content-type', 'application/json');
  if (req.url === '/google/token') {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const claims = { iss: 'https://accounts.google.com', aud: 'gclient', sub: `sub-${email}`, email, email_verified: true, exp: Math.floor(Date.now() / 1000) + 600 };
    return res.end(JSON.stringify({ id_token: `${enc({})}.${enc(claims)}.sig` }));
  }
  if (req.headers.authorization !== 'Bearer kv-token') { res.statusCode = 401; return res.end('{"error":"unauthorized"}'); }
  res.end(JSON.stringify({ result: command(JSON.parse(body)) }));
});

let m = ''; const apps: Server[] = []; const urls: string[] = [];
async function instance(extra: AppOptions = {}) {
  const app = createApp({ serverless: true, production: true, devMail: false, kv: { url: m, token: 'kv-token' }, cronSecret: 'cron-secret',
    googleClientId: 'gclient', googleClientSecret: 'gsecret', googleRedirectUri: 'https://app.example/api/auth/google/callback', googleAuthUrl: `${m}/google/auth`, googleTokenUrl: `${m}/google/token`, ...extra });
  await new Promise<void>((r) => app.listen(0, r)); apps.push(app);
  return `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
}
beforeAll(async () => {
  await new Promise<void>((r) => mock.listen(0, r)); m = `http://127.0.0.1:${(mock.address() as AddressInfo).port}`;
  urls.push(await instance(), await instance()); // two "function instances" sharing one database
});
afterAll(() => { for (const a of apps) a.close(); mock.close(); });

class Client {
  jar = new Map<string, string>();
  async req(method: string, path: string, body?: unknown, { at = 0, headers = {} as Record<string, string> } = {}) {
    const r = await fetch(urls[at] + path, { method, redirect: 'manual', body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; '), ...headers } });
    for (const c of r.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); if (v) this.jar.set(k, v); else this.jar.delete(k); }
    const ct = r.headers.get('content-type') ?? '';
    return { status: r.status, headers: r.headers, body: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  }
}
async function googleSignIn(who: string) {
  email = who; const c = new Client();
  const start = await c.req('GET', '/api/auth/google/start', undefined, { at: 0 });
  const state = new URL(start.headers.get('location')!).searchParams.get('state');
  const done = await c.req('GET', `/api/auth/google/callback?state=${state}&code=x`, undefined, { at: 1 }); // a different instance finishes
  expect(done.headers.get('location')).toBe('/#/');
  expect(done.headers.getSetCookie().join()).toContain('Secure');
  return c;
}
const entry = (note: string) => ({ date: '2026-12-13', nutrient: 'iron', amount: 1, note });

describe('serverless hosting', () => {
  it('signs in with Google across instances and remembers the session', async () => {
    const c = await googleSignIn('vera@example.com');
    for (const at of [0, 1]) expect((await c.req('GET', '/api/auth/me', undefined, { at })).body.user.email).toBe('vera@example.com');
    await c.req('POST', '/api/auth/logout', {}, { at: 1 });
    expect((await c.req('GET', '/api/auth/me', undefined, { at: 0 })).body.user).toBeNull();
  });
  it('loses nothing when many requests write at once', async () => {
    const c = await googleSignIn('writer@example.com');
    const made = await Promise.all(Array.from({ length: 12 }, (_, i) => c.req('POST', '/api/wellness/intake', entry(`Item ${i}`), { at: i % 2 })));
    expect(made.map((r) => r.status)).toEqual(Array(12).fill(201));
    expect((await c.req('GET', '/api/wellness/intake')).body.items).toHaveLength(12);
    expect(kv.has('nutriora:lock')).toBe(false);
  });
  it('keeps portraits in the database and removes them with the account', async () => {
    const c = await googleSignIn('photo@example.com');
    expect((await c.req('PUT', '/api/portrait', { image: Buffer.from('PNGDATA').toString('base64'), mime: 'image/png' })).status).toBe(200);
    expect(String((await c.req('GET', '/api/portrait', undefined, { at: 1 })).body)).toBe('PNGDATA');
    expect((await c.req('POST', '/api/account/delete', { confirmEmail: 'photo@example.com' })).status).toBe(200);
    expect([...kv.keys()].filter((k) => k.startsWith('nutriora:blob:'))).toEqual([]);
  });
  it('says plainly that email sign-up is off, without creating anything', async () => {
    const r = await new Client().req('POST', '/api/auth/signup', { email: 'n@example.com', password: 'password123' });
    expect([r.status, r.body.code]).toEqual([501, 'email_not_configured']);
    expect(kv.get('nutriora:db')!.v).not.toContain('n@example.com');
  });
  it('runs the daily agent only for the scheduler’s secret', async () => {
    const c = await googleSignIn('agent@example.com');
    await c.req('POST', '/api/agent/setup', { prefs: {}, staples: [{ category: 'milk', dailyUse: 0.5, daysOnHand: 1 }] });
    await c.req('POST', '/api/agent/sandbox/advance', { minutes: 1440 });
    expect((await c.req('GET', '/api/cron/agent')).status).toBe(401);
    expect((await c.req('GET', '/api/cron/agent', undefined, { headers: { authorization: 'Bearer wrong' } })).status).toBe(401);
    expect((await c.req('GET', '/api/cron/agent', undefined, { headers: { authorization: 'Bearer cron-secret' } })).status).toBe(200);
  });
  it('limits sign-in attempts across instances', async () => {
    const codes: number[] = [];
    for (let i = 0; i < 12; i++) codes.push((await new Client().req('POST', '/api/auth/login', { email: 'x@example.com', password: 'wrongpass1' }, { at: i % 2 })).status);
    expect(codes.filter((s) => s === 429)).toHaveLength(2);
  });
  it('explains a missing or broken database instead of crashing', async () => {
    const saved = { ...process.env }; delete process.env.KV_REST_API_URL; delete process.env.UPSTASH_REDIS_REST_URL;
    urls.push(await instance({ kv: undefined }), await instance({ kv: { url: m, token: 'bad' } }));
    process.env = saved;
    const none = await new Client().req('GET', '/api/auth/me', undefined, { at: 2 });
    expect([none.status, none.body.code]).toEqual([503, 'storage_not_configured']);
    expect((await new Client().req('GET', '/api/health', undefined, { at: 2 })).body.storage).toBe(false);
    const broken = await new Client().req('GET', '/api/auth/me', undefined, { at: 3 });
    expect([broken.status, broken.body.code]).toEqual([503, 'storage_unavailable']);
  });
});
