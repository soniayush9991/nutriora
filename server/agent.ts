// Grocery agent service (sandbox commerce). All state is per signed-in user; every action is logged.
import { randomBytes, randomUUID } from 'node:crypto';
import { SANDBOX_STORES, sandboxCatalog } from '../src/data/sandboxStores.ts';
import {
  CONFIDENCE_GATE, DEFAULT_PREFS, DEFAULT_WALLET, addFill, briefing, buildLines, coldChain, daysLeft, decide, learnFromRunOut, progressOrder, scenarioFor, splitBaskets, stockNow,
  type AgentPrefs, type DietRule, type Order, type PantryItem, type PlanLine, type SoftPref, type Wallet,
} from '../src/domain/agent.ts';
import { NUTRIENT_KEYS, type NutrientKey } from '../src/domain/nutrients.ts';
import type { Ctx } from './http.ts';
import { HttpError } from './http.ts';

export interface PendingLine extends PlanLine { why: string; createdAt: string }
export interface AgentLog { at: string; text: string; kind: 'run' | 'order' | 'approval' | 'refund' | 'settings' | 'pantry' }
export interface AgentState {
  enabled: boolean; prefs: AgentPrefs; wallet: Wallet & { last4: string }; pantry: PantryItem[]; pending: PendingLine[]; orders: Order[];
  log: AgentLog[]; spend: { at: string; amount: number }[]; clockOffset: number; lastRunDay?: string; gaps: NutrientKey[]; briefing?: string;
}
const DAY = 86_400_000;
const dayKey = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const RULES: DietRule[] = ['vegetarian', 'eggetarian', 'vegan', 'jain', 'gluten_free', 'dairy_free', 'nut_free', 'no_seed_oils'];
const SOFTS: SoftPref[] = ['organic', 'local', 'low_packaging'];

export function newAgentState(): AgentState {
  return { enabled: false, prefs: { ...DEFAULT_PREFS, weights: { ...DEFAULT_PREFS.weights } }, wallet: { ...DEFAULT_WALLET, last4: '0000' }, pantry: [], pending: [], orders: [], log: [], spend: [], clockOffset: 0, gaps: [] };
}
const now = (s: AgentState) => Date.now() + s.clockOffset;
const log = (s: AgentState, text: string, kind: AgentLog['kind']) => { s.log = [{ at: new Date(now(s)).toISOString(), text, kind }, ...s.log].slice(0, 200); };
const spentSince = (s: AgentState, since: number) => s.spend.filter((x) => Date.parse(x.at) >= since).reduce((t, x) => t + x.amount, 0);
const monthStart = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime(); };

// ── validation ──
const num = (v: unknown, lo: number, hi: number, name: string) => { if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) throw new HttpError(400, 'invalid', `${name} must be between ${lo} and ${hi}.`); return v; };
export function validatePrefs(b: any, cur: AgentPrefs): AgentPrefs {
  const p = { ...cur, weights: { ...cur.weights } };
  if (b.rules !== undefined) { if (!Array.isArray(b.rules) || b.rules.some((r: any) => !RULES.includes(r))) throw new HttpError(400, 'invalid', 'Unknown diet rule.'); p.rules = [...new Set(b.rules as DietRule[])]; }
  if (b.soft !== undefined) { if (!Array.isArray(b.soft) || b.soft.some((r: any) => !SOFTS.includes(r))) throw new HttpError(400, 'invalid', 'Unknown preference.'); p.soft = [...new Set(b.soft as SoftPref[])]; }
  if (b.mode !== undefined) { if (!['supervised', 'semi', 'autopilot'].includes(b.mode)) throw new HttpError(400, 'invalid', 'Unknown mode.'); p.mode = b.mode; }
  if (b.paused !== undefined) p.paused = !!b.paused;
  if (b.weeklyBudget !== undefined) p.weeklyBudget = Math.round(num(b.weeklyBudget, 200, 100000, 'Weekly budget'));
  if (b.autoApproveLimit !== undefined) p.autoApproveLimit = Math.round(num(b.autoApproveLimit, 0, 50000, 'Auto-approve limit'));
  if (b.slot !== undefined) { if (!['morning', 'afternoon', 'evening'].includes(b.slot)) throw new HttpError(400, 'invalid', 'Unknown delivery slot.'); p.slot = b.slot; }
  if (b.leadDays !== undefined) p.leadDays = num(b.leadDays, 1, 7, 'Lead time');
  if (b.weights !== undefined) for (const k of ['freshness', 'price', 'delivery', 'carbon'] as const) if (b.weights[k] !== undefined) p.weights[k] = num(b.weights[k], 0, 5, `${k} weight`);
  return p;
}

