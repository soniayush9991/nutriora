// Nutriora grocery agent — pure decision engine (no I/O). Shared by the server and tests.
// Pillars: 1 preference graph · 2 multi-store scoring & basket split · 3 checkout · 4 human-in-the-loop · 5 post-order care.
import type { NutrientKey } from './nutrients';

export type DietRule = 'vegetarian' | 'eggetarian' | 'vegan' | 'jain' | 'gluten_free' | 'dairy_free' | 'nut_free' | 'no_seed_oils';
export type SoftPref = 'organic' | 'local' | 'low_packaging';
export type AutonomyMode = 'supervised' | 'semi' | 'autopilot';
export type Slot = 'morning' | 'afternoon' | 'evening';

export const DIET_RULES: { id: DietRule; label: string }[] = [
  { id: 'vegetarian', label: 'Vegetarian' }, { id: 'eggetarian', label: 'Eggetarian' }, { id: 'vegan', label: 'Vegan' }, { id: 'jain', label: 'Jain' },
  { id: 'gluten_free', label: 'Gluten-free' }, { id: 'dairy_free', label: 'Dairy-free' }, { id: 'nut_free', label: 'Nut-free' }, { id: 'no_seed_oils', label: 'No seed oils' },
];
export const SOFT_PREFS: { id: SoftPref; label: string }[] = [{ id: 'organic', label: 'Organic first' }, { id: 'local', label: 'Local farms first' }, { id: 'low_packaging', label: 'Less packaging' }];
export const MODES: { id: AutonomyMode; label: string; level: number; blurb: string }[] = [
  { id: 'supervised', label: 'Supervised', level: 30, blurb: 'I prepare baskets and suggest swaps; you approve every order.' },
  { id: 'semi', label: 'Semi-autonomous', level: 70, blurb: 'Routine staples under your auto-approve limit order themselves; new, swapped or pricier items ask first.' },
  { id: 'autopilot', label: 'Full autopilot', level: 100, blurb: 'I handle weekly groceries within your budget and diet rules; you hear about deliveries. New foods still ask.' },
];
export const CONFIDENCE_GATE = 92;

export interface Weights { freshness: number; price: number; delivery: number; carbon: number }
export interface AgentPrefs {
  rules: DietRule[]; soft: SoftPref[]; mode: AutonomyMode; paused: boolean;
  weeklyBudget: number; autoApproveLimit: number; // ₹
  slot: Slot; leadDays: number; weights: Weights;
}
export const DEFAULT_PREFS: AgentPrefs = { rules: [], soft: [], mode: 'semi', paused: false, weeklyBudget: 3000, autoApproveLimit: 1200, slot: 'evening', leadDays: 2, weights: { freshness: 3, price: 3, delivery: 2, carbon: 1 } };

export interface Store { id: string; name: string; kind: 'local' | 'organic' | 'general'; deliveryFee: number; freeAbove: number; slots: Slot[]; etaMins: number; mcc: string }
export interface Product {
  sku: string; store: string; category: string; name: string; brand: string; size: string;
  price: number; mrp: number; inStock: boolean; freshness: number /* 0–1 */; carbonKg: number;
  tags: string[]; // meat fish egg dairy gluten nuts seed_oil root_veg honey organic local plastic_free chilled
  highlights: NutrientKey[]; // nutrients this product is a notable source of
}
export interface PantryItem {
  id: string; name: string; category: string; preferredSku?: string;
  dailyUse: number; // packs per day (learned)
  stock: number; stockAt: string; // packs on hand as of stockAt (ISO)
  packsPerOrder: number; lastPrice?: number; fills: { at: string; packs: number }[];
}

// ── 1. preference graph: hard invariants ──
const BLOCKS: Record<DietRule, string[]> = {
  vegetarian: ['meat', 'fish', 'egg'], eggetarian: ['meat', 'fish'], vegan: ['meat', 'fish', 'egg', 'dairy', 'honey'],
  jain: ['meat', 'fish', 'egg', 'root_veg'], gluten_free: ['gluten'], dairy_free: ['dairy'], nut_free: ['nuts'], no_seed_oils: ['seed_oil'],
};
/** The hard rule a product breaks, or null. Hard rules are never traded off against price or score. */
export function violation(p: Product, rules: DietRule[]): DietRule | null {
  for (const r of rules) if (BLOCKS[r].some((t) => p.tags.includes(t))) return r;
  return null;
}

