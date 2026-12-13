import { describe, expect, it } from 'vitest';
import { CATEGORIES, SANDBOX_STORES, sandboxCatalog } from '../src/data/sandboxStores';
import {
  DEFAULT_PREFS, DEFAULT_WALLET, DIET_RULES, addFill, buildLines, coldChain, daysLeft, decide, learnFromRunOut, progressOrder, scenarioFor, splitBaskets, violation,
  type AgentPrefs, type DietRule, type Order, type PantryItem, type Product,
} from '../src/domain/agent';

const NOW = Date.parse('2026-12-14T07:00:00');
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const allIn = (cat: Product[]) => cat.map((p) => ({ ...p, inStock: true }));
const CAT = allIn(sandboxCatalog('2026-12-14'));
const item = (category: string, o: Partial<PantryItem> = {}): PantryItem => ({ id: `p-${category}`, name: category, category, dailyUse: 0.5, stock: 0.5, stockAt: day(0), packsPerOrder: 1, fills: [], ...o });
const prefs = (o: Partial<AgentPrefs> = {}): AgentPrefs => ({ ...DEFAULT_PREFS, ...o });

describe('preference graph: hard diet rules', () => {
  const p = (category: string) => CAT.find((x) => x.category === category)!;
  it('blocks the right foods', () => {
    expect(violation(p('eggs'), ['vegetarian'])).toBe('vegetarian');
    expect(violation(p('eggs'), ['eggetarian'])).toBeNull();
    expect(violation(p('onion'), ['jain'])).toBe('jain');
    expect(violation(p('curd'), ['vegan'])).toBe('vegan');
    expect(violation(p('honey'), ['vegan'])).toBe('vegan');
    expect(violation(p('peanut_oil'), ['no_seed_oils'])).toBe('no_seed_oils');
    expect(violation(p('atta'), ['gluten_free'])).toBe('gluten_free');
  });
  it('never proposes a food that breaks a rule, for every rule and every category', () => {
    const pantry = CATEGORIES.map((c) => item(c.id, { stock: 0 }));
    for (const r of DIET_RULES.map((d) => d.id) as DietRule[]) {
      const { lines } = buildLines({ pantry, catalog: CAT, stores: SANDBOX_STORES, prefs: prefs({ rules: [r] }), now: NOW, gaps: ['protein', 'calcium'] });
      for (const l of lines) for (const o of [l.choice, ...l.options]) expect(violation(o.product, [r]), `${r} → ${o.product.sku}`).toBeNull();
    }
  });
});

describe('consumption velocity', () => {
  it('predicts when a staple runs out and flags it within the lead time', () => {
    const milk = item('milk', { dailyUse: 0.5, stock: 3, stockAt: day(2) }); // 3 packs two days ago, 0.5/day → 2 left → 4 days
    expect(daysLeft(milk, NOW)).toBeCloseTo(4, 5);
    const { lines } = buildLines({ pantry: [milk], catalog: CAT, stores: SANDBOX_STORES, prefs: prefs({ leadDays: 2 }), now: NOW });
    expect(lines).toHaveLength(0);
    expect(buildLines({ pantry: [milk], catalog: CAT, stores: SANDBOX_STORES, prefs: prefs({ leadDays: 4 }), now: NOW }).lines).toHaveLength(1);
  });
  it('learns the real pace when something runs out (weighted, not jumpy)', () => {
    let eggs = item('eggs', { dailyUse: 0.2, stock: 0, stockAt: day(5) });
    eggs = addFill(eggs, 1, NOW - 5 * 86_400_000); // one pack, lasted 5 days → 0.2/day observed… then ran out after 2.5 days
    const learned = learnFromRunOut(eggs, NOW - 2.5 * 86_400_000);
    expect(learned.dailyUse).toBeCloseTo(0.6 * 0.2 + 0.4 * 0.4, 5);
    expect(learned.stock).toBe(0);
  });
});