// ── core actions ──
function checkout(s: AgentState, storeId: string, lines: PlanLine[], via: string): Order {
  const store = SANDBOX_STORES.find((x) => x.id === storeId)!; const t = now(s);
  const subtotal = lines.reduce((a, l) => a + l.choice.product.price * l.qty, 0); const fee = subtotal < store.freeAbove ? store.deliveryFee : 0; const total = subtotal + fee;
  // defence in depth: the "card" re-checks its own limits at payment time
  if (s.wallet.frozen) throw new HttpError(409, 'card_frozen', 'The virtual card is frozen.');
  if (!s.wallet.allowedMcc.includes(store.mcc)) throw new HttpError(409, 'mcc_blocked', `${store.name} isn’t an allowed merchant type for this card.`);
  if (total > s.wallet.perOrderCap) throw new HttpError(409, 'over_cap', `₹${total} is over the card’s per-order cap (₹${s.wallet.perOrderCap}).`);
  if (spentSince(s, monthStart(t)) + total > s.wallet.monthlyCap) throw new HttpError(409, 'over_cap', 'This would exceed the card’s monthly cap.');
  if (spentSince(s, t - 7 * DAY) + total > s.prefs.weeklyBudget) throw new HttpError(409, 'over_budget', `This would take you past your weekly budget (₹${s.prefs.weeklyBudget}).`);
  const id = randomUUID(); const last4 = String(1000 + (randomBytes(2).readUInt16BE() % 9000)); // single-use card number per order (sandbox)
  const order: Order = {
    id, storeId, storeName: store.name, placedAt: new Date(t).toISOString(), slot: s.prefs.slot, windowEnd: new Date(t + (store.etaMins + 60) * 60_000).toISOString(),
    lines: lines.map((l) => ({ sku: l.choice.product.sku, name: `${l.choice.product.name} (${l.choice.product.size})`, qty: l.qty, price: l.choice.product.price, pantryId: l.pantryId, chilled: l.choice.product.tags.includes('chilled') })),
    subtotal, fee, total, refunded: 0, cardLast4: last4, scenario: scenarioFor(id), status: 'placed', settled: false,
    events: [{ at: new Date(t).toISOString(), text: `Paid ₹${total} with single-use virtual card ••${last4} (sandbox)`, kind: 'status' }],
  };
  s.orders = [order, ...s.orders].slice(0, 100); s.spend.push({ at: order.placedAt, amount: total });
  for (const l of lines) { // learning: what you buy becomes your usual pick
    const it = s.pantry.find((p) => p.id === l.pantryId); if (it) { it.preferredSku = l.choice.product.sku; it.lastPrice = l.choice.product.price; }
  }
  log(s, `${via}: ordered ${lines.length} item${lines.length === 1 ? '' : 's'} from ${store.name} — ₹${total}`, 'order');
  return order;
}

export function refresh(s: AgentState) {
  const t = now(s);
  s.orders = s.orders.map((o) => {
    const before = o.refunded; const { order, deliveredLines } = progressOrder(o, t);
    if (order.refunded > before) { s.spend.push({ at: new Date(t).toISOString(), amount: -(order.refunded - before) }); log(s, `Refund ₹${order.refunded - before} from ${order.storeName} — handled by the agent`, 'refund'); }
    for (const l of deliveredLines) { const i = s.pantry.findIndex((p) => p.id === l.pantryId); if (i >= 0) s.pantry[i] = addFill(s.pantry[i], l.qty, t); }
    if (deliveredLines.length) log(s, `Delivered from ${order.storeName}; pantry updated`, 'order');
    return { ...order, temps: coldChain(order, t) };
  });
}

