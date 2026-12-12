import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/index';

// ── mock upstreams (Anthropic, OpenAI images, Open Food Facts) ──
let mode = 'ok'; let anthropicCalls = 0;
const mock = createServer(async (req, res) => {
  const chunks: Buffer[] = []; for await (const c of req) chunks.push(c as Buffer);
  const body = Buffer.concat(chunks).toString();
  const url = req.url ?? '';
  const json = (s: number, o: unknown) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (url.startsWith('/v1/messages')) {
    anthropicCalls++;
    if (mode === 'credits') return json(402, { error: { type: 'billing_error', message: 'credit balance too low' } });
    if (mode === 'forbidden') return json(403, { error: { type: 'permission_error', message: 'no' } });
    const req2 = JSON.parse(body);
    if (req2.stream) {
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      const plan = JSON.stringify({ summary: 'Sample', meals: [{ meal: 'Lunch', items: [{ food: 'Dal', quantity: '1 katori', kcal: 150, protein: 8, carbs: 20, fat: 4 }] }], totals: { kcal: 150 }, notes: [], clinicianReview: false });
      for (const part of [plan.slice(0, 40), plan.slice(40)]) res.write(`event: content_block_delta\ndata: ${JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: part } })}\n\n`);
      res.end(); return;
    }
    const sys: string = req2.system;
    if (sys.includes('nutrition information panel')) {
      return json(200, { content: [{ type: 'text', text: JSON.stringify({ productName: 'Masala Oats', brand: 'Acme', barcode: '8901234567890', unit: 'g', basis: 'per100', basisAmount: 100, servingSize: 38, nutrients: { kcal: null, energy_kj: 1600, protein_g: 11.2, carbs_g: 63, fat_g: 9.1, sugar_g: 3.4, salt_g: 2.5, sodium_mg: null, iron_mg: 9999, b12_ug: null }, notes: ['Added sugars 1 g'] }) }] });
    }
    if (sys.includes('laboratory report')) {
      const isPdf = req2.messages[0].content[0].type === 'document';
      return json(200, { content: [{ type: 'text', text: JSON.stringify({ reportDate: '2026-12-01', items: [{ testName: 'Vitamin D', value: 22, unit: 'ng/mL', refLow: 30, refHigh: 100, date: null }, { testName: 'Remark', value: 'see doctor', unit: '' }, { testName: isPdf ? 'Hb (pdf)' : 'Hb', value: 13.8, unit: 'g/dL', refLow: 13, refHigh: 17, date: 'not-a-date' }] }) }] });
    }
    const text = sys.includes('spoken food log')
      ? JSON.stringify({ items: [{ phrase: 'two rotis', foodId: 'cat:roti', quantity: 2, servingHint: 'piece', amount: null, meal: null }, { phrase: 'some dal', foodId: 'cat:dal-tadka', quantity: null, amount: null }, { phrase: 'unicorn stew', foodId: 'cat:unicorn', quantity: 1 }] })
      : JSON.stringify({ summary: 'Thali', items: [{ foodId: 'cat:roti', label: 'Roti', amount: 80, confidence: 'high' }, { foodId: 'cat:made-up-id', label: 'Mystery', amount: 99999, confidence: 'weird' }] });
    return json(200, { content: [{ type: 'text', text }] });
  }
  if (url.startsWith('/v1/images/edits')) return json(200, { data: [{ b64_json: Buffer.from('PNGDATA').toString('base64') }] });
  if (url.startsWith('/search?')) return json(200, { hits: [{ code: '89010001' }, { code: '89010002' }], page_count: 3 });
  if (url.startsWith('/cgi/search.pl')) return json(200, { products: [{ code: '8901', product_name: 'Test Biscuit', brands: 'Acme', nutriments: { 'energy-kcal_100g': 480, sodium_100g: 0.3 } }] });
  if (url.startsWith('/api/v2/product/89010001')) return json(200, { status: 1, product: { code: '89010001', product_name: 'Test Biscuit', brands: 'Acme', nutriments: { 'energy-kcal_100g': 480, sodium_100g: 0.3 } } });
  if (url.startsWith('/api/v2/product/')) return json(200, { status: 0 });
  json(404, {});
});

let app: Server; let base = '';
beforeAll(async () => {
  await new Promise<void>((r) => mock.listen(0, r));
  const m = `http://127.0.0.1:${(mock.address() as AddressInfo).port}`;
  app = createApp({ dataDir: mkdtempSync(join(tmpdir(), 'nutriora-')), devMail: true, production: false, signupLimitPerHour: 1000, anthropicKey: 'k', anthropicBase: m, openaiKey: 'k', openaiBase: m, offBase: m, offSearchBase: m });
  await new Promise<void>((r) => app.listen(0, r));
  base = `http://127.0.0.1:${(app.address() as AddressInfo).port}`;
});
afterAll(() => { app.close(); mock.close(); });