describe('multi-store scoring and line kinds', () => {
  it('keeps your usual pick when in stock (routine, 97% confidence)', () => {
    const { lines } = buildLines({ pantry: [item('milk', { preferredSku: 'super:milk', stock: 0 })], catalog: CAT, stores: SANDBOX_STORES, prefs: prefs(), now: NOW });
    expect(lines[0]).toMatchObject({ kind: 'routine', confidence: 97 });
    expect(lines[0].choice.product.sku).toBe('super:milk');
  });
  it('offers exactly two compliant swaps when the usual pick is out of stock', () => {
    const cat = CAT.map((p) => (p.sku === 'super:eggs' ? { ...p, inStock: false } : p));
    const { lines } = buildLines({ pantry: [item('eggs', { preferredSku: 'super:eggs', stock: 0 })], catalog: cat, stores: SANDBOX_STORES, prefs: prefs(), now: NOW });
    expect(lines[0].kind).toBe('substitution');
    expect(lines[0].options).toHaveLength(2);
    expect(lines[0].options.every((o) => o.product.sku !== 'super:eggs' && o.product.inStock)).toBe(true);
  });
  it('flags a price rise over 15% for approval', () => {
    const { lines } = buildLines({ pantry: [item('milk', { preferredSku: 'super:milk', stock: 0, lastPrice: 40 })], catalog: CAT, stores: SANDBOX_STORES, prefs: prefs(), now: NOW });
    expect(lines[0].kind).toBe('price_change');
    expect(lines[0].confidence).toBeLessThan(92);
  });
  it('suggests one new food for a nutrient gap, respecting diet rules', () => {
    const { lines } = buildLines({ pantry: [], catalog: CAT, stores: SANDBOX_STORES, prefs: prefs({ rules: ['vegan'] }), now: NOW, gaps: ['protein'] });
    expect(lines).toHaveLength(1);
    expect(lines[0].kind).toBe('discovery');
    expect(violation(lines[0].choice.product, ['vegan'])).toBeNull();
  });
  it('explains when nothing in stock fits the rules', () => {
    const cat = CAT.map((p) => (p.category === 'tofu' ? { ...p, inStock: false } : p));
    const { blocked } = buildLines({ pantry: [item('tofu', { stock: 0 })], catalog: cat, stores: SANDBOX_STORES, prefs: prefs(), now: NOW });
    expect(blocked[0]).toMatch(/tofu/);
  });
});

describe('basket splitting', () => {
  it('covers every line and avoids extra delivery fees that cost more than they save', () => {
    const pantry = ['milk', 'curd', 'toor', 'rice'].map((c) => item(c, { stock: 0 }));
    const { lines } = buildLines({ pantry, catalog: CAT, stores: SANDBOX_STORES, prefs: prefs({ weights: { freshness: 0, price: 1, delivery: 0, carbon: 0 } }), now: NOW });
    const baskets = splitBaskets(lines, SANDBOX_STORES, CAT, prefs());
    expect(baskets.flatMap((b) => b.lines).length).toBe(lines.length);
    expect(baskets.length).toBeLessThanOrEqual(2);
    for (const b of baskets) expect(b.total).toBe(b.subtotal + b.fee);
  });
});