export function run(s: AgentState, gaps: NutrientKey[] | undefined, reason: string) {
  refresh(s); const t = now(s); if (gaps) s.gaps = gaps;
  const busy = new Set([...s.pending.map((p) => p.pantryId), ...s.orders.filter((o) => !o.settled).flatMap((o) => o.lines.map((l) => l.pantryId))].filter(Boolean) as string[]);
  const catalog = sandboxCatalog(dayKey(t));
  const pantry = s.pantry.filter((p) => !busy.has(p.id));
  const { lines, blocked } = buildLines({ pantry, catalog, stores: SANDBOX_STORES, prefs: s.prefs, now: t, gaps: s.pending.some((p) => p.kind === 'discovery') ? [] : s.gaps });
  const baskets = splitBaskets(lines, SANDBOX_STORES, catalog, s.prefs);
  const d = decide(baskets, s.prefs, s.wallet, spentSince(s, t - 7 * DAY), spentSince(s, monthStart(t)));
  const executed: Order[] = [];
  for (const b of baskets) {
    const auto = b.lines.filter((l) => d.autoLines.includes(l)); if (!auto.length) continue;
    try { executed.push(checkout(s, b.store.id, auto, reason === 'schedule' ? 'Morning run' : 'Agent run')); }
    catch (e) { for (const l of auto) d.askLines.push(l), (d.why[l.id] = (e as Error).message); }
  }
  const asks = d.askLines.map((l): PendingLine => ({ ...l, why: d.why[l.id] ?? 'Needs your approval', createdAt: new Date(t).toISOString() }));
  s.pending = [...s.pending.filter((p) => !asks.some((a) => a.pantryId && a.pantryId === p.pantryId)), ...asks];
  const low = s.pantry.filter((p) => daysLeft(p, t) <= s.prefs.leadDays + 2 && !busy.has(p.id)).map((p) => p.name);
  s.briefing = briefing({ executed, pending: s.pending.length, low, spent: spentSince(s, t - 7 * DAY), budget: s.prefs.weeklyBudget, paused: s.prefs.paused, slot: s.prefs.slot });
  s.lastRunDay = dayKey(t);
  log(s, `${reason === 'schedule' ? 'Morning run' : 'Run'}: ${lines.length} item${lines.length === 1 ? '' : 's'} needed, ${executed.length} order${executed.length === 1 ? '' : 's'} placed, ${asks.length} waiting for you${blocked.length ? `; ${blocked.length} couldn’t be sourced` : ''}`, 'run');
  for (const msg of blocked) log(s, msg, 'run');
}

export function approve(s: AgentState, ids: string[], choices: Record<string, string>) {
  refresh(s);
  const picked = s.pending.filter((p) => ids.includes(p.id));
  if (!picked.length) throw new HttpError(404, 'not_found', 'Those approvals are no longer waiting.');
  const catalog = sandboxCatalog(dayKey(now(s)));
  const lines = picked.map((p) => {
    const sku = choices[p.id]; if (!sku) return p;
    const opt = p.options.find((o) => o.product.sku === sku); if (!opt) throw new HttpError(400, 'invalid', 'That option isn’t available for this item.');
    return { ...p, choice: opt };
  });
  for (const l of lines) { const live = catalog.find((c) => c.sku === l.choice.product.sku); if (!live?.inStock) throw new HttpError(409, 'out_of_stock', `${l.choice.product.name} at that store just went out of stock — run the agent again for fresh options.`); }
  const byStore = new Map<string, PlanLine[]>(); for (const l of lines) byStore.set(l.choice.product.store, [...(byStore.get(l.choice.product.store) ?? []), l]);
  const orders = [...byStore].map(([sid, ls]) => checkout(s, sid, ls, 'You approved'));
  s.pending = s.pending.filter((p) => !ids.includes(p.id));
  for (const l of lines) if (l.kind === 'discovery') log(s, `You said yes to trying ${l.choice.product.name}`, 'approval');
  return orders;
}

