// Tests for Stripe payments: startCheckout() and handleStripeEvent() in
// supabase/functions/_shared/payments.mjs, with a pretend database and a
// pretend Stripe. No network, no real money.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startCheckout, handleStripeEvent, INSTALLMENTS } from '../supabase/functions/_shared/payments.mjs';
import { fakePaymentsDb, fakeStripe, stripeEvent } from './helpers/fake-payments.mjs';

const ORIGIN = 'https://webhub-apps-lean.vercel.app';
const user = { id: '11111111-1111-4111-8111-111111111111', email: 'jamie@example.org', email_confirmed_at: '2027-01-15T16:00:00Z' };

function setup(packageKey = 'introductory') {
  const db = fakePaymentsDb();
  const fake = fakeStripe();
  const enrollment = packageKey ? db.addEnrollment({ student_id: user.id, package_key: packageKey }) : null;
  const pay = (u = user) => startCheckout({ db, stripe: fake.stripe, user: u, origin: ORIGIN });
  const webhook = (type, object) => handleStripeEvent({ db, event: stripeEvent(type, object), now: new Date('2027-01-15T18:00:00Z') });
  return { db, fake, enrollment, pay, webhook, payments: db.tables.payments };
}

// Nothing from these tests may reach the console.
const logged = [];
for (const k of ['log', 'info', 'warn', 'error', 'debug']) {
  const original = console[k];
  console[k] = (...args) => { logged.push(args); if (process.env.SHOW_LOGS) original(...args); };
}
test.after(() => assert.equal(logged.length, 0, 'something was written to the console'));