// ── consumption velocity ──
const DAY = 86_400_000;
export function stockNow(it: PantryItem, now: number): number { return Math.max(0, it.stock - it.dailyUse * ((now - Date.parse(it.stockAt)) / DAY)); }
export function daysLeft(it: PantryItem, now: number): number { return it.dailyUse > 0 ? stockNow(it, now) / it.dailyUse : Infinity; }
/** When a pack runs out, learn the real pace from the last fill (exponentially weighted, so one odd week doesn't swing it). */
export function learnFromRunOut(it: PantryItem, now: number): PantryItem {
  const last = it.fills[it.fills.length - 1];
  if (!last) return { ...it, stock: 0, stockAt: new Date(now).toISOString() };
  const days = Math.max(0.5, (now - Date.parse(last.at)) / DAY);
  const observed = last.packs / days;
  return { ...it, dailyUse: Math.round((0.6 * it.dailyUse + 0.4 * observed) * 1000) / 1000, stock: 0, stockAt: new Date(now).toISOString() };
}
export function addFill(it: PantryItem, packs: number, now: number): PantryItem {
  return { ...it, stock: stockNow(it, now) + packs, stockAt: new Date(now).toISOString(), fills: [...it.fills.slice(-9), { at: new Date(now).toISOString(), packs }] };
}
export const needsRestock = (it: PantryItem, now: number, leadDays: number) => daysLeft(it, now) <= leadDays;

// ── 2. scoring ──
export interface Scored { product: Product; score: number; parts: { freshness: number; price: number; delivery: number; carbon: number; soft: number } }
/** Score = w1·freshness + w2·price + w3·delivery − w4·carbon (+ soft-preference bonus), scaled to 0–100 within the candidate set. */
export function scoreCandidates(cands: Product[], stores: Store[], prefs: AgentPrefs): Scored[] {
  if (!cands.length) return [];
  const prices = cands.map((c) => c.price); const lo = Math.min(...prices), hi = Math.max(...prices);
  const maxC = Math.max(...cands.map((c) => c.carbonKg), 0.0001);
  const w = prefs.weights; const wsum = w.freshness + w.price + w.delivery || 1;
  return cands.map((p) => {
    const st = stores.find((s) => s.id === p.store)!;
    const parts = {
      freshness: p.freshness,
      price: hi === lo ? 1 : 1 - (p.price - lo) / (hi - lo),
      delivery: st.slots.includes(prefs.slot) ? 1 : 0.4,
      carbon: p.carbonKg / maxC,
      soft: prefs.soft.reduce((s, sp) => s + (p.tags.includes(sp === 'low_packaging' ? 'plastic_free' : sp) ? 0.08 : 0), 0),
    };
    const raw = (w.freshness * parts.freshness + w.price * parts.price + w.delivery * parts.delivery - w.carbon * parts.carbon * 0.5) / wsum + parts.soft;
    return { product: p, score: Math.round(Math.max(0, Math.min(1, raw)) * 100), parts };
  }).sort((a, b) => b.score - a.score || a.product.price - b.product.price);
}

// ── plan lines ──
export type LineKind = 'routine' | 'new_choice' | 'price_change' | 'substitution' | 'discovery';
export interface PlanLine {
  id: string; pantryId?: string; kind: LineKind; label: string; qty: number;
  choice: Scored; options: Scored[]; // options: alternatives for substitutions (max 2) / choice-first for others
  confidence: number; reasons: string[];
}
let lineSeq = 0; const lid = () => `ln${Date.now().toString(36)}${(++lineSeq).toString(36)}`;