class Client {
  cookie = '';
  async req(method: string, path: string, body?: unknown) {
    const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', ...(this.cookie ? { cookie: this.cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
    const ct = r.headers.get('content-type') ?? '';
    return { status: r.status, body: ct.includes('json') ? await r.json() : await r.text(), headers: r.headers };
  }
}
async function newUser(email: string, password = 'password123') {
  const c = new Client();
  const s = await c.req('POST', '/api/auth/signup', { email, password });
  const token = new URL(s.body.devLink, 'http://x').searchParams.get('token');
  await c.req('GET', `/api/auth/confirm?token=${token}`);
  const l = await c.req('POST', '/api/auth/login', { email, password });
  expect(l.status).toBe(200);
  return c;
}

describe('accounts', () => {
  it('requires email confirmation, then signs in and out', async () => {
    const c = new Client();
    const s = await c.req('POST', '/api/auth/signup', { email: 'a@example.com', password: 'password123' });
    expect(s.status).toBe(200);
    expect((await c.req('POST', '/api/auth/login', { email: 'a@example.com', password: 'password123' })).status).toBe(403);
    await c.req('GET', `/api/auth/confirm?token=${new URL(s.body.devLink, 'http://x').searchParams.get('token')}`);
    expect((await c.req('POST', '/api/auth/login', { email: 'a@example.com', password: 'wrongpass1' })).status).toBe(401);
    expect((await c.req('POST', '/api/auth/login', { email: 'a@example.com', password: 'password123' })).status).toBe(200);
    expect((await c.req('GET', '/api/auth/me')).body.user.email).toBe('a@example.com');
    await c.req('POST', '/api/auth/logout');
    expect((await c.req('GET', '/api/auth/me')).body.user).toBeNull();
  });
  it('rejects short passwords and does not reveal existing emails', async () => {
    const c = new Client();
    expect((await c.req('POST', '/api/auth/signup', { email: 'b@example.com', password: 'short' })).status).toBe(400);
    await c.req('POST', '/api/auth/signup', { email: 'dup@example.com', password: 'password123' });
    const again = await c.req('POST', '/api/auth/signup', { email: 'dup@example.com', password: 'password123' });
    expect(again.status).toBe(200);
    expect(again.body.devLink).toBeUndefined(); // no second email for an existing address
  });
  it('resets a password once, signs out other sessions, and rejects reuse', async () => {
    const u = await newUser('r@example.com');
    const c = new Client();
    const f = await c.req('POST', '/api/auth/forgot', { email: 'r@example.com' });
    const token = new URL(f.body.devLink, 'http://x').hash.split('token=')[1];
    expect((await c.req('POST', '/api/auth/reset', { token, password: 'newpassword1' })).status).toBe(200);
    expect((await c.req('POST', '/api/auth/reset', { token, password: 'another1234' })).status).toBe(400);
    expect((await u.req('GET', '/api/auth/me')).body.user).toBeNull(); // old session revoked
    expect((await c.req('POST', '/api/auth/login', { email: 'r@example.com', password: 'newpassword1' })).status).toBe(200);
    expect((await c.req('POST', '/api/auth/forgot', { email: 'nobody@example.com' })).status).toBe(200); // generic
  });
  it('google sign-in reports not configured instead of pretending', async () => {
    expect((await new Client().req('GET', '/api/auth/google')).status).toBe(501);
  });
});

describe('proxy-aware origin check', () => {
  it('accepts same-site requests relayed by a dev proxy, still rejects foreign origins', async () => {
    const ok = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { origin: 'http://localhost:5173', 'x-forwarded-host': 'localhost:5173', 'content-type': 'application/json' }, body: '{}' });
    expect(ok.status).toBe(200);
    const bad = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { origin: 'https://evil.example', 'x-forwarded-host': 'localhost:5173', 'content-type': 'application/json' }, body: '{}' });
    expect(bad.status).toBe(403);
  });
});

