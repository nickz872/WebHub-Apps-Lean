// Tests for the real enrollment flow: enroll() in supabase/functions/_shared/enroll.mjs,
// with a pretend database and a pretend Resend. No real email is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enroll, sendWelcome, todayIn } from '../supabase/functions/_shared/enroll.mjs';
import { fakeSupabase, fakeResend } from './helpers/fake-supabase.mjs';

const NOW = new Date('2027-01-15T17:00:00Z');   // Jan 15, 2027, noon in Orlando
const user = { id: '11111111-1111-4111-8111-111111111111', email: 'jamie@example.org', email_confirmed_at: '2027-01-15T16:00:00Z' };
const live = {
  WELCOME_EMAIL_MODE: 'live', RESEND_API_KEY: 're_test_key',
  WELCOME_FROM: 'WebHub Apps <welcome@example.org>', WELCOME_REPLY_TO: 'help@example.org',
};
const renewal = 'Your access ends on the date above. Renew from your account for another year at the price shown then. Nothing renews automatically.';
const body = pkg => ({ package: pkg, agreed: true, studentName: 'Jamie', acceptedName: 'Jamie Rivera' });

function setup(env = live) {
  const db = fakeSupabase();
  const resend = fakeResend();
  const call = (b, u = user) => enroll({ db, user: u, body: b, env, now: NOW, fetchImpl: resend.fetchImpl });
  return { db, resend, call };
}
const bodies = resend => resend.calls.flatMap(c => [c.body.html, c.body.text]);

// Nothing from these tests may reach the console (names and emails stay out of logs).
const logged = [];
for (const k of ['log', 'info', 'warn', 'error', 'debug']) {
  const original = console[k];
  console[k] = (...args) => { logged.push(args); if (process.env.SHOW_LOGS) original(...args); };
}
test.after(() => assert.equal(logged.length, 0, 'something was written to the console'));

test('standard: saved at $3,500, one email with only the standard terms', async () => {
  const { db, resend, call } = setup();
  const res = await call(body('standard'));
  assert.equal(res.status, 201);
  assert.equal(res.body.email.status, 'sent');
  assert.equal(db.rows.length, 1);
  const row = db.rows[0];
  assert.equal(row.package_key, 'standard');
  assert.equal(row.amount_cents, 350000);
  assert.equal(row.welcome_message_id, 're_test_1');
  assert.equal(resend.calls.length, 1);
  assert.deepEqual(resend.calls[0].body.to, ['jamie@example.org']);
  for (const text of bodies(resend)) {
    assert.match(text, /Jamie/);
    assert.match(text, /Standard package/);
    assert.match(text, /\$3,500/);
    assert.match(text, /\$0 due/);
    assert.match(text, /does not guarantee a job/);
    assert.doesNotMatch(text, /\$500(?!\d)|\$250|\$49(?!\d)|Introductory|One-year|10,000|\$100,000/);
  }
});

test('introductory: $500, two $250 dates one week apart, saved by the server', async () => {
  const { db, resend, call } = setup();
  const res = await call(body('intro'));   // the app's saved name "intro" maps to "introductory"
  assert.equal(res.status, 201);
  const row = db.rows[0];
  assert.equal(row.package_key, 'introductory');
  assert.equal(row.amount_cents, 50000);
  assert.equal(row.first_due_on, '2027-01-15');
  assert.equal(row.second_due_on, '2027-01-22');
  for (const text of bodies(resend)) {
    assert.match(text, /Introductory package/);
    assert.match(text, /\$500/);
    assert.match(text, /\$250 · January 15, 2027/);
    assert.match(text, /\$250 · January 22, 2027/);
    assert.match(text, /No tuition will be taken from a future paycheck/);
    assert.doesNotMatch(text, /\$3,500|\$49(?!\d)|Standard package|One-year|deferred/i);
  }
});