export interface PlanInput { pantry: PantryItem[]; catalog: Product[]; stores: Store[]; prefs: AgentPrefs; now: number; gaps?: NutrientKey[] }
export function buildLines({ pantry, catalog, stores, prefs, now, gaps = [] }: PlanInput): { lines: PlanLine[]; blocked: string[] } {
  const lines: PlanLine[] = []; const blocked: string[] = [];
  for (const it of pantry) {
    if (!needsRestock(it, now, prefs.leadDays)) continue;
    const ok = catalog.filter((p) => p.category === it.category && !violation(p, prefs.rules));
    const avail = ok.filter((p) => p.inStock);
    if (!avail.length) { blocked.push(`${it.name}: nothing in stock that fits your diet rules`); continue; }
    const scored = scoreCandidates(avail, stores, prefs);
    const pref = it.preferredSku ? scored.find((s) => s.product.sku === it.preferredSku) : undefined;
    const prefExists = it.preferredSku ? ok.some((p) => p.sku === it.preferredSku) : false;
    const base = { id: lid(), pantryId: it.id, label: it.name, qty: it.packsPerOrder };
    if (pref) {
      const spike = it.lastPrice && pref.product.price > it.lastPrice * 1.15;
      lines.push({ ...base, kind: spike ? 'price_change' : 'routine', choice: pref, options: [pref], confidence: spike ? 80 : 97,
        reasons: spike ? [`Price rose from ₹${it.lastPrice} to ₹${pref.product.price}`] : ['Your usual pick, in stock'] });
    } else if (prefExists) {
      const alts = scored.slice(0, 2);
      lines.push({ ...base, kind: 'substitution', choice: alts[0], options: alts, confidence: 60, reasons: ['Your usual pick is out of stock — choose a swap'] });
    } else {
      const margin = scored.length > 1 ? (scored[0].score - scored[1].score) / 100 : 0.2;
      lines.push({ ...base, kind: 'new_choice', choice: scored[0], options: scored.slice(0, 3), confidence: Math.min(91, Math.round(70 + 100 * margin)),
        reasons: ['No usual pick yet — best match by your weights'] });
    }
  }
  // taste discovery: one suggestion for a nutrient that's often under target, never in the pantry already
  const have = new Set(pantry.map((p) => p.category));
  for (const g of gaps) {
    const cands = catalog.filter((p) => p.inStock && p.highlights.includes(g) && !have.has(p.category) && !violation(p, prefs.rules));
    if (!cands.length) continue;
    const best = scoreCandidates(cands, stores, prefs)[0];
    lines.push({ id: lid(), kind: 'discovery', label: best.product.name, qty: 1, choice: best, options: [best], confidence: 50,
      reasons: [`A good source of ${g === 'fiber' ? 'fibre' : g} — often below your target lately`] });
    break;
  }
  return { lines, blocked };
}

// ── 2b. basket split across stores ──
export interface Basket { store: Store; lines: PlanLine[]; subtotal: number; fee: number; total: number }
const RUPEES_PER_POINT = 2; // how much 1 score point is worth when trading price against quality
/** Try every subset of stores; each line takes its best option within the subset. Minimise price + fees − value of quality. */
export function splitBaskets(lines: PlanLine[], stores: Store[], catalog: Product[], prefs: AgentPrefs): Basket[] {
  if (!lines.length) return [];
  const ids = stores.map((s) => s.id); let best: { cost: number; baskets: Basket[] } | null = null;
  for (let mask = 1; mask < 1 << ids.length; mask++) {
    const allowed = ids.filter((_, i) => mask & (1 << i));
    const assigned: PlanLine[] = []; let feasible = true;
    for (const ln of lines) {
      if (ln.kind !== 'new_choice') { // routine/substitution/discovery keep their chosen product (its store is fixed)
        if (!allowed.includes(ln.choice.product.store)) { feasible = false; break; }
        assigned.push(ln); continue;
      }
      const opts = ln.options.filter((o) => allowed.includes(o.product.store));
      if (!opts.length) { feasible = false; break; }
      const pick = opts.reduce((a, b) => (b.product.price - RUPEES_PER_POINT * b.score < a.product.price - RUPEES_PER_POINT * a.score ? b : a));
      assigned.push({ ...ln, choice: pick });
    }
    if (!feasible) continue;
    const baskets = allowed.map((sid) => {
      const store = stores.find((s) => s.id === sid)!; const ls = assigned.filter((l) => l.choice.product.store === sid);
      const subtotal = ls.reduce((t, l) => t + l.choice.product.price * l.qty, 0);
      const fee = ls.length && subtotal < store.freeAbove ? store.deliveryFee : 0;
      return { store, lines: ls, subtotal, fee, total: subtotal + fee };
    }).filter((b) => b.lines.length);
    const cost = baskets.reduce((t, b) => t + b.total - RUPEES_PER_POINT * b.lines.reduce((s, l) => s + l.choice.score, 0), 0);
    if (!best || cost < best.cost) best = { cost, baskets };
  }
  void catalog; void prefs;
  return best?.baskets ?? [];
}

