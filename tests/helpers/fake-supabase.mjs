// A pretend Supabase client for the tests. It keeps rows in memory and
// copies the database rules from supabase/migrations/20270101040000_enrollments.sql:
// the price must match the package, one confirmed enrollment per student,
// and saved terms can't change. No network, no real database.

const TERMS = ['student_id', 'package_key', 'amount_cents', 'currency', 'student_name', 'student_email',
  'accepted_name', 'access_starts_on', 'access_ends_on', 'renewal_terms', 'first_due_on', 'second_due_on', 'confirmed_at'];

const days = (a, b) => (new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000;

export function termsAreValid(r) {
  const none = (...keys) => keys.every(k => r[k] == null);
  if (r.currency !== 'USD') return false;
  if (r.package_key === 'standard') return r.amount_cents === 350000 &&
    none('access_starts_on', 'access_ends_on', 'renewal_terms', 'first_due_on', 'second_due_on');
  if (r.package_key === 'introductory') return r.amount_cents === 50000 && r.first_due_on != null &&
    days(r.first_due_on, r.second_due_on) === 7 && none('access_starts_on', 'access_ends_on', 'renewal_terms');
  if (r.package_key === 'annual') return r.amount_cents === 4900 && r.access_starts_on != null &&
    r.access_ends_on != null && typeof r.renewal_terms === 'string' && r.renewal_terms.length > 0 &&
    days(r.access_starts_on, r.access_ends_on) >= 364 && days(r.access_starts_on, r.access_ends_on) <= 366 &&
    none('first_due_on', 'second_due_on');
  return false;
}

export function fakeSupabase({ checkTerms = true } = {}) {
  const rows = [];
  let next = 0;
  // Tests can make one update fail, to act like a lost database connection.
  const failures = [];

  function from(table) {
    if (table !== 'enrollments') throw new Error('Unknown table ' + table);
    let op = 'select';
    let values = null;
    let projection = null;
    const filters = [];
    const query = {
      select(cols) { projection = cols.split(',').map(s => s.trim()); return query; },
      insert(v) { op = 'insert'; values = { ...v }; return query; },
      update(v) { op = 'update'; values = { ...v }; return query; },
      eq(k, v) { filters.push(r => r[k] === v); return query; },
      is(k, v) { filters.push(r => (r[k] ?? null) === v); return query; },
      single() { return run('single'); },
      maybeSingle() { return run('maybe'); },
      then(ok, fail) { return run('many').then(ok, fail); },
    };
    const pick = r => r && (projection ? Object.fromEntries(projection.map(k => [k, r[k] ?? null])) : null);

    async function run(mode) {
      await Promise.resolve(); // act asynchronous, like a real request
      if (op === 'insert') {
        if (checkTerms && !termsAreValid(values)) return { data: null, error: { code: '23514' } };
        if (values.status === 'confirmed' && rows.some(r => r.status === 'confirmed' && r.student_id === values.student_id)) {
          return { data: null, error: { code: '23505' } };
        }
        const row = { id: 'enr_test' + (++next), welcome_message_id: null, welcome_claimed_at: null,
          welcome_last_error: null, confirmed_at: new Date().toISOString(), ...values };
        rows.push(row);
        return { data: pick(row), error: null };
      }
      const matches = rows.filter(r => filters.every(f => f(r)));
      if (op === 'update') {
        const failure = failures.findIndex(f => Object.keys(values).some(k => k === f));
        if (failure >= 0) { failures.splice(failure, 1); return { data: null, error: { code: 'XX000' } }; }
        for (const r of matches) {
          if (TERMS.some(k => k in values && values[k] !== r[k])) return { data: null, error: { code: 'P0001' } };
          if (r.welcome_message_id && 'welcome_message_id' in values && values.welcome_message_id !== r.welcome_message_id) {
            return { data: null, error: { code: 'P0001' } };
          }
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
    rows,
    failNextUpdateOf(column) { failures.push(column); },
    // For tests of broken records: put a row in without the checks.
    insertRaw(row) { rows.push({ id: 'enr_raw' + (++next), status: 'confirmed', welcome_message_id: null,
      welcome_claimed_at: null, welcome_last_error: null, ...row }); return rows.at(-1); },
  };
}

// A pretend Resend API. Records each request it gets.
export function fakeResend({ failWith } = {}) {
  const calls = [];
  let n = 0;
  async function fetchImpl(url, request) {
    calls.push({ url, headers: request.headers, body: JSON.parse(request.body) });
    if (fake.failWith) return new Response('{"message":"simulated failure"}', { status: fake.failWith });
    return Response.json({ id: 're_test_' + (++n) });
  }
  const fake = { calls, fetchImpl, failWith };
  return fake;
}
