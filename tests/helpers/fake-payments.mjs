// A pretend database and a pretend Stripe for the payment tests.
// No network, no real money. The database copies the main rules from
// supabase/migrations/20270102000000_payments.sql: one row per installment,
// the amount must match the package, and a paid row can't go back to unpaid.

const AMOUNTS = { 'introductory:1': 25000, 'introductory:2': 25000, 'annual:1': 4900 };

export function fakePaymentsDb() {
  const tables = { enrollments: [], payments: [] };
  let next = 0;
  let failReads = false;

  function from(table) {
    if (!tables[table]) throw new Error('Unknown table ' + table);
    const rows = tables[table];
    let op = 'select';
    let values = null;
    let upsertOptions = null;
    let projection = null;
    const filters = [];
    const query = {
      select(cols) { projection = cols.split(',').map(s => s.trim()); return query; },
      upsert(v, options) { op = 'upsert'; values = { ...v }; upsertOptions = options; return query; },
      update(v) { op = 'update'; values = { ...v }; return query; },
      eq(k, v) { filters.push(r => r[k] === v); return query; },
      in(k, list) { filters.push(r => list.includes(r[k])); return query; },
      maybeSingle() { return run('maybe'); },
      single() { return run('single'); },
      then(ok, fail) { return run('many').then(ok, fail); },
    };
    const pick = r => r && (projection ? Object.fromEntries(projection.map(k => [k, r[k] ?? null])) : null);

    async function run(mode) {
      await Promise.resolve();
      if (failReads) return { data: null, error: { code: 'XX000' } };
      if (op === 'upsert') {
        const key = upsertOptions.onConflict.split(',');
        if (rows.some(r => key.every(k => r[k] === values[k]))) return { data: null, error: null };
        if (AMOUNTS[values.package_key + ':' + values.installment] !== values.amount_cents) return { data: null, error: { code: '23514' } };
        const e = tables.enrollments.find(x => x.id === values.enrollment_id);
        if (!e || e.status !== 'confirmed' || e.student_id !== values.student_id || e.package_key !== values.package_key) {
          return { data: null, error: { code: 'P0001' } };
        }
        rows.push({ id: 'pay_test' + (++next), status: 'unpaid', checkout_attempt: 0, checkout_session_id: null,
          payment_intent_id: null, paid_at: null, refunded_at: null, needs_review: null, livemode: null, ...values });
        return { data: null, error: null };
      }
      const matches = rows.filter(r => filters.every(f => f(r)));
      if (op === 'update') {
        for (const r of matches) {
          if (['paid', 'refunded'].includes(r.status) && 'status' in values && !['paid', 'refunded'].includes(values.status)) {
            return { data: null, error: { code: 'P0001' } };
          }
          if (r.payment_intent_id && 'payment_intent_id' in values && values.payment_intent_id !== r.payment_intent_id) {
            return { data: null, error: { code: 'P0001' } };
          }
          if ((values.status === 'paid') && !(values.paid_at || r.paid_at)) return { data: null, error: { code: '23514' } };
        }
        matches.forEach(r => Object.assign(r, values));
      }
      if (mode === 'many') return { data: projection ? matches.map(pick) : null, error: null };
      if (matches.length > 1) return { data: null, error: { code: 'PGRST116' } };
      if (mode === 'single' && matches.length === 0) return { data: null, error: { code: 'PGRST116' } };
      return { data: pick(matches[0]) ?? null, error: null };
    }
    return query;
  }

  return {
    from,
    tables,
    addEnrollment(row) { tables.enrollments.push({ id: 'enr_test' + (++next), status: 'confirmed', ...row }); return tables.enrollments.at(-1); },
    breakConnection() { failReads = true; },
  };
}

// A pretend Stripe. Checkouts live in memory. The same idempotency key
// returns the same checkout, like the real Stripe API.
export function fakeStripe() {
  const sessions = new Map();
  const byKey = new Map();
  const createCalls = [];
  let n = 0;
  const stripe = {
    checkout: {
      sessions: {
        async create(params, options = {}) {
          createCalls.push({ params, options });
          if (options.idempotencyKey && byKey.has(options.idempotencyKey)) return sessions.get(byKey.get(options.idempotencyKey));
          const id = 'cs_test_' + (++n);
          const session = {
            id, object: 'checkout.session', status: 'open', payment_status: 'unpaid', livemode: false,
            url: 'https://checkout.stripe.com/c/pay/' + id,
            amount_total: params.line_items[0].price_data.unit_amount * params.line_items[0].quantity,
            currency: params.line_items[0].price_data.currency,
            metadata: params.metadata, payment_intent: null,
          };
          sessions.set(id, session);
          if (options.idempotencyKey) byKey.set(options.idempotencyKey, id);
          return session;
        },
        async retrieve(id) {
          const s = sessions.get(id);
          if (!s) throw Object.assign(new Error('No such checkout.session'), { type: 'StripeInvalidRequestError', code: 'resource_missing', statusCode: 404 });
          return s;
        },
      },
    },
  };
  return {
    stripe, sessions, createCalls,
    // What happens on Stripe's page.
    pay(id, { bank = false } = {}) {
      const s = sessions.get(id);
      s.status = 'complete';
      s.payment_status = bank ? 'unpaid' : 'paid';
      s.payment_intent = 'pi_test_' + id.slice(8);
      return s;
    },
    expire(id) { sessions.get(id).status = 'expired'; sessions.get(id).url = null; },
    // Switching Stripe keys (test to live): the old checkouts are gone.
    forgetAll() { sessions.clear(); byKey.clear(); },
  };
}

// A Stripe event wrapping an object, like the webhook receives.
export function stripeEvent(type, object, livemode = false) {
  return { id: 'evt_' + Math.random().toString(36).slice(2), object: 'event', type, livemode, data: { object } };
}