// ── 4. human-in-the-loop governance ──
export interface Wallet { frozen: boolean; perOrderCap: number; monthlyCap: number; allowedMcc: string[] }
export const DEFAULT_WALLET: Wallet = { frozen: false, perOrderCap: 2500, monthlyCap: 12000, allowedMcc: ['5411', '5499'] };
export interface Decision { autoLines: PlanLine[]; askLines: PlanLine[]; why: Record<string, string> }
/** Which lines may execute without a tap. Hard limits (pause, frozen card, budget, caps) always win over the mode. */
export function decide(baskets: Basket[], prefs: AgentPrefs, wallet: Wallet, spentThisWeek: number, spentThisMonth: number): Decision {
  const all = baskets.flatMap((b) => b.lines); const why: Record<string, string> = {};
  const hardStop = prefs.paused ? 'Agent is paused' : wallet.frozen ? 'Virtual card is frozen' : null;
  // pass 1: per-line eligibility by mode and confidence
  const eligible = new Set<PlanLine>();
  for (const l of all) {
    if (hardStop) { why[l.id] = hardStop; continue; }
    if (l.kind === 'discovery') { why[l.id] = 'New food — needs your permission'; continue; }
    if (prefs.mode === 'supervised') { why[l.id] = 'Supervised mode — you approve every order'; continue; }
    if (prefs.mode === 'autopilot') {
      if (l.kind === 'substitution' && l.choice.score < 80) { why[l.id] = 'Swap isn’t a close enough match'; continue; }
      eligible.add(l); continue;
    }
    if (l.confidence < CONFIDENCE_GATE) { why[l.id] = l.kind === 'substitution' ? 'Usual pick out of stock' : l.kind === 'price_change' ? 'Price went up' : 'Confidence below 92%'; continue; }
    eligible.add(l);
  }
  // pass 2: money limits apply to what would actually be charged without a tap
  let week = spentThisWeek, month = spentThisMonth;
  for (const b of baskets) {
    const auto = b.lines.filter((l) => eligible.has(l)); if (!auto.length) continue;
    const sub = auto.reduce((t, l) => t + l.choice.product.price * l.qty, 0); const charge = sub + (sub < b.store.freeAbove ? b.store.deliveryFee : 0);
    const limit = charge > wallet.perOrderCap ? `Order over the card’s per-order cap (₹${wallet.perOrderCap})`
      : prefs.mode === 'semi' && charge > prefs.autoApproveLimit ? `Order over your auto-approve limit (₹${prefs.autoApproveLimit})`
      : week + charge > prefs.weeklyBudget ? `Would go over your weekly budget (₹${prefs.weeklyBudget})`
      : month + charge > wallet.monthlyCap ? 'Would go over the card’s monthly cap' : null;
    if (limit) { for (const l of auto) { eligible.delete(l); why[l.id] = limit; } continue; }
    week += charge; month += charge;
  }
  const autoLines = all.filter((l) => eligible.has(l));
  return { autoLines, askLines: all.filter((l) => !eligible.has(l)), why };
}