describe('isolation + validation', () => {
  it("keeps users' wellness records private", async () => {
    const a = await newUser('iso-a@example.com'); const b = await newUser('iso-b@example.com');
    const lab = await a.req('POST', '/api/wellness/labs', { testName: 'Vitamin D', value: 22, unit: 'ng/mL', date: '2026-10-01' });
    expect(lab.status).toBe(201);
    expect((await b.req('GET', '/api/wellness/labs')).body.items).toHaveLength(0);
    expect((await b.req('DELETE', `/api/wellness/labs/${lab.body.item.id}`)).status).toBe(404);
    expect((await a.req('GET', '/api/wellness/labs')).body.items).toHaveLength(1);
    expect((await new Client().req('GET', '/api/wellness/labs')).status).toBe(401);
  });
  it('validates records (dates, units, ranges)', async () => {
    const a = await newUser('val@example.com');
    expect((await a.req('POST', '/api/wellness/labs', { testName: 'X', value: 1, unit: 'u', date: '2026-02-30' })).status).toBe(400);
    expect((await a.req('POST', '/api/wellness/activities', { date: '2026-10-01', name: 'Run', type: 'run', minutes: 0, kcal: 10 })).status).toBe(400);
    expect((await a.req('POST', '/api/wellness/intake', { date: '2026-10-01', nutrient: 'iron', amount: -1 })).status).toBe(400);
    const ok = await a.req('POST', '/api/wellness/intake', { date: '2026-10-01', nutrient: 'iron', amount: 18, unit: 'wrong' });
    expect(ok.body.item.unit).toBe('mg'); // unit comes from the registry, not the client
  });
  it('stores avatars per user', async () => {
    const a = await newUser('av@example.com');
    expect((await a.req('PUT', '/api/wellness/avatar', { skin: 'skin3', hairColor: 'hair2', hairStyle: 'bun', shirt: 'shirt4' })).status).toBe(200);
    expect((await a.req('PUT', '/api/wellness/avatar', { skin: 'nope' })).status).toBe(400);
    expect((await a.req('GET', '/api/wellness/avatar')).body.avatar.hairStyle).toBe('bun');
  });
  it('rejects cross-site mutating requests', async () => {
    const r = await fetch(`${base}/api/auth/logout`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' });
    expect(r.status).toBe(403);
  });
});

describe('AI endpoints', () => {
  it('require a real sign-in (demo has no session)', async () => {
    const c = new Client();
    for (const p of ['/api/ai/meal', '/api/ai/voice', '/api/ai/plan', '/api/ai/portrait', '/api/ai/labs', '/api/ai/label']) expect((await c.req('POST', p, {})).status, p).toBe(401);
  });
  it('meal analysis drops invented food ids and clamps portions', async () => {
    mode = 'ok'; const a = await newUser('meal@example.com');
    const r = await a.req('POST', '/api/ai/meal', { image: 'AAAA', mediaType: 'image/jpeg' });
    expect(r.status).toBe(200);
    expect(r.body.items[0]).toMatchObject({ foodId: 'cat:roti', amount: 80, confidence: 'high' });
    expect(r.body.items[1]).toMatchObject({ foodId: null, amount: 3000, confidence: 'low' });
    expect((await a.req('POST', '/api/ai/meal', { image: 'AAAA', mediaType: 'image/gif' })).status).toBe(400);
  });
  it('label reading converts kJ and salt honestly, drops implausible values, requires sign-in', async () => {
    mode = 'ok'; const a = await newUser('label@example.com');
    const r = await a.req('POST', '/api/ai/label', { image: 'AAAA', mediaType: 'image/jpeg' });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ productName: 'Masala Oats', brand: 'Acme', barcode: '8901234567890', unit: 'g', basisAmount: 100, servingSize: 38 });
    expect(r.body.nutrients.kcal).toBeCloseTo(382.4, 1);
    expect(r.body.nutrients.sodium).toBe(1000);
    expect(r.body.nutrients.iron).toBeUndefined(); // 9999 mg/100 g is implausible → dropped, with a note
    expect(r.body.nutrients.b12).toBeUndefined();  // not printed → unknown
    expect(r.body.notes.join(' ')).toMatch(/kJ/);
    expect((await new Client().req('POST', '/api/ai/label', { image: 'AAAA', mediaType: 'image/jpeg' })).status).toBe(401);
  });
  it('lab report extraction keeps printed values, drops non-numeric rows, accepts PDFs', async () => {
    mode = 'ok'; const a = await newUser('labs@example.com');
    const r = await a.req('POST', '/api/ai/labs', { data: 'AAAA', mediaType: 'image/png' });
    expect(r.status).toBe(200);
    expect(r.body.reportDate).toBe('2026-12-01');
    expect(r.body.items).toHaveLength(2);
    expect(r.body.items[0]).toMatchObject({ testName: 'Vitamin D', value: 22, unit: 'ng/mL', refLow: 30, refHigh: 100 });
    expect(r.body.items[1].date).toBeNull();
    const pdf = await a.req('POST', '/api/ai/labs', { data: 'AAAA', mediaType: 'application/pdf' });
    expect(pdf.body.items[1].testName).toBe('Hb (pdf)');
    expect((await a.req('POST', '/api/ai/labs', { data: 'AAAA', mediaType: 'text/plain' })).status).toBe(400);
    expect((await new Client().req('POST', '/api/ai/labs', { data: 'AAAA', mediaType: 'image/png' })).status).toBe(401);
  });
  it('voice parsing never invents matches or quantities', async () => {
    mode = 'ok'; const a = await newUser('voice@example.com');
    const r = await a.req('POST', '/api/ai/voice', { transcript: 'two rotis and some dal and unicorn stew' });
    expect(r.body.items[0]).toMatchObject({ foodId: 'cat:roti', quantity: 2 });
    expect(r.body.items[1]).toMatchObject({ foodId: 'cat:dal-tadka', quantity: null, amount: null });
    expect(r.body.items[2].foodId).toBeNull();
  });
  it('maps credit exhaustion / denial to safe messages and does not retry', async () => {
    const a = await newUser('err@example.com');
    mode = 'credits'; anthropicCalls = 0;
    const r1 = await a.req('POST', '/api/ai/voice', { transcript: 'two rotis' });
    expect(r1.status).toBe(402); expect(r1.body.code).toBe('ai_credits'); expect(anthropicCalls).toBe(1);
    mode = 'forbidden'; anthropicCalls = 0;
    const r2 = await a.req('POST', '/api/ai/voice', { transcript: 'two rotis' });
    expect(r2.body.code).toBe('ai_access_denied'); expect(anthropicCalls).toBe(1);
    mode = 'ok';
  });
  it('diet plan needs adult confirmation + consent and streams text', async () => {
    mode = 'ok'; const a = await newUser('plan@example.com');
    const input = { diet: 'vegetarian', goal: 'maintain', allergies: '', conditions: '', lifestyle: 'desk job', includeContext: false };
    expect((await a.req('POST', '/api/ai/plan', { ...input, adultConfirmed: false, consent: true })).status).toBe(400);
    expect((await a.req('POST', '/api/ai/plan', { ...input, adultConfirmed: true, consent: false })).status).toBe(400);
    const r = await fetch(`${base}/api/ai/plan`, { method: 'POST', headers: { 'content-type': 'application/json', cookie: a.cookie }, body: JSON.stringify({ ...input, adultConfirmed: true, consent: true }) });
    const text = await r.text();
    expect(text).toContain('"type":"delta"'); expect(text).toContain('"type":"done"');
  });
});