// ── HTTP routes ──
type Route = (method: string, path: string, h: (c: Ctx) => Promise<void> | void) => void;
export function registerAgentRoutes(o: { route: Route; need: (c: Ctx) => { id: string }; readJson: (req: Ctx['req'], limit?: number) => Promise<any>; ok: (c: Ctx, body?: unknown, status?: number) => void; states: Record<string, AgentState>; save: () => void }) {
  const { route, need, readJson, ok, states, save } = o;
  const get = (uid: string) => (states[uid] ??= newAgentState());
  const view = (s: AgentState) => {
    const t = now(s);
    return {
      enabled: s.enabled, prefs: s.prefs, wallet: { ...s.wallet, cardLabel: `Nutriora sandbox card ••${s.wallet.last4}` }, now: new Date(t).toISOString(), sandbox: true, confidenceGate: CONFIDENCE_GATE,
      pantry: s.pantry.map((p) => ({ ...p, stockNow: Math.round(stockNow(p, t) * 100) / 100, daysLeft: Number.isFinite(daysLeft(p, t)) ? Math.round(daysLeft(p, t) * 10) / 10 : null })),
      pending: s.pending, orders: s.orders, log: s.log.slice(0, 60), briefing: s.briefing ?? null,
      spend: { week: Math.round(spentSince(s, t - 7 * DAY)), month: Math.round(spentSince(s, monthStart(t))) }, stores: SANDBOX_STORES,
    };
  };
  const gapsFrom = (b: any): NutrientKey[] | undefined => (Array.isArray(b?.gaps) ? b.gaps.filter((g: any) => NUTRIENT_KEYS.includes(g)).slice(0, 6) : undefined);
  const pantryItem = (b: any, t: number): PantryItem => {
    const cat = typeof b.category === 'string' && sandboxCatalog(dayKey(t)).some((p) => p.category === b.category) ? b.category : null;
    if (!cat) throw new HttpError(400, 'invalid', 'Pick a staple from the list.');
    const dailyUse = num(b.dailyUse, 0.01, 10, 'Use per day'); const days = num(b.daysOnHand ?? 3, 0, 60, 'Days on hand');
    return { id: randomUUID(), name: String(b.name ?? cat).slice(0, 40), category: cat, dailyUse, stock: dailyUse * days, stockAt: new Date(t).toISOString(), packsPerOrder: Math.round(num(b.packsPerOrder ?? 1, 1, 10, 'Packs per order')), fills: [] };
  };

  route('GET', '/api/agent', (c) => { const s = get(need(c).id); refresh(s); save(); ok(c, view(s)); });
  route('GET', '/api/agent/catalog', (c) => { const s = get(need(c).id); ok(c, { stores: SANDBOX_STORES, products: sandboxCatalog(dayKey(now(s))) }); });
  route('POST', '/api/agent/setup', async (c) => {
    const s = get(need(c).id); const b = await readJson(c.req); const t = now(s);
    s.prefs = validatePrefs(b.prefs ?? {}, s.prefs);
    if (!Array.isArray(b.staples) || !b.staples.length || b.staples.length > 40) throw new HttpError(400, 'invalid', 'Choose at least one staple.');
    s.pantry = b.staples.map((x: any) => pantryItem(x, t)); s.wallet.last4 = String(1000 + (randomBytes(2).readUInt16BE() % 9000));
    s.enabled = true; log(s, `Agent set up in ${s.prefs.mode} mode with ${s.pantry.length} staples`, 'settings');
    run(s, gapsFrom(b), 'setup'); save(); ok(c, view(s));
  });
  route('PUT', '/api/agent/prefs', async (c) => {
    const s = get(need(c).id); const b = await readJson(c.req); const before = s.prefs; s.prefs = validatePrefs(b, s.prefs);
    if (before.paused !== s.prefs.paused) log(s, s.prefs.paused ? 'You paused the agent' : 'You resumed the agent', 'settings');
    else if (before.mode !== s.prefs.mode) log(s, `Autonomy changed to ${s.prefs.mode}`, 'settings'); else log(s, 'Preferences updated', 'settings');
    save(); ok(c, view(s));
  });
  route('PUT', '/api/agent/wallet', async (c) => {
    const s = get(need(c).id); const b = await readJson(c.req);
    if (b.frozen !== undefined) { s.wallet.frozen = !!b.frozen; log(s, s.wallet.frozen ? 'You froze the virtual card' : 'You unfroze the virtual card', 'settings'); }
    if (b.perOrderCap !== undefined) s.wallet.perOrderCap = Math.round(num(b.perOrderCap, 100, 50000, 'Per-order cap'));
    if (b.monthlyCap !== undefined) s.wallet.monthlyCap = Math.round(num(b.monthlyCap, 500, 200000, 'Monthly cap'));
    save(); ok(c, view(s));
  });
  route('POST', '/api/agent/pantry', async (c) => { const s = get(need(c).id); const it = pantryItem(await readJson(c.req), now(s)); s.pantry.push(it); log(s, `Added ${it.name} to your staples`, 'pantry'); save(); ok(c, view(s), 201); });
  route('PATCH', '/api/agent/pantry/:id', async (c) => {
    const s = get(need(c).id); const b = await readJson(c.req); const i = s.pantry.findIndex((p) => p.id === c.params.id); const t = now(s);
    if (i < 0) throw new HttpError(404, 'not_found', 'Staple not found.');
    let it = s.pantry[i];
    if (b.ranOut === true) { it = learnFromRunOut(it, t); log(s, `${it.name} ran out — pace updated to ${Math.round(it.dailyUse * 100) / 100} packs/day`, 'pantry'); }
    if (b.dailyUse !== undefined) it = { ...it, stock: stockNow(it, t), stockAt: new Date(t).toISOString(), dailyUse: num(b.dailyUse, 0.01, 10, 'Use per day') };
    if (b.daysOnHand !== undefined) it = { ...it, stock: it.dailyUse * num(b.daysOnHand, 0, 60, 'Days on hand'), stockAt: new Date(t).toISOString() };
    if (b.packsPerOrder !== undefined) it = { ...it, packsPerOrder: Math.round(num(b.packsPerOrder, 1, 10, 'Packs per order')) };
    s.pantry[i] = it; save(); ok(c, view(s));
  });
  route('DELETE', '/api/agent/pantry/:id', (c) => { const s = get(need(c).id); s.pantry = s.pantry.filter((p) => p.id !== c.params.id); s.pending = s.pending.filter((p) => p.pantryId !== c.params.id); save(); ok(c, view(s)); });
  route('POST', '/api/agent/run', async (c) => { const s = get(need(c).id); if (!s.enabled) throw new HttpError(409, 'not_setup', 'Set up the agent first.'); run(s, gapsFrom(await readJson(c.req)), 'manual'); save(); ok(c, view(s)); });
  route('POST', '/api/agent/approve', async (c) => {
    const s = get(need(c).id); const b = await readJson(c.req);
    if (!Array.isArray(b.ids) || !b.ids.every((x: any) => typeof x === 'string')) throw new HttpError(400, 'invalid', 'Nothing selected.');
    approve(s, b.ids, typeof b.choices === 'object' && b.choices ? b.choices : {}); save(); ok(c, view(s));
  });
  route('POST', '/api/agent/decline', async (c) => {
    const s = get(need(c).id); const b = await readJson(c.req); const ids: string[] = Array.isArray(b.ids) ? b.ids : [];
    const gone = s.pending.filter((p) => ids.includes(p.id)); s.pending = s.pending.filter((p) => !ids.includes(p.id));
    for (const g of gone) log(s, `You declined ${g.kind === 'discovery' ? 'trying ' : ''}${g.choice.product.name}`, 'approval');
    save(); ok(c, view(s));
  });
  route('POST', '/api/agent/sandbox/advance', async (c) => { const s = get(need(c).id); const b = await readJson(c.req); s.clockOffset += num(b.minutes, 1, 4320, 'Minutes') * 60_000; refresh(s); save(); ok(c, view(s)); });
  route('POST', '/api/agent/reset', (c) => { const u = need(c); states[u.id] = newAgentState(); save(); ok(c, view(states[u.id])); });
}

/** Morning check-up: once a day after 7 am (sandbox clock), for every enabled, unpaused agent. Also moves orders along. */
export function tickAgents(states: Record<string, AgentState>): boolean {
  let changed = false;
  for (const s of Object.values(states)) {
    if (!s.enabled) continue;
    const t = now(s);
    if (!s.prefs.paused && s.lastRunDay !== dayKey(t) && new Date(t).getHours() >= 7) { run(s, undefined, 'schedule'); changed = true; }
    else { const before = JSON.stringify(s.orders); refresh(s); if (JSON.stringify(s.orders) !== before) changed = true; }
  }
  return changed;
}

/** Timer for a long-running server. */
export function startScheduler(states: Record<string, AgentState>, save: () => void, everyMs = 5 * 60_000) {
  const h = setInterval(() => { if (tickAgents(states)) save(); }, everyMs); h.unref?.();
  return () => clearInterval(h);
}