test('annual: $49, one year of saved dates and the exact renewal wording', async () => {
  const { db, resend, call } = setup({ ...live, ANNUAL_RENEWAL_TERMS: renewal });
  const res = await call(body('annual'));
  assert.equal(res.status, 201);
  const row = db.rows[0];
  assert.equal(row.amount_cents, 4900);
  assert.equal(row.access_starts_on, '2027-01-15');
  assert.equal(row.access_ends_on, '2028-01-14');
  assert.equal(row.renewal_terms, renewal);
  for (const text of bodies(resend)) {
    assert.match(text, /One-year app access/);
    assert.match(text, /\$49/);
    assert.match(text, /January 15, 2027/);
    assert.match(text, /January 14, 2028/);
    assert.ok(text.includes(renewal));
    assert.match(text, /does not include a job at WebHub Apps or job placement/);
    assert.doesNotMatch(text, /\$3,500|\$500(?!\d)|\$250|Standard package|Introductory/);
  }
});

test('annual is refused, with nothing saved, until renewal wording is set', async () => {
  const { db, resend, call } = setup();
  const res = await call(body('annual'));
  assert.equal(res.status, 409);
  assert.equal(db.rows.length, 0);
  assert.equal(resend.calls.length, 0);
});

test('a price, package amount or email address sent by the browser is ignored', async () => {
  const { db, resend, call } = setup();
  const res = await call({ ...body('standard'), amountCents: 100, price: 1, email: 'someone@elsewhere.example', to: 'someone@elsewhere.example' });
  assert.equal(res.status, 201);
  assert.equal(db.rows[0].amount_cents, 350000);
  assert.equal(db.rows[0].student_email, 'jamie@example.org');
  assert.ok(!JSON.stringify(resend.calls).includes('elsewhere'));
});

test('no duplicates: two taps at once and a later retry give one row and one email', async () => {
  const { db, resend, call } = setup();
  const [a, b] = await Promise.all([call(body('standard')), call(body('standard'))]);
  assert.deepEqual([a.status, b.status].sort(), [200, 201]);
  const again = await call(body('standard'));
  assert.equal(again.body.email.status, 'already-sent');
  assert.equal(db.rows.length, 1);
  assert.equal(resend.calls.length, 1);
  assert.equal(resend.calls[0].headers['Idempotency-Key'], 'bootcamp-welcome/' + db.rows[0].id);
});

test('a failed email keeps the enrollment, and a retry sends it once', async () => {
  const { db, resend, call } = setup();
  resend.failWith = 500;
  const first = await call(body('standard'));
  assert.equal(first.status, 201);
  assert.equal(first.body.email.status, 'failed');
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].welcome_message_id, null);
  assert.equal(db.rows[0].welcome_claimed_at, null);
  assert.match(db.rows[0].welcome_last_error, /HTTP 500/);
  resend.failWith = undefined;
  const retry = await call(body('standard'));
  assert.equal(retry.status, 200);
  assert.equal(retry.body.email.status, 'sent');
  assert.equal(db.rows[0].welcome_message_id, 're_test_1');
  assert.equal(db.rows[0].welcome_last_error, null);
  // Both tries used the same key, so Resend itself also drops a repeat.
  assert.equal(new Set(resend.calls.map(c => c.headers['Idempotency-Key'])).size, 1);
});

test('if the receipt cannot be saved, nothing is sent again straight away', async () => {
  const { db, resend, call } = setup();
  db.failNextUpdateOf('welcome_message_id');
  const first = await call(body('standard'));
  assert.equal(first.body.email.status, 'failed');
  assert.match(first.body.email.reason, /Reconcile/);
  const retry = await call(body('standard'));
  assert.notEqual(retry.body.email.status, 'sent');
  // Still no second send after the 15-minute claim runs out: someone has to check Resend first.
  const later = await enroll({ db, user, body: body('standard'), env: live, now: new Date(NOW.getTime() + 60 * 60000), fetchImpl: resend.fetchImpl });
  assert.equal(later.body.email.status, 'needs-check');
  assert.equal(resend.calls.length, 1);
});

