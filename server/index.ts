import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { promisify } from 'node:util';
import { validateAvatar } from '../src/domain/avatar.ts';
import { mapOffProduct, type OffProduct } from '../src/data/off.ts';
import { validateActivity, validateIntake, validateLab, validatePlanInput, parsePlan, type SavedPlan } from '../src/domain/wellness.ts';
import { analyzeMeal, editPortrait, extractLabel, extractLabs, parseVoice, streamPlan, type AiConfig } from './ai.ts';
import { FileStore, type Db, type Store, type UserRec } from './db.ts';
import { KvStore, type KvConfig } from './kv.ts';
import { registerAgentRoutes, startScheduler, tickAgents } from './agent.ts';
import { HttpError, parseCookies, readJson, send, type Ctx, type Handler } from './http.ts';

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer | string, len: number) => Promise<Buffer>;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const COOKIE = 'nutriora_session';
const DAY = 86_400_000;
/** GET routes that write, so they need the storage lock. */
const WRITING_GETS = ['/api/auth/confirm', '/api/auth/google/callback', '/api/agent', '/api/cron/agent'];
/** A plain object view of whatever `get()` returns right now (each request has its own data). */
const live = <T extends object>(get: () => T): T => new Proxy({} as T, {
  get: (_t, k) => (get() as any)[k], set: (_t, k, v) => { (get() as any)[k] = v; return true; }, deleteProperty: (_t, k) => delete (get() as any)[k],
});

export interface AppOptions {
  dataDir?: string; devMail?: boolean; production?: boolean; staticDir?: string;
  signupLimitPerHour?: number; trustProxy?: boolean; agentTickMs?: number;
  googleClientId?: string; googleClientSecret?: string; googleRedirectUri?: string; googleAuthUrl?: string; googleTokenUrl?: string;
  /** Serverless hosting: no disk, no timers, data in Redis. */
  serverless?: boolean; kv?: KvConfig; cronSecret?: string;
  anthropicKey?: string; anthropicBase?: string; openaiKey?: string; openaiBase?: string; offBase?: string; offSearchBase?: string; model?: string; imageModel?: string;
}

export interface Handled { handle: (req: IncomingMessage, res: ServerResponse) => Promise<void>; close: () => void }

