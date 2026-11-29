import { query } from '../db/pool';
import { NotFoundError } from './errors';

type Queryable = { query: (text: string, params?: any[]) => Promise<any> };

export interface PriceQuote {
  price: number;            // final amount after discount, 2 dp
  base_price: number;       // rule price (or plan base fee) before discount
  discount_pct: number;
  promo_label: string | null;
  rule_id: string | null;
  source: 'seat' | 'seat_category' | 'floor' | 'library' | 'plan_base';
  plan: { id: string; name: string; duration_days: number };
}

/**
 * Resolves the price for a seat + shift + plan on a date. Most specific active rule wins:
 * seat > seat category > floor > library-wide; a shift-specific rule beats a shift-agnostic one at the
 * same level; renewal rules only apply when `renewal`; then the latest effective_from. With no rule the
 * plan's base fee applies. Approved bookings store the result, so later price changes never alter them.
 */
export async function resolvePrice(
  db: Queryable | null,
  opts: { seatId?: string | null; shiftId?: string | null; planId: string; date?: string; renewal?: boolean; libraryId?: string }
): Promise<PriceQuote> {
  const run = (t: string, p: any[]) => (db ? db.query(t, p) : query(t, p));
  const date = opts.date ?? new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);

  const { rows: plans } = await run(
    'SELECT id, name, duration_days, base_fee, library_id FROM membership_plans WHERE id = $1', [opts.planId]
  );
  const plan = plans[0];
  if (!plan) throw new NotFoundError('Membership plan');

  let seat: { id: string; floor_id: string | null; category: string; library_id: string } | null = null;
  if (opts.seatId) {
    const { rows } = await run(
      `SELECT s.id, s.floor_id, s.category, b.library_id FROM seats s JOIN library_branches b ON b.id = s.branch_id WHERE s.id = $1`,
      [opts.seatId]
    );
    seat = rows[0] ?? null;
    if (!seat) throw new NotFoundError('Seat');
  }
  const libraryId = seat?.library_id ?? opts.libraryId ?? plan.library_id;

  const { rows: rules } = await run(
    `SELECT id, seat_id, seat_category, floor_id, shift_id, price::float AS price, discount_pct::float AS discount_pct,
            promo_label, is_renewal, effective_from
     FROM pricing_rules
     WHERE library_id = $1 AND plan_id = $2 AND status = 'active'
       AND effective_from <= $3::date AND (effective_to IS NULL OR effective_to >= $3::date)
       AND (seat_id IS NULL OR seat_id = $4)
       AND (seat_category IS NULL OR seat_category = $5)
       AND (floor_id IS NULL OR floor_id = $6)
       AND (shift_id IS NULL OR shift_id = $7)
       AND (is_renewal = false OR $8::boolean)`,
    [libraryId, opts.planId, date, seat?.id ?? null, seat?.category ?? null, seat?.floor_id ?? null, opts.shiftId ?? null, !!opts.renewal]
  );

  const level = (r: any) => (r.seat_id ? 4 : r.seat_category ? 3 : r.floor_id ? 2 : 1);
  const score = (r: any) => level(r) * 100 + (r.shift_id ? 10 : 0) + (r.is_renewal ? 5 : 0);
  rules.sort((a: any, b: any) => score(b) - score(a) || String(b.effective_from).localeCompare(String(a.effective_from)));
  const best = rules[0];

  const planInfo = { id: plan.id, name: plan.name, duration_days: plan.duration_days };
  if (!best) {
    const base = Number(plan.base_fee ?? 0);
    return { price: round2(base), base_price: base, discount_pct: 0, promo_label: null, rule_id: null, source: 'plan_base', plan: planInfo };
  }
  const source = (['library', 'floor', 'seat_category', 'seat'] as const)[level(best) - 1]!;
  return {
    price: round2(best.price * (1 - best.discount_pct / 100)),
    base_price: best.price,
    discount_pct: best.discount_pct,
    promo_label: best.promo_label,
    rule_id: best.id,
    source,
    plan: planInfo,
  };
}

/**
 * Same resolution as resolvePrice for many seats of one library at once (seat layouts): one query for
 * the plan and one for the candidate rules, then per-seat selection in memory.
 */
export async function resolvePricesBatch(
  db: Queryable | null,
  opts: { libraryId: string; seats: { id: string; floor_id: string | null; category: string }[]; shiftId?: string | null; planId: string; date?: string; renewal?: boolean }
): Promise<Map<string, { price: number; base_price: number; discount_pct: number; promo_label: string | null; rule_id: string | null }>> {
  const run = (t: string, p: any[]) => (db ? db.query(t, p) : query(t, p));
  const date = opts.date ?? new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  const out = new Map<string, any>();
  const { rows: plans } = await run('SELECT base_fee FROM membership_plans WHERE id = $1', [opts.planId]);
  if (!plans[0]) return out;
  const { rows: rules } = await run(
    `SELECT id, seat_id, seat_category, floor_id, shift_id, price::float AS price, discount_pct::float AS discount_pct,
            promo_label, is_renewal, effective_from
     FROM pricing_rules
     WHERE library_id = $1 AND plan_id = $2 AND status = 'active'
       AND effective_from <= $3::date AND (effective_to IS NULL OR effective_to >= $3::date)
       AND (shift_id IS NULL OR shift_id = $4) AND (is_renewal = false OR $5::boolean)`,
    [opts.libraryId, opts.planId, date, opts.shiftId ?? null, !!opts.renewal]
  );
  const level = (r: any) => (r.seat_id ? 4 : r.seat_category ? 3 : r.floor_id ? 2 : 1);
  const score = (r: any) => level(r) * 100 + (r.shift_id ? 10 : 0) + (r.is_renewal ? 5 : 0);
  for (const s of opts.seats) {
    const best = rules
      .filter((r: any) => (!r.seat_id || r.seat_id === s.id) && (!r.seat_category || r.seat_category === s.category) && (!r.floor_id || r.floor_id === s.floor_id))
      .sort((a: any, b: any) => score(b) - score(a) || String(b.effective_from).localeCompare(String(a.effective_from)))[0];
    const base = best ? best.price : Number(plans[0].base_fee ?? 0);
    const pct = best ? best.discount_pct : 0;
    out.set(s.id, { price: round2(base * (1 - pct / 100)), base_price: base, discount_pct: pct, promo_label: best?.promo_label ?? null, rule_id: best?.id ?? null });
  }
  return out;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