test('introductory: first tap opens a $250 Stripe checkout with the price set on the server', async () => {
  const { fake, pay, payments, enrollment } = setup();
  const res = await pay();
  assert.equal(res.status, 200);
  assert.match(res.body.url, /^https:\/\/checkout\.stripe\.com\//);
  assert.equal(payments.length, 1);
  assert.equal(payments[0].installment, 1);
  assert.equal(payments[0].amount_cents, 25000);
  assert.equal(payments[0].status, 'unpaid');
  const { params, options } = fake.createCalls[0];
  assert.equal(params.mode, 'payment');
  assert.equal(params.line_items[0].price_data.unit_amount, 25000);
  assert.equal(params.line_items[0].price_data.currency, 'usd');
  assert.equal(params.customer_email, 'jamie@example.org');
  assert.equal(params.client_reference_id, enrollment.id);
  assert.deepEqual(params.metadata, { payment_id: payments[0].id, enrollment_id: enrollment.id, installment: '1' });
  assert.equal(params.success_url, ORIGIN + '/?payment=done');
  assert.equal(params.cancel_url, ORIGIN + '/?payment=cancelled');
  // Stripe chooses the payment methods (card, Link, ...) from the dashboard settings.
  assert.equal('payment_method_types' in params, false);
  assert.equal(options.idempotencyKey, 'checkout-' + payments[0].id + '-1');
  // No names or emails in metadata.
  assert.doesNotMatch(JSON.stringify(params.metadata), /jamie|@/i);
});

test('tapping Pay twice opens the same checkout, not a second one', async () => {
  const { fake, pay, payments } = setup();
  const [a, b] = await Promise.all([pay(), pay()]);
  assert.equal(a.body.url, b.body.url);
  assert.equal(fake.sessions.size, 1);
  assert.equal(payments.length, 1);
  const c = await pay();
  assert.equal(c.body.url, a.body.url);
  assert.equal(fake.sessions.size, 1);
});

test('webhook marks installment 1 paid; next tap is installment 2; then everything is paid', async () => {
  const { fake, pay, webhook, payments } = setup();
  await pay();
  const s1 = fake.pay(payments[0].checkout_session_id);
  assert.equal(await webhook('checkout.session.completed', s1), 'paid');
  assert.equal(payments[0].status, 'paid');
  assert.equal(payments[0].payment_intent_id, s1.payment_intent);
  assert.equal(payments[0].livemode, false);
  assert.ok(payments[0].paid_at);

  const second = await pay();
  assert.equal(second.status, 200);
  assert.equal(payments.length, 2);
  assert.equal(payments[1].installment, 2);
  const s2 = fake.pay(payments[1].checkout_session_id);
  assert.equal(await webhook('checkout.session.completed', s2), 'paid');

  const done = await pay();
  assert.equal(done.status, 409);
  assert.match(done.body.error, /Everything .* is paid/);
  assert.equal(fake.sessions.size, 2);
});

test('the same Stripe event twice is safe', async () => {
  const { fake, pay, webhook, payments } = setup();
  await pay();
  const s = fake.pay(payments[0].checkout_session_id);
  assert.equal(await webhook('checkout.session.completed', s), 'paid');
  const paidAt = payments[0].paid_at;
  assert.equal(await webhook('checkout.session.completed', s), 'already-paid');
  assert.equal(payments[0].paid_at, paidAt);
  assert.equal(payments[0].needs_review, null);
});

test('coming back from Stripe does not mark anything paid; only the webhook does', async () => {
  const { fake, pay, payments } = setup();
  await pay();
  fake.pay(payments[0].checkout_session_id);   // paid on Stripe, webhook not arrived
  assert.equal(payments[0].status, 'unpaid');
  // If the student taps Pay again before the webhook, the server asks Stripe and records it.
  const again = await pay();
  assert.equal(again.status, 200);
  assert.equal(again.body.paid, true);
  assert.equal(payments[0].status, 'paid');
  assert.equal(fake.sessions.size, 1);
});

test('an expired checkout gets a new one with a new idempotency key', async () => {
  const { fake, pay, payments } = setup();
  const first = await pay();
  fake.expire(payments[0].checkout_session_id);
  const second = await pay();
  assert.equal(second.status, 200);
  assert.notEqual(second.body.url, first.body.url);
  assert.equal(payments[0].checkout_attempt, 2);
  assert.equal(fake.createCalls.at(-1).options.idempotencyKey, 'checkout-' + payments[0].id + '-2');
  assert.equal(payments.length, 1);
});

test('after switching Stripe keys, an old unpaid checkout is replaced, not an error', async () => {
  const { fake, pay, payments } = setup();
  await pay();
  fake.forgetAll();
  const res = await pay();
  assert.equal(res.status, 200);
  assert.equal(payments[0].checkout_attempt, 2);
  assert.equal(fake.sessions.size, 1);
});

test('bank payments: processing, then paid later; or failed and the student can pay again', async () => {
  const { fake, pay, webhook, payments } = setup();
  await pay();
  const s = fake.pay(payments[0].checkout_session_id, { bank: true });
  assert.equal(await webhook('checkout.session.completed', s), 'processing');
  assert.equal(payments[0].status, 'processing');
  const blocked = await pay();
  assert.equal(blocked.status, 409);
  assert.match(blocked.body.error, /processed/);

  assert.equal(await webhook('checkout.session.async_payment_failed', s), 'failed');
  assert.equal(payments[0].status, 'unpaid');

  // Paying again: the completed checkout can't be reused, so a new one opens.
  fake.sessions.get(payments[0].checkout_session_id).status = 'expired';
  const retry = await pay();
  assert.equal(retry.status, 200);
  const s2 = fake.pay(payments[0].checkout_session_id, { bank: true });
  await webhook('checkout.session.completed', s2);
  s2.payment_status = 'paid';
  assert.equal(await webhook('checkout.session.async_payment_succeeded', s2), 'paid');
  assert.equal(payments[0].status, 'paid');
});

test('annual: one $49 payment', async () => {
  const { fake, pay, webhook, payments } = setup('annual');
  const res = await pay();
  assert.equal(res.status, 200);
  assert.equal(fake.createCalls[0].params.line_items[0].price_data.unit_amount, 4900);
  assert.equal(payments[0].amount_cents, 4900);
  await webhook('checkout.session.completed', fake.pay(payments[0].checkout_session_id));
  assert.equal((await pay()).status, 409);
});

test('standard partner owes nothing at enrollment: no checkout', async () => {
  const { fake, pay, payments } = setup('standard');
  const res = await pay();
  assert.equal(res.status, 409);
  assert.match(res.body.error, /Nothing is due/);
  assert.equal(fake.createCalls.length, 0);
  assert.equal(payments.length, 0);
});

test('not signed in, email not confirmed, not enrolled, or payments switched off: no checkout', async () => {
  const { pay, fake } = setup();
  assert.equal((await pay(null)).status, 401);
  assert.equal((await pay({ ...user, email_confirmed_at: null })).status, 403);
  const other = { ...user, id: '22222222-2222-4222-8222-222222222222' };
  assert.equal((await pay(other)).status, 404);
  const db = fakePaymentsDb();
  db.addEnrollment({ student_id: user.id, package_key: 'introductory' });
  const off = await startCheckout({ db, stripe: null, user, origin: ORIGIN });
  assert.equal(off.status, 503);
  assert.match(off.body.error, /Nothing was charged/);
  assert.equal(fake.createCalls.length, 0);
});

test('an amount that does not match is flagged, not marked paid', async () => {
  const { fake, pay, webhook, payments } = setup();
  await pay();
  const s = fake.pay(payments[0].checkout_session_id);
  s.amount_total = 100;
  assert.equal(await webhook('checkout.session.completed', s), 'amount-mismatch');
  assert.equal(payments[0].status, 'unpaid');
  assert.match(payments[0].needs_review, /does not match/);
});

test('a second payment for the same installment is flagged for a refund', async () => {
  const { fake, pay, webhook, payments } = setup();
  await pay();
  const s1 = fake.pay(payments[0].checkout_session_id);
  await webhook('checkout.session.completed', s1);
  const s2 = { ...s1, id: 'cs_test_other', payment_intent: 'pi_test_other' };
  assert.equal(await webhook('checkout.session.completed', s2), 'paid-twice');
  assert.equal(payments[0].payment_intent_id, s1.payment_intent);
  assert.match(payments[0].needs_review, /paid twice/);
});

test('refunds and disputes', async () => {
  const { fake, pay, webhook, payments } = setup();
  await pay();
  const s = fake.pay(payments[0].checkout_session_id);
  await webhook('checkout.session.completed', s);
  assert.equal(await webhook('charge.refunded', { id: 'ch_1', payment_intent: s.payment_intent, refunded: false }), 'flagged');
  assert.match(payments[0].needs_review, /Part of this payment/);
  assert.equal(payments[0].status, 'paid');
  assert.equal(await webhook('charge.dispute.created', { id: 'dp_1', payment_intent: s.payment_intent }), 'flagged');
  assert.match(payments[0].needs_review, /dispute/);
  assert.equal(await webhook('charge.refunded', { id: 'ch_1', payment_intent: s.payment_intent, refunded: true }), 'refunded');
  assert.equal(payments[0].status, 'refunded');
  assert.ok(payments[0].refunded_at);
  // A refunded installment doesn't come back as owed.
  assert.equal((await pay()).body.url !== undefined, true);   // installment 2 is next
  assert.equal(payments[1].installment, 2);
});

test('events that are not ours are ignored', async () => {
  const { webhook } = setup();
  assert.equal(await webhook('checkout.session.completed', { id: 'cs_x', metadata: {} }), 'not-ours');
  assert.equal(await webhook('checkout.session.completed', { id: 'cs_x', metadata: { payment_id: 'pay_nope' } }), 'unknown-payment');
  assert.equal(await webhook('customer.created', { id: 'cus_1' }), 'ignored');
  assert.equal(await webhook('charge.refunded', { id: 'ch_2', payment_intent: 'pi_unknown', refunded: true }), 'not-ours');
});

test('if the database is down, the webhook throws so Stripe tries again', async () => {
  const { fake, pay, payments, db } = setup();
  await pay();
  const s = fake.pay(payments[0].checkout_session_id);
  db.breakConnection();
  await assert.rejects(handleStripeEvent({ db, event: stripeEvent('checkout.session.completed', s) }));
});

test('prices match the database rules and the enrollment totals', () => {
  assert.equal(INSTALLMENTS.introductory.reduce((t, p) => t + p.amountCents, 0), 50000);
  assert.equal(INSTALLMENTS.annual.reduce((t, p) => t + p.amountCents, 0), 4900);
  assert.equal(INSTALLMENTS.standard, undefined);
});