test('simulated delivery is the default: the email is built and checked, nothing is sent', async () => {
  const { db, resend, call } = setup({});
  const res = await call(body('standard'));
  assert.equal(res.status, 201);
  assert.equal(res.body.email.status, 'simulated');
  assert.equal(resend.calls.length, 0);
  assert.equal(db.rows[0].welcome_message_id, null);
});

test('simulated mode still rejects a broken record', async () => {
  const db = fakeSupabase();
  const row = db.insertRaw({ student_id: user.id, package_key: 'annual', amount_cents: 4900, currency: 'USD',
    student_name: 'Jamie', student_email: user.email, accepted_name: 'Jamie Rivera',
    access_starts_on: '2027-01-15', access_ends_on: '2028-01-14', renewal_terms: null });
  const result = await sendWelcome({ db, enrollmentId: row.id, env: {}, now: NOW });
  assert.equal(result.status, 'failed');
  assert.match(result.reason, /renewalTerms/);
});

test('inconsistent or incomplete money records are never emailed', async () => {
  const broken = [
    { package_key: 'standard', amount_cents: 50000 },                                     // wrong price
    { package_key: 'introductory', amount_cents: 50000, first_due_on: '2027-01-15', second_due_on: '2027-01-20' }, // not weekly
    { package_key: 'annual', amount_cents: 4900, access_starts_on: '2027-01-15', access_ends_on: '2027-06-01', renewal_terms: renewal }, // not a year
    { package_key: 'annual', amount_cents: 4900, access_starts_on: '2027-01-15', access_ends_on: '2028-01-14', renewal_terms: null },    // no renewal wording
    { package_key: 'annual', amount_cents: 4900, access_starts_on: '2027-01-15', access_ends_on: '2028-01-14', renewal_terms: 'Switch to the $500 plan.' },
    { package_key: 'pilot', amount_cents: 0 },                                             // the $0 pilot has its own agreement
    { package_key: 'standard', amount_cents: 350000, currency: 'EUR' },
  ];
  for (const change of broken) {
    const db = fakeSupabase();
    const resend = fakeResend();
    const row = db.insertRaw({ student_id: user.id, currency: 'USD', student_name: 'Jamie', student_email: user.email,
      accepted_name: 'Jamie Rivera', ...change });
    const result = await sendWelcome({ db, enrollmentId: row.id, env: live, now: NOW, fetchImpl: resend.fetchImpl });
    assert.equal(result.status, 'failed', JSON.stringify(change));
    assert.equal(resend.calls.length, 0);
    assert.equal(row.welcome_message_id, null);
    assert.equal(row.welcome_claimed_at, null);
  }
});

test('the server refuses requests it should not accept', async () => {
  const { db, call } = setup();
  assert.equal((await call(body('standard'), null)).status, 401);
  assert.equal((await call(body('standard'), { ...user, email_confirmed_at: null })).status, 403);
  assert.equal((await call(body('pilot'))).status, 400);
  assert.equal((await call({ ...body('standard'), agreed: false })).status, 400);
  assert.equal((await call({ ...body('standard'), acceptedName: '  ' })).status, 400);
  assert.equal((await call({ ...body('standard'), acceptedName: 'Jamie\nRivera' })).status, 400);
  assert.equal(db.rows.length, 0);
  await call(body('standard'));
  const other = await call(body('intro'));
  assert.equal(other.status, 409);
  assert.equal(db.rows.length, 1);
});

test('dates use the Orlando calendar, not the server clock', () => {
  // 11:30 PM in Orlando on Jan 15 is already Jan 16 in UTC.
  assert.equal(todayIn(new Date('2027-01-16T04:30:00Z')), '2027-01-15');
});

test('a missing Resend setup fails safely and keeps the enrollment', async () => {
  const { db, resend, call } = setup({ WELCOME_EMAIL_MODE: 'live' });
  const res = await call(body('standard'));
  assert.equal(res.status, 201);
  assert.equal(res.body.email.status, 'failed');
  assert.match(res.body.email.reason, /Resend API key/);
  assert.equal(resend.calls.length, 0);
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].welcome_claimed_at, null);
});