describe('human-in-the-loop governance', () => {
  const plan = (o: Partial<AgentPrefs> = {}, cat = CAT) => {
    const p = prefs(o);
    const pantry = [item('milk', { preferredSku: 'super:milk', stock: 0 }), item('toor', { stock: 0 })];
    const { lines } = buildLines({ pantry, catalog: cat, stores: SANDBOX_STORES, prefs: p, now: NOW, gaps: ['iron'] });
    return { p, baskets: splitBaskets(lines, SANDBOX_STORES, cat, p) };
  };
  it('supervised: nothing executes without a tap', () => {
    const { p, baskets } = plan({ mode: 'supervised' });
    expect(decide(baskets, p, DEFAULT_WALLET, 0, 0).autoLines).toHaveLength(0);
  });
  it('semi: routine under the limit executes; new choices and discoveries ask', () => {
    const { p, baskets } = plan({ mode: 'semi' });
    const d = decide(baskets, p, DEFAULT_WALLET, 0, 0);
    expect(d.autoLines.map((l) => l.kind)).toEqual(['routine']);
    expect(d.askLines.map((l) => l.kind).sort()).toEqual(['discovery', 'new_choice']);
  });
  it('semi: an order over the auto-approve limit asks', () => {
    const { p, baskets } = plan({ mode: 'semi', autoApproveLimit: 30 });
    expect(decide(baskets, p, DEFAULT_WALLET, 0, 0).autoLines).toHaveLength(0);
  });
  it('autopilot: routine and new choices execute, new foods still ask', () => {
    const { p, baskets } = plan({ mode: 'autopilot' });
    const d = decide(baskets, p, DEFAULT_WALLET, 0, 0);
    expect(d.autoLines.map((l) => l.kind).sort()).toEqual(['new_choice', 'routine']);
    expect(d.askLines.map((l) => l.kind)).toEqual(['discovery']);
  });
  it('hard limits beat every mode: budget, frozen card, pause, per-order cap', () => {
    const { p, baskets } = plan({ mode: 'autopilot' });
    expect(decide(baskets, p, DEFAULT_WALLET, p.weeklyBudget - 10, 0).autoLines).toHaveLength(0);
    expect(decide(baskets, p, { ...DEFAULT_WALLET, frozen: true }, 0, 0).autoLines).toHaveLength(0);
    expect(decide(baskets, { ...p, paused: true }, DEFAULT_WALLET, 0, 0).autoLines).toHaveLength(0);
    expect(decide(baskets, p, { ...DEFAULT_WALLET, perOrderCap: 20 }, 0, 0).autoLines).toHaveLength(0);
  });
});

describe('post-order care', () => {
  const order = (scenario: Order['scenario']): Order => ({
    id: 'o1', storeId: 'super', storeName: 'DailyBasket Supermart', placedAt: day(0), slot: 'evening', windowEnd: new Date(NOW + 120 * 60_000).toISOString(),
    lines: [{ sku: 'super:milk', name: 'Toned milk', qty: 1, price: 58, chilled: true }, { sku: 'super:rice', name: 'Basmati rice', qty: 1, price: 120, chilled: false }],
    subtotal: 178, fee: 30, total: 208, refunded: 0, cardLast4: '4242', scenario, status: 'placed', events: [], settled: false,
  });
  it('delivers on time and hands delivered items back to the pantry', () => {
    const r = progressOrder(order('on_time'), NOW + 200 * 60_000);
    expect(r.order.status).toBe('delivered'); expect(r.deliveredLines).toHaveLength(2); expect(r.order.refunded).toBe(0);
  });
  it('late: refunds the delivery fee automatically', () => {
    const mid = progressOrder(order('late'), NOW + 140 * 60_000).order;
    expect(mid.status).toBe('delayed'); expect(mid.refunded).toBe(30);
    expect(mid.events.some((e) => e.kind === 'agent')).toBe(true);
    const done = progressOrder(mid, NOW + 300 * 60_000).order;
    expect(done.status).toBe('resolved'); expect(done.refunded).toBe(30); // not refunded twice
  });
  it('missing item: refunds that item and doesn’t add it to the pantry', () => {
    const r = progressOrder(order('missing_item'), NOW + 200 * 60_000);
    expect(r.order.refunded).toBe(120); expect(r.deliveredLines.map((l) => l.name)).toEqual(['Toned milk']);
  });
  it('reports cold-chain temperatures only for chilled orders, and scenarios are stable', () => {
    const temps = coldChain(order('on_time'), NOW + 100 * 60_000);
    expect(temps.length).toBeGreaterThan(0); expect(temps.every((t) => t >= 3.2 && t <= 4.4)).toBe(true);
    expect(scenarioFor('abc')).toBe(scenarioFor('abc'));
  });
});