export function createHandler(opts: AppOptions = {}): Handled {
  const production = opts.production ?? process.env.NODE_ENV === 'production';
  const serverless = opts.serverless ?? false;
  const trustProxy = opts.trustProxy ?? (process.env.NUTRIORA_TRUST_PROXY ? process.env.NUTRIORA_TRUST_PROXY === '1' : !production);
  const devMail = opts.devMail ?? (process.env.NUTRIORA_DEV_MAIL ? process.env.NUTRIORA_DEV_MAIL === '1' : !production);
  const staticDir = opts.staticDir ?? (production && !serverless ? resolve('dist') : undefined);
  const OFF = opts.offBase ?? 'https://world.openfoodfacts.org';
  const ai: AiConfig = {
    anthropicKey: opts.anthropicKey ?? process.env.ANTHROPIC_API_KEY, anthropicBase: opts.anthropicBase ?? process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com',
    openaiKey: opts.openaiKey ?? process.env.OPENAI_API_KEY, openaiBase: opts.openaiBase ?? process.env.OPENAI_BASE_URL ?? 'https://api.openai.com',
    model: opts.model ?? process.env.NUTRIORA_MODEL ?? 'claude-sonnet-5-5', imageModel: opts.imageModel ?? process.env.NUTRIORA_IMAGE_MODEL ?? 'gpt-image-1',
  };
  const google = {
    clientId: opts.googleClientId ?? process.env.GOOGLE_CLIENT_ID, clientSecret: opts.googleClientSecret ?? process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: opts.googleRedirectUri ?? process.env.GOOGLE_REDIRECT_URI ?? (serverless && process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}/api/auth/google/callback` : 'http://localhost:5173/api/auth/google/callback'),
    authUrl: opts.googleAuthUrl ?? 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: opts.googleTokenUrl ?? 'https://oauth2.googleapis.com/token',
  };
  const googleReady = !!(google.clientId && google.clientSecret);
  const kv = opts.kv ?? (serverless ? kvFromEnv() : undefined);
  const storageReady = !serverless || !!kv;
  const store: Store = kv ? new KvStore(kv) : new FileStore(resolve(opts.dataDir ?? process.env.NUTRIORA_DATA ?? (serverless ? '/tmp/nutriora' : 'server/data')));
  const db = live<Db>(() => store.data);
  const cronSecret = opts.cronSecret ?? process.env.CRON_SECRET;
  const canMail = devMail || !serverless; // serverless has no mail provider wired up yet
  const HOUR = 60 * 60_000;
  const limit = (name: string, key: string, max: number, windowMs: number) => store.hit(`${name}:${key}`, max, windowMs);

  // ── helpers ──
  const secure = production;
  const cookie = (v: string, maxAge: number) => `${COOKIE}=${v}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;
  const publicUser = (u: UserRec) => ({ id: u.id, email: u.email, hasPassword: !!u.passHash, google: !!u.googleSub });
  const hash = async (pw: string, salt: string) => (await scryptAsync(pw, salt, 64)).toString('hex');
  const passwordMatches = async (u: UserRec, pw: unknown) => {
    if (typeof pw !== 'string' || !u.passHash) return false;
    return timingSafeEqual(Buffer.from(await hash(pw, u.salt), 'hex'), Buffer.from(u.passHash, 'hex'));
  };
  const emailOk = (e: unknown): e is string => typeof e === 'string' && e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
  const pwOk = (p: unknown): p is string => typeof p === 'string' && p.length >= 8 && p.length <= 200;
  function mail(to: string, subject: string, link: string): string | undefined {
    store.log(`${new Date().toISOString()} to=${to} subject="${subject}" link=${link}\n`);
    if (devMail) { console.log(`[dev mail] ${subject} → ${link}`); return link; }
    return undefined; // production: wire SMTP/transactional email here
  }
  function issueToken(userId: string, kind: 'confirm' | 'reset', ttl: number): string {
    const raw = randomBytes(32).toString('hex');
    db.tokens = db.tokens.filter((t) => !(t.userId === userId && t.kind === kind));
    db.tokens.push({ hash: sha(raw), userId, kind, expires: Date.now() + ttl }); store.save();
    return raw;
  }
  function useToken(raw: unknown, kind: 'confirm' | 'reset'): UserRec | null {
    if (typeof raw !== 'string') return null;
    const h = sha(raw); const t = db.tokens.find((x) => x.hash === h && x.kind === kind && x.expires > Date.now());
    if (!t) return null;
    db.tokens = db.tokens.filter((x) => x !== t);
    return db.users.find((u) => u.id === t.userId) ?? null;
  }
  function sessionUser(req: Ctx['req']): UserRec | null {
    const raw = parseCookies(req.headers.cookie)[COOKIE]; if (!raw) return null;
    const h = sha(raw); const s = db.sessions.find((x) => x.hash === h && x.expires > Date.now());
    return s ? db.users.find((u) => u.id === s.userId) ?? null : null;
  }
  const need = (c: Ctx): UserRec => {
    const u = sessionUser(c.req);
    if (!u) throw new HttpError(401, 'auth_required', 'Please sign in to use this. (AI features are not available in the demo.)');
    c.userId = u.id; return u;
  };
  function startSession(c: Ctx, u: UserRec) {
    const raw = randomBytes(32).toString('hex');
    db.sessions = db.sessions.filter((s) => s.expires > Date.now());
    db.sessions.push({ hash: sha(raw), userId: u.id, expires: Date.now() + 30 * DAY }); store.save();
    c.res.setHeader('set-cookie', cookie(raw, 30 * 86400));
  }

  // ── routes ──
  const routes: { method: string; re: RegExp; keys: string[]; h: Handler }[] = [];
  const route = (method: string, path: string, h: Handler) => {
    const keys: string[] = []; const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$');
    routes.push({ method, re, keys, h });
  };
  const ok = (c: Ctx, body: unknown = { ok: true }, status = 200) => send(c.res, status, body);

  route('GET', '/api/health', (c) => ok(c, { ok: true, storage: storageReady, emailSignup: canMail, ai: !!ai.anthropicKey, portraits: !!ai.openaiKey, google: googleReady }));

  const needMail = () => { if (!canMail) throw new HttpError(501, 'email_not_configured', 'This site can’t send emails yet, so please use “Continue with Google”.'); };

  // auth
  route('POST', '/api/auth/signup', async (c) => {
    needMail();
    if (!(await limit('signup', c.ip, opts.signupLimitPerHour ?? 10, HOUR))) throw new HttpError(429, 'rate_limited', 'Too many attempts. Please try again later.');
    const b = await readJson(c.req);
    if (!emailOk(b.email)) throw new HttpError(400, 'bad_email', 'Enter a valid email address.');
    if (!pwOk(b.password)) throw new HttpError(400, 'bad_password', 'Password must be at least 8 characters.');
    const email = b.email.trim().toLowerCase();
    let devLink: string | undefined;
    if (!db.users.some((u) => u.email === email)) {
      const salt = randomBytes(16).toString('hex');
      const u: UserRec = { id: randomUUID(), email, salt, passHash: await hash(b.password, salt), confirmed: false, createdAt: new Date().toISOString() };
      db.users.push(u); store.save();
      devLink = mail(email, 'Confirm your Nutriora account', `/api/auth/confirm?token=${issueToken(u.id, 'confirm', 2 * DAY)}`);
    }
    // identical response whether or not the email already existed (no account enumeration)
    ok(c, { ok: true, message: 'Check your email to confirm your account, then sign in.', devLink });
  });
  route('GET', '/api/auth/confirm', (c) => {
    const u = useToken(c.url.searchParams.get('token'), 'confirm');
    if (u) { u.confirmed = true; store.save(); }
    c.res.writeHead(302, { location: `/#/login?confirmed=${u ? 1 : 0}` }); c.res.end();
  });
  route('POST', '/api/auth/login', async (c) => {
    const b = await readJson(c.req);
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    if (!(await limit('login', `${c.ip}|${email}`, 10, 15 * 60_000))) throw new HttpError(429, 'rate_limited', 'Too many sign-in attempts. Please wait a few minutes.');
    const u = db.users.find((x) => x.email === email);
    if (u && !u.passHash && u.googleSub) throw new HttpError(401, 'use_google', 'This account signs in with Google. Use “Continue with Google”, or reset your password to add one.');
    const good = u && await passwordMatches(u, b.password);
    if (!u || !good) throw new HttpError(401, 'bad_credentials', 'Email or password is incorrect.');
    if (!u.confirmed) throw new HttpError(403, 'unconfirmed', 'Please confirm your email first — check your inbox for the link.');
    startSession(c, u); ok(c, { user: publicUser(u) });
  });
  route('POST', '/api/auth/logout', (c) => {
    const raw = parseCookies(c.req.headers.cookie)[COOKIE];
    if (raw) { db.sessions = db.sessions.filter((s) => s.hash !== sha(raw)); store.save(); }
    c.res.setHeader('set-cookie', cookie('', 0)); ok(c);
  });
  route('GET', '/api/auth/me', (c) => { const u = sessionUser(c.req); ok(c, { user: u ? publicUser(u) : null }); });
  route('POST', '/api/auth/forgot', async (c) => {
    needMail();
    if (!(await limit('forgot', c.ip, opts.signupLimitPerHour ?? 10, HOUR))) throw new HttpError(429, 'rate_limited', 'Too many attempts. Please try again later.');
    const b = await readJson(c.req);
    let devLink: string | undefined;
    if (emailOk(b.email)) {
      const u = db.users.find((x) => x.email === b.email.trim().toLowerCase());
      if (u) devLink = mail(u.email, 'Reset your Nutriora password', `/#/reset?token=${issueToken(u.id, 'reset', 3_600_000)}`);
    }
    ok(c, { ok: true, message: 'If that email has an account, a reset link is on its way.', devLink });
  });
  route('POST', '/api/auth/reset', async (c) => {
    const b = await readJson(c.req);
    if (!pwOk(b.password)) throw new HttpError(400, 'bad_password', 'Password must be at least 8 characters.');
    const u = useToken(b.token, 'reset');
    if (!u) throw new HttpError(400, 'bad_token', 'This reset link is invalid or has expired. Request a new one.');
    u.salt = randomBytes(16).toString('hex'); u.passHash = await hash(b.password, u.salt); u.confirmed = true;
    db.sessions = db.sessions.filter((s) => s.userId !== u.id); // sign out everywhere
    store.save(); ok(c, { ok: true });
  });
  // Google sign-in: OAuth 2.0 authorization code flow with PKCE + state.
  const b64url = (buf: Buffer) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const back = (c: Ctx, q: string) => { c.res.writeHead(302, { location: `/#/login?${q}` }); c.res.end(); };
  route('GET', '/api/auth/google/start', async (c) => {
    if (!googleReady) throw new HttpError(501, 'google_not_configured', 'Google sign-in isn’t set up on this server yet (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are missing).');
    const state = b64url(randomBytes(24)); const verifier = b64url(randomBytes(32));
    await store.putTemp(`oauth:${state}`, verifier, 10 * 60_000);
    const q = new URLSearchParams({ client_id: google.clientId!, redirect_uri: google.redirectUri, response_type: 'code', scope: 'openid email profile', state,
      code_challenge: b64url(createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', prompt: 'select_account' });
    c.res.writeHead(302, { location: `${google.authUrl}?${q}`, 'set-cookie': `nutriora_oauth=${state}; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=600${secure ? '; Secure' : ''}` }); c.res.end();
  });
  route('GET', '/api/auth/google/callback', async (c) => {
    const p = c.url.searchParams; const state = p.get('state') ?? ''; const code = p.get('code');
    const clear = `nutriora_oauth=; HttpOnly; SameSite=Lax; Path=/api/auth/google; Max-Age=0${secure ? '; Secure' : ''}`;
    if (p.get('error')) { c.res.setHeader('set-cookie', clear); return back(c, 'google=cancelled'); }
    const saved = await store.takeTemp(`oauth:${state}`);
    if (!googleReady || !code || !saved || parseCookies(c.req.headers.cookie).nutriora_oauth !== state) { c.res.setHeader('set-cookie', clear); return back(c, 'google=error'); }
    let claims: any;
    try {
      const r = await fetch(google.tokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(10_000),
        body: new URLSearchParams({ code, client_id: google.clientId!, client_secret: google.clientSecret!, redirect_uri: google.redirectUri, grant_type: 'authorization_code', code_verifier: saved }) });
      const j: any = await r.json();
      if (!r.ok || typeof j.id_token !== 'string') throw new Error('token');
      // The ID token came straight from Google's token endpoint over TLS with our client secret (OIDC §3.1.3.7), so we validate its claims.
      claims = JSON.parse(Buffer.from(j.id_token.split('.')[1], 'base64url').toString('utf8'));
    } catch { c.res.setHeader('set-cookie', clear); return back(c, 'google=error'); }
    const issOk = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
    const audOk = claims.aud === google.clientId || (Array.isArray(claims.aud) && claims.aud.includes(google.clientId));
    if (!issOk || !audOk || !(claims.exp * 1000 > Date.now()) || typeof claims.sub !== 'string' || !emailOk(claims.email) || claims.email_verified !== true) { c.res.setHeader('set-cookie', clear); return back(c, 'google=unverified'); }
    const email = String(claims.email).toLowerCase();
    let u = db.users.find((x) => x.googleSub === claims.sub) ?? db.users.find((x) => x.email === email);
    // Google verified this email, so linking is safe. A password set on a never-confirmed account could belong to
    // someone else who registered this address first, so it is dropped rather than switched on.
    if (u) { if (!u.confirmed) u.passHash = ''; u.googleSub = claims.sub; u.confirmed = true; }
    else { u = { id: randomUUID(), email, salt: randomBytes(16).toString('hex'), passHash: '', confirmed: true, createdAt: new Date().toISOString(), googleSub: claims.sub }; db.users.push(u); }
    store.save();
    const raw = randomBytes(32).toString('hex');
    db.sessions = db.sessions.filter((s) => s.expires > Date.now()); db.sessions.push({ hash: sha(raw), userId: u.id, expires: Date.now() + 30 * DAY }); store.save();
    c.res.writeHead(302, { location: '/#/', 'set-cookie': [cookie(raw, 30 * 86400), clear] }); c.res.end();
  });

  // account export / deletion
  route('GET', '/api/account/export', (c) => {
    const u = need(c); const f = <T extends { userId: string }>(a: T[]) => a.filter((x) => x.userId === u.id).map(({ userId: _u, ...r }) => r);
    ok(c, { account: { email: u.email, createdAt: u.createdAt }, avatar: u.avatar ?? null, hasPortrait: !!u.portrait, activities: f(db.activities), intake: f(db.intake), labs: f(db.labs), plans: f(db.plans) });
  });
  route('POST', '/api/account/delete', async (c) => {
    const u = need(c); const b = await readJson(c.req);
    const confirmed = u.passHash ? await passwordMatches(u, b.password) : typeof b.confirmEmail === 'string' && b.confirmEmail.trim().toLowerCase() === u.email;
    if (!confirmed) throw new HttpError(403, 'bad_credentials', u.passHash ? 'Password is incorrect.' : 'Type your account email to confirm.');
    if (u.portrait) await store.delBlob(u.portrait.file);
    db.users = db.users.filter((x) => x.id !== u.id); db.sessions = db.sessions.filter((s) => s.userId !== u.id); db.tokens = db.tokens.filter((t) => t.userId !== u.id);
    for (const k of ['activities', 'intake', 'labs', 'plans'] as const) (db as any)[k] = (db[k] as any[]).filter((r) => r.userId !== u.id);
    delete db.agent[u.id];
    store.save(); c.res.setHeader('set-cookie', cookie('', 0)); ok(c);
  });

  // wellness (every query is scoped to the signed-in user)
  route('GET', '/api/wellness/avatar', (c) => ok(c, { avatar: need(c).avatar ?? null }));
  route('PUT', '/api/wellness/avatar', async (c) => {
    const u = need(c); const v = validateAvatar(await readJson(c.req));
    if (!v.ok) throw new HttpError(400, 'invalid', v.error);
    u.avatar = v.value; store.save(); ok(c, { avatar: u.avatar });
  });
  function crud<K extends 'activities' | 'intake' | 'labs'>(path: string, key: K, validate: (v: any) => { ok: true; value: any } | { ok: false; error: string }, sort: (a: any, b: any) => number) {
    route('GET', `/api/wellness/${path}`, (c) => { const u = need(c); ok(c, { items: db[key].filter((r: any) => r.userId === u.id).map(({ userId: _u, ...r }: any) => r).sort(sort) }); });
    route('POST', `/api/wellness/${path}`, async (c) => {
      const u = need(c); const v = validate(await readJson(c.req));
      if (!v.ok) throw new HttpError(400, 'invalid', v.error);
      const rec = { id: randomUUID(), ...v.value }; (db[key] as any[]).push({ ...rec, userId: u.id }); store.save(); ok(c, { item: rec }, 201);
    });
    route('DELETE', `/api/wellness/${path}/:id`, (c) => {
      const u = need(c); const before = db[key].length;
      (db as any)[key] = (db[key] as any[]).filter((r) => !(r.id === c.params.id && r.userId === u.id));
      if (db[key].length === before) throw new HttpError(404, 'not_found', 'Not found.');
      store.save(); ok(c);
    });
  }
  crud('activities', 'activities', validateActivity, (a, b) => b.date.localeCompare(a.date));
  crud('intake', 'intake', validateIntake, (a, b) => b.date.localeCompare(a.date));
  crud('labs', 'labs', validateLab, (a, b) => b.date.localeCompare(a.date));
  route('GET', '/api/wellness/plans', (c) => { const u = need(c); ok(c, { items: db.plans.filter((p) => p.userId === u.id).map(({ userId: _u, ...r }) => r).sort((a, b) => b.createdAt.localeCompare(a.createdAt)) }); });
  route('POST', '/api/wellness/plans', async (c) => {
    const u = need(c); const b = await readJson(c.req, 200_000);
    const plan = parsePlan(JSON.stringify(b.plan ?? {})); const input = validatePlanInput({ ...b.input, adultConfirmed: true, consent: true });
    if (!plan || !input.ok) throw new HttpError(400, 'invalid', 'That plan could not be saved.');
    const { context: _c, ...safeInput } = input.value;
    const rec: SavedPlan = { id: randomUUID(), createdAt: new Date().toISOString(), title: String(b.title ?? 'Diet plan').slice(0, 80), input: safeInput, plan };
    db.plans.push({ ...rec, userId: u.id }); store.save(); ok(c, { item: rec }, 201);
  });
  route('DELETE', '/api/wellness/plans/:id', (c) => {
    const u = need(c); const n = db.plans.length;
    db.plans = db.plans.filter((p) => !(p.id === c.params.id && p.userId === u.id));
    if (db.plans.length === n) throw new HttpError(404, 'not_found', 'Not found.');
    store.save(); ok(c);
  });

  // private portraits (never served statically; always behind the session)
  const PORTRAIT_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  const decodeImage = (b: any): { buf: Buffer; mime: string } => {
    if (!b || typeof b.image !== 'string' || !PORTRAIT_TYPES[b.mime]) throw new HttpError(400, 'bad_image', 'Use a JPG, PNG or WebP image.');
    const buf = Buffer.from(b.image, 'base64');
    if (buf.length === 0 || buf.length > 10 * 1024 * 1024) throw new HttpError(413, 'too_large', 'Images must be under 10 MB.');
    return { buf, mime: b.mime };
  };
  route('GET', '/api/portrait', async (c) => {
    const u = need(c);
    const data = u.portrait ? await store.getBlob(u.portrait.file) : null;
    if (!u.portrait || !data) { c.res.writeHead(204, { 'cache-control': 'private, no-store' }); c.res.end(); return; } // none saved: not an error
    c.res.writeHead(200, { 'content-type': u.portrait.mime, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' });
    c.res.end(data);
  });
  route('PUT', '/api/portrait', async (c) => {
    const u = need(c); const { buf, mime } = decodeImage(await readJson(c.req, 16_000_000));
    if (u.portrait) await store.delBlob(u.portrait.file);
    const file = `${u.id}-${randomBytes(4).toString('hex')}.${PORTRAIT_TYPES[mime]}`;
    await store.putBlob(file, buf); u.portrait = { file, mime, updatedAt: new Date().toISOString() }; store.save(); ok(c);
  });
  route('DELETE', '/api/portrait', async (c) => {
    const u = need(c);
    if (u.portrait) { await store.delBlob(u.portrait.file); delete u.portrait; store.save(); }
    ok(c);
  });

  // AI (session required — the demo has none)
  const aiGuard = async (c: Ctx, name = 'ai', max = 30) => { const u = need(c); if (!(await limit(name, u.id, max, HOUR))) throw new HttpError(429, 'rate_limited', 'You have reached the hourly limit for this AI feature.'); return u; };
  route('POST', '/api/ai/meal', async (c) => {
    await aiGuard(c); const b = await readJson(c.req, 8_000_000);
    if (typeof b.image !== 'string' || !PORTRAIT_TYPES[b.mediaType]) throw new HttpError(400, 'bad_image', 'Use a JPG, PNG or WebP photo.');
    ok(c, await analyzeMeal(ai, b.image, b.mediaType));
  });
  route('POST', '/api/ai/label', async (c) => {
    await aiGuard(c); const b = await readJson(c.req, 8_000_000);
    if (typeof b.image !== 'string' || !PORTRAIT_TYPES[b.mediaType]) throw new HttpError(400, 'bad_image', 'Use a JPG, PNG or WebP photo of the label.');
    ok(c, await extractLabel(ai, b.image, b.mediaType));
  });
  route('POST', '/api/ai/labs', async (c) => {
    await aiGuard(c); const b = await readJson(c.req, 16_000_000);
    const okType = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(b.mediaType);
    if (typeof b.data !== 'string' || !okType) throw new HttpError(400, 'bad_file', 'Upload a JPG, PNG, WebP or PDF report.');
    if (Buffer.byteLength(b.data, 'base64') > 10 * 1024 * 1024) throw new HttpError(413, 'too_large', 'Reports must be under 10 MB.');
    ok(c, await extractLabs(ai, b.data, b.mediaType));
  });
  route('POST', '/api/ai/voice', async (c) => {
    await aiGuard(c); const b = await readJson(c.req, 20_000);
    if (typeof b.transcript !== 'string' || b.transcript.trim().length < 2) throw new HttpError(400, 'invalid', 'Say or type what you ate first.');
    ok(c, { items: await parseVoice(ai, b.transcript) });
  });
  route('POST', '/api/ai/plan', async (c) => {
    await aiGuard(c); const v = validatePlanInput(await readJson(c.req, 30_000));
    if (!v.ok) throw new HttpError(400, 'invalid', v.error);
    if (!ai.anthropicKey) throw new HttpError(503, 'ai_not_configured', 'AI features are not configured on this server (no ANTHROPIC_API_KEY).');
    const ctl = new AbortController(); c.req.on('close', () => ctl.abort());
    c.res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', connection: 'keep-alive' });
    const emit = (o: unknown) => c.res.write(`data: ${JSON.stringify(o)}\n\n`);
    try { await streamPlan(ai, v.value, (t) => emit({ type: 'delta', text: t }), ctl.signal); emit({ type: 'done' }); }
    catch (e) { if (!ctl.signal.aborted) { const he = e instanceof HttpError ? e : new HttpError(502, 'ai_error', 'The AI service returned an error. Nothing was saved.'); emit({ type: 'error', code: he.code, message: he.message }); } }
    c.res.end();
  });
  route('POST', '/api/ai/portrait', async (c) => {
    await aiGuard(c, 'portrait', 5); const b = await readJson(c.req, 16_000_000);
    if (b.adultConsent !== true) throw new HttpError(400, 'consent', 'Please confirm this is your own photo and that you are 18 or older.');
    const d = typeof b.description === 'string' ? b.description.trim() : '';
    if (d.length < 3 || d.length > 300) throw new HttpError(400, 'invalid', 'Describe the look you want in 3–300 characters.');
    const { buf, mime } = decodeImage(b);
    ok(c, await editPortrait(ai, buf, mime, d));
  });

  // Grocery agent (sandbox commerce)
  const states = live(() => store.data.agent);
  registerAgentRoutes({ route, need, readJson, ok, states, save: () => store.save() });
  // A long-running server has its own timer; serverless hosts call this once a day instead.
  const stopScheduler = serverless ? () => {} : startScheduler(store.data.agent, () => store.save(), opts.agentTickMs);
  route('GET', '/api/cron/agent', (c) => {
    const given = Buffer.from(c.req.headers.authorization ?? ''), want = Buffer.from(`Bearer ${cronSecret}`);
    if (!cronSecret || given.length !== want.length || !timingSafeEqual(given, want)) throw new HttpError(401, 'forbidden', 'Not allowed.');
    if (tickAgents(store.data.agent)) store.save();
    ok(c);
  });

  // Open Food Facts proxy (public; sets the User-Agent OFF asks for)
  const OFF_FIELDS = 'code,product_name,product_name_en,brands,quantity,serving_size,serving_quantity,nutriments';
  async function off(url: string): Promise<any> {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Nutriora/1.0 (nutrition diary; contact via app)' }, signal: AbortSignal.timeout(10_000) });
      if (!r.ok) throw new Error(String(r.status));
      return await r.json();
    } catch { throw new HttpError(502, 'off_unreachable', 'Could not reach the product database.'); }
  }
  const OFF_SAL = opts.offSearchBase ?? 'https://search.openfoodfacts.org';
  /** Ranked search (search-a-licious) → fetch each hit's nutrition; falls back to the legacy CGI search if the new service fails. */
  async function offSearch(q: string, page: number, worldwide: boolean): Promise<{ products: any[]; hasMore: boolean }> {
    const SIZE = 12;
    try {
      const query = worldwide ? q : `${q} countries_tags:"en:india"`;
      const r = await off(`${OFF_SAL}/search?${new URLSearchParams({ q: query, page_size: String(SIZE), page: String(page), fields: 'code' })}`);
      const codes: string[] = (r.hits ?? []).map((h: any) => String(h.code)).filter((c: string) => /^\d{6,14}$/.test(c));
      const full = await Promise.allSettled(codes.map((c) => off(`${OFF}/api/v2/product/${c}.json?fields=${OFF_FIELDS}`)));
      const products = full.flatMap((x) => (x.status === 'fulfilled' && x.value.status === 1 ? [mapOffProduct(x.value.product)] : [])).filter(Boolean);
      return { products, hasMore: page < (r.page_count ?? 1) };
    } catch (e) {
      if (opts.offSearchBase) throw e;
      const u = new URLSearchParams({ search_terms: q, search_simple: '1', action: 'process', json: '1', page_size: '24', page: String(page), fields: OFF_FIELDS });
      if (!worldwide) { u.set('tagtype_0', 'countries'); u.set('tag_contains_0', 'contains'); u.set('tag_0', 'india'); }
      const j = await off(`${OFF}/cgi/search.pl?${u}`);
      return { products: (j.products ?? []).map((p: OffProduct) => mapOffProduct(p)).filter(Boolean), hasMore: (j.products?.length ?? 0) >= 24 };
    }
  }
  route('GET', '/api/off/search', async (c) => {
    const q = (c.url.searchParams.get('q') ?? '').trim().slice(0, 100);
    if (q.length < 2) throw new HttpError(400, 'invalid', 'Type at least 2 characters.');
    const page = Math.max(1, Math.min(50, Number(c.url.searchParams.get('page')) || 1));
    const r = await offSearch(q.replace(/["\\]/g, ' '), page, c.url.searchParams.get('worldwide') === '1');
    ok(c, { ...r, page });
  });
  route('GET', '/api/off/barcode/:code', async (c) => {
    if (!/^\d{8,14}$/.test(c.params.code)) throw new HttpError(400, 'invalid', 'Barcodes are 8–14 digits.');
    const j = await off(`${OFF}/api/v2/product/${c.params.code}.json?fields=${OFF_FIELDS}`);
    const p = j.status === 1 ? mapOffProduct(j.product) : null;
    if (!p) throw new HttpError(404, 'not_found', 'No product with usable nutrition data was found for that barcode.');
    ok(c, { product: p });
  });

  // ── dispatcher ──
  const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2' };
  const fail = (res: ServerResponse, e: unknown) => {
    if (res.headersSent) { res.end(); return; }
    if (e instanceof HttpError) send(res, e.status, { error: e.message, code: e.code });
    else { console.error(e); send(res, 500, { error: 'Something went wrong on our side.', code: 'server' }); }
  };
  async function dispatch(ctx: Ctx) {
    const { req, res, url } = ctx;
    try {
      if (url.pathname.startsWith('/api/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') { // CSRF: same-origin only
          const origin = req.headers.origin;
          const host = (trustProxy && typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : req.headers.host) as string;
          if (origin && new URL(origin).host !== host) throw new HttpError(403, 'forbidden', 'Cross-site requests are not allowed.');
        }
        for (const r of routes) {
          if (r.method !== req.method) continue; const m = r.re.exec(url.pathname); if (!m) continue;
          r.keys.forEach((k, i) => (ctx.params[k] = decodeURIComponent(m[i + 1])));
          await r.h(ctx); return;
        }
        throw new HttpError(404, 'not_found', 'Not found.');
      }
      if (staticDir && existsSync(staticDir)) { // production: serve the built app
        let p = normalize(join(staticDir, decodeURIComponent(url.pathname))); if (!p.startsWith(staticDir)) p = join(staticDir, 'index.html');
        if (!existsSync(p) || statSync(p).isDirectory()) p = join(staticDir, 'index.html');
        res.writeHead(200, { 'content-type': MIME[extname(p)] ?? 'application/octet-stream', 'cache-control': p.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' });
        res.end(readFileSync(p)); return;
      }
      throw new HttpError(404, 'not_found', 'Not found.');
    } catch (e) { fail(res, e); }
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? '/', 'http://x');
    const forwarded = serverless ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() : '';
    const ctx: Ctx = { req, res, url, params: {}, ip: forwarded || req.socket.remoteAddress || 'unknown' };
    res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('referrer-policy', 'same-origin'); res.setHeader('x-frame-options', 'DENY');
    const path = url.pathname;
    // no records needed: health and the food database proxy
    const stateless = !path.startsWith('/api/') || path === '/api/health' || path.startsWith('/api/off/');
    if (!storageReady && !stateless) return fail(res, new HttpError(503, 'storage_not_configured', 'This site’s database isn’t connected yet.'));
    if (!store.remote || stateless) return dispatch(ctx);

    const reading = (req.method === 'GET' || req.method === 'HEAD') && !WRITING_GETS.includes(path);
    const lock = !reading && !path.startsWith('/api/ai/'); // AI calls are slow and only read
    // Hold the response until the data is written, so the next request is sure to see it. The plan stream goes straight out.
    const writeHead = res.writeHead, end = res.end;
    let head: unknown[] | null = null, tail: unknown[] | null = null;
    if (path !== '/api/ai/plan') {
      res.writeHead = ((...a: unknown[]) => { head = a; return res; }) as typeof res.writeHead;
      res.end = ((...a: unknown[]) => { tail = a; return res; }) as typeof res.end;
    }
    const restore = () => { res.writeHead = writeHead; res.end = end; };
    try {
      await store.run(lock, () => dispatch(ctx));
      restore();
      if (head) (writeHead as any).apply(res, head);
      if (tail) (end as any).apply(res, tail);
    } catch (e) { restore(); res.removeHeader('set-cookie'); fail(res, e); }
  }
  return { handle, close: stopScheduler };
}

export function createApp(opts: AppOptions = {}): Server {
  const app = createHandler(opts);
  const server = createServer((req, res) => void app.handle(req, res));
  server.on('close', app.close);
  return server;
}

function kvFromEnv(): KvConfig | undefined {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : undefined;
}

// run directly
if (process.argv[1]?.endsWith('server/index.ts') || process.argv[1]?.endsWith('server\\index.ts')) {
  try { process.loadEnvFile('.env'); } catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e; } // optional local settings
  const port = Number(process.env.PORT) || 8787;
  createApp().listen(port, () => console.log(`Nutriora API on :${port}`));
}