// ── 5. orders & post-order care (sandbox timeline) ──
export type OrderStatus = 'placed' | 'packed' | 'out_for_delivery' | 'delivered' | 'delayed' | 'resolved';
export interface OrderEvent { at: string; text: string; kind: 'status' | 'agent' | 'refund' }
export interface Order {
  id: string; storeId: string; storeName: string; placedAt: string; slot: Slot; windowEnd: string;
  lines: { sku: string; name: string; qty: number; price: number; pantryId?: string; chilled: boolean }[];
  subtotal: number; fee: number; total: number; refunded: number; cardLast4: string; scenario: 'on_time' | 'late' | 'missing_item';
  status: OrderStatus; events: OrderEvent[]; temps?: number[]; settled: boolean;
}
export const scenarioFor = (id: string): Order['scenario'] => { let h = 0; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 5 === 0 ? 'late' : h % 7 === 0 ? 'missing_item' : 'on_time'; };
const MIN = 60_000;
/** Advance an order to `now`: status changes, and the agent's own customer-service actions when something goes wrong. */
export function progressOrder(o: Order, now: number): { order: Order; deliveredLines: Order['lines'] } {
  if (o.settled) return { order: o, deliveredLines: [] };
  const t0 = Date.parse(o.placedAt); const end = Date.parse(o.windowEnd); const ev = [...o.events]; let { status, refunded } = o; let settled = false;
  const add = (at: number, text: string, kind: OrderEvent['kind'] = 'status') => { if (!ev.some((e) => e.text === text)) ev.push({ at: new Date(at).toISOString(), text, kind }); };
  let delivered: Order['lines'] = [];
  if (now >= t0 + 15 * MIN) { status = 'packed'; add(t0 + 15 * MIN, 'Packed by the store'); }
  if (now >= t0 + 40 * MIN) { status = 'out_for_delivery'; add(t0 + 40 * MIN, 'Out for delivery'); }
  const arrive = o.scenario === 'late' ? end + 50 * MIN : end - 20 * MIN;
  if (o.scenario === 'late' && now > end) {
    status = 'delayed'; add(end, 'Missed the delivery window');
    add(end + MIN, `Agent contacted ${o.storeName} support: delivery fee of ₹${o.fee} refunded and a priority slot booked`, 'agent');
    if (o.fee > 0 && !o.events.some((e) => e.kind === 'refund')) { refunded += o.fee; add(end + MIN, `Refund ₹${o.fee} to card ••${o.cardLast4}`, 'refund'); }
  }
  if (now >= arrive) {
    status = 'delivered'; add(arrive, 'Delivered');
    delivered = o.lines;
    if (o.scenario === 'missing_item' && o.lines.length) {
      const miss = o.lines[o.lines.length - 1]; delivered = o.lines.slice(0, -1);
      add(arrive + MIN, `${miss.name} was missing — agent filed a claim with ${o.storeName}`, 'agent');
      refunded += miss.price * miss.qty; add(arrive + 2 * MIN, `Refund ₹${miss.price * miss.qty} for ${miss.name} to card ••${o.cardLast4}`, 'refund');
      add(arrive + 2 * MIN, `${miss.name} left on your restock list for the next run`, 'agent');
    }
    if (o.scenario !== 'on_time') status = 'resolved';
    settled = true;
  }
  ev.sort((a, b) => a.at.localeCompare(b.at));
  return { order: { ...o, status, refunded, events: ev, settled }, deliveredLines: settled ? delivered : [] };
}
/** Cold-chain readings for chilled items: in-transit temperatures (°C) sampled every 10 min, sandbox data. */
export function coldChain(o: Order, now: number): number[] {
  if (!o.lines.some((l) => l.chilled)) return [];
  const t0 = Date.parse(o.placedAt) + 40 * MIN; const n = Math.max(0, Math.min(12, Math.floor((now - t0) / (10 * MIN))));
  let h = 0; for (const ch of o.id) h = (h * 17 + ch.charCodeAt(0)) >>> 0;
  return Array.from({ length: n }, (_, i) => Math.round((3.2 + ((h >>> i) % 13) / 10) * 10) / 10);
}

// ── briefing ──
export function briefing(args: { executed: Order[]; pending: number; low: string[]; spent: number; budget: number; paused: boolean; slot: Slot }): string {
  if (args.paused) return 'The agent is paused. Nothing will be ordered until you resume it.';
  const parts: string[] = [];
  if (args.executed.length) {
    const total = args.executed.reduce((t, o) => t + o.total, 0);
    parts.push(`Reordered ${args.executed.reduce((t, o) => t + o.lines.length, 0)} item${args.executed.reduce((t, o) => t + o.lines.length, 0) === 1 ? '' : 's'} for this ${args.slot}. Basket ₹${Math.round(total).toLocaleString('en-IN')} across ${args.executed.length} store${args.executed.length === 1 ? '' : 's'}.`);
  } else parts.push('Nothing needed ordering automatically today.');
  if (args.pending) parts.push(`${args.pending} item${args.pending === 1 ? ' needs' : 's need'} a quick tap from you.`);
  if (args.low.length) parts.push(`Running low soon: ${args.low.slice(0, 3).join(', ')}.`);
  parts.push(`This week: ₹${Math.round(args.spent).toLocaleString('en-IN')} of ₹${args.budget.toLocaleString('en-IN')}.`);
  return parts.join(' ');
}