describe('portraits', () => {
  it('are private, validated, user-saved only', async () => {
    const a = await newUser('pic@example.com'); const b = await newUser('pic2@example.com');
    const gen = { image: Buffer.from('fakejpeg').toString('base64'), mime: 'image/jpeg', description: 'fit and energetic', adultConsent: true };
    expect((await a.req('POST', '/api/ai/portrait', { ...gen, adultConsent: false })).status).toBe(400);
    expect((await a.req('POST', '/api/ai/portrait', { ...gen, mime: 'image/gif' })).status).toBe(400);
    const g = await a.req('POST', '/api/ai/portrait', gen);
    expect(g.status).toBe(200);
    expect((await a.req('GET', '/api/portrait')).status).toBe(204); // generating never saves automatically
    expect((await a.req('PUT', '/api/portrait', { image: g.body.image, mime: g.body.mime })).status).toBe(200);
    expect((await a.req('GET', '/api/portrait')).status).toBe(200);
    expect((await b.req('GET', '/api/portrait')).status).toBe(204); // b has none; a's is never visible
    expect((await new Client().req('GET', '/api/portrait')).status).toBe(401);
    await a.req('DELETE', '/api/portrait');
    expect((await a.req('GET', '/api/portrait')).status).toBe(204);
  });
});

describe('product search + account deletion', () => {
  it('proxies Open Food Facts search and barcode lookups', async () => {
    const c = new Client();
    const s = await c.req('GET', '/api/off/search?q=biscuit');
    expect(s.body.products[0]).toMatchObject({ id: 'off:89010001', brand: 'Acme' });
    expect(s.body.products[0].per100.sodium).toBe(300);
    expect(s.body.products).toHaveLength(1); // 89010002 has no usable nutrition data and is dropped
    expect(s.body.hasMore).toBe(true);
    expect((await c.req('GET', '/api/off/barcode/89010001')).body.product.name).toBe('Test Biscuit');
    expect((await c.req('GET', '/api/off/barcode/12345678')).status).toBe(404);
    expect((await c.req('GET', '/api/off/barcode/abc')).status).toBe(400);
  });
  it('exports and deletes all account data', async () => {
    const a = await newUser('del@example.com');
    await a.req('POST', '/api/wellness/labs', { testName: 'Hb', value: 13, unit: 'g/dL', date: '2026-10-01' });
    expect((await a.req('GET', '/api/account/export')).body.labs).toHaveLength(1);
    expect((await a.req('POST', '/api/account/delete', { password: 'wrong' })).status).toBe(403);
    expect((await a.req('POST', '/api/account/delete', { password: 'password123' })).status).toBe(200);
    expect((await a.req('POST', '/api/auth/login', { email: 'del@example.com', password: 'password123' })).status).toBe(401);
  });
});
