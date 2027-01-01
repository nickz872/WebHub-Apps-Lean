// PAYMENTS WITH STRIPE (server only)
//
// Two Edge Functions use this file:
// - "pay" calls startCheckout() when a signed-in student taps Pay.
//   It opens a Stripe Checkout page. Stripe shows card, Link and the other
//   payment methods turned on in the Stripe dashboard.
// - "stripe-webhook" calls handleStripeEvent() when Stripe tells us what
//   happened. Only this marks an installment paid.
// The tests call both, with a pretend database and a pretend Stripe.
//
// Rules this file follows:
// - The page never sends a price. What is owed comes from the student's
//   saved enrollment and INSTALLMENTS below.
// - An installment is marked paid only by a Stripe event, never by the page
//   coming back from Stripe.
// - Each installment can be paid once. Tapping Pay twice opens the same
//   Stripe checkout (Stripe idempotency key), not a second one.
// - No names or email addresses go in Stripe metadata or in error messages.

const TABLE = 'payments';

// What each package owes, in cents. Standard Partner owes nothing at
// enrollment, so it has no entry.
export const INSTALLMENTS = {
  introductory: [
    { installment: 1, amountCents: 25000, name: 'WebHub Apps Bootcamp: Introductory Partner, payment 1 of 2' },
    { installment: 2, amountCents: 25000, name: 'WebHub Apps Bootcamp: Introductory Partner, payment 2 of 2' },
  ],
  annual: [
    { installment: 1, amountCents: 4900, name: 'WebHub Apps Bootcamp: Independent Learner, one year of app access' },
  ],
};

// A fixed label that groups these checkouts in the Stripe dashboard.
export const INTEGRATION_ID = 'webhub_bootcamp_tuition_kqvmrtzd';

function reply(status, body) { return { status, body }; }

// ---------------------------------------------------------------------
// 1. START A CHECKOUT
// ---------------------------------------------------------------------
// Returns { status, body }. On success body is { url } (the Stripe page),
// or { paid: true } when the installment turns out to be paid already.
export async function startCheckout({ db, stripe, user, origin }) {
  if (!user || !user.id) return reply(401, { error: 'Sign in to pay.' });
  if (!user.email || !user.email_confirmed_at) {
    return reply(403, { error: 'Confirm your email address first (tap the link we sent you).' });
  }
  if (!stripe) return reply(503, { error: 'Payments are not switched on yet. Nothing was charged.' });

  // What is this student enrolled in?
  const { data: enrollment, error: enrollmentError } = await db.from('enrollments')
    .select('id,package_key').eq('student_id', user.id).eq('status', 'confirmed').maybeSingle();
  if (enrollmentError) throw new Error('Cannot read enrollments.');
  if (!enrollment) return reply(404, { error: 'Enroll first, then pay from My tuition.' });
  const plan = INSTALLMENTS[enrollment.package_key];
  if (!plan) return reply(409, { error: 'Nothing is due for your package today.' });

  // Which installments are already paid?
  const rows = await readPayments(db, enrollment.id);
  const byNumber = new Map(rows.map(r => [r.installment, r]));
  if (rows.some(r => r.status === 'processing')) {
    return reply(409, { error: 'Your last payment is still being processed by your bank. You will see it here when it clears.' });
  }
  const next = plan.find(p => !byNumber.has(p.installment) || byNumber.get(p.installment).status === 'unpaid');
  if (!next) return reply(409, { error: 'Everything for your package is paid. Thank you!' });

  // Make sure the row for this installment exists (a second tap finds it).
  let payment = byNumber.get(next.installment);
  if (!payment) {
    const { error } = await db.from(TABLE).upsert({
      enrollment_id: enrollment.id,
      student_id: user.id,
      package_key: enrollment.package_key,
      installment: next.installment,
      amount_cents: next.amountCents,
    }, { onConflict: 'enrollment_id,installment', ignoreDuplicates: true });
    if (error) throw new Error('Cannot save the payment.');
    payment = await readPayment(db, enrollment.id, next.installment);
  }

  // Is there a Stripe checkout for it already?
  if (payment.checkout_session_id) {
    const session = await findSession(stripe, payment.checkout_session_id);
    if (session && session.status === 'open' && session.url) return reply(200, { url: session.url });
    if (session && session.status === 'complete') {
      // Stripe has it but its message hasn't reached us yet. Record it now.
      await recordSession(db, session, session.livemode);
      return session.payment_status === 'paid'
        ? reply(200, { paid: true })
        : reply(409, { error: 'Your payment is being processed by your bank. You will see it here when it clears.' });
    }
    // Expired (or made with other Stripe keys, for example test keys before
    // going live): a new checkout is needed. Only one request gets to move the
    // counter; the others read the new number and share the same checkout.
    await db.from(TABLE).update({ checkout_attempt: payment.checkout_attempt + 1 })
      .eq('id', payment.id).eq('checkout_attempt', payment.checkout_attempt);
    payment = await readPayment(db, enrollment.id, next.installment);
  } else if (payment.checkout_attempt === 0) {
    await db.from(TABLE).update({ checkout_attempt: 1 }).eq('id', payment.id).eq('checkout_attempt', 0);
    payment = await readPayment(db, enrollment.id, next.installment);
  }

  // Create the Stripe checkout. The same idempotency key always returns the
  // same checkout, so two taps at once can't create two.
  const meta = { payment_id: payment.id, enrollment_id: enrollment.id, installment: String(next.installment) };
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [{
      quantity: 1,
      price_data: { currency: 'usd', unit_amount: next.amountCents, product_data: { name: next.name } },
    }],
    customer_email: user.email,
    client_reference_id: enrollment.id,
    metadata: meta,
    payment_intent_data: { metadata: meta, description: next.name },
    integration_identifier: INTEGRATION_ID,
    success_url: origin + '/?payment=done',
    cancel_url: origin + '/?payment=cancelled',
  }, { idempotencyKey: 'checkout-' + payment.id + '-' + payment.checkout_attempt });

  const { error: saveError } = await db.from(TABLE).update({ checkout_session_id: session.id })
    .eq('id', payment.id).eq('checkout_attempt', payment.checkout_attempt);
  if (saveError) throw new Error('Cannot save the checkout.');
  return reply(200, { url: session.url });
}

// Reads a checkout from Stripe. Returns null if this Stripe account doesn't
// have it (it was made with other keys). Other errors stop the request.
async function findSession(stripe, id) {
  try {
    return await stripe.checkout.sessions.retrieve(id);
  } catch (e) {
    if (e && (e.code === 'resource_missing' || e.statusCode === 404)) return null;
    throw e;
  }
}

async function readPayments(db, enrollmentId) {
  const { data, error } = await db.from(TABLE)
    .select('id,installment,status,checkout_attempt,checkout_session_id')
    .eq('enrollment_id', enrollmentId);
  if (error) throw new Error('Cannot read payments.');
  return data || [];
}

async function readPayment(db, enrollmentId, installment) {
  const { data, error } = await db.from(TABLE)
    .select('id,installment,status,checkout_attempt,checkout_session_id')
    .eq('enrollment_id', enrollmentId).eq('installment', installment).maybeSingle();
  if (error || !data) throw new Error('Cannot read the payment.');
  return data;
}

// ---------------------------------------------------------------------
// 2. STRIPE EVENTS (the webhook)
// ---------------------------------------------------------------------
// The signature is checked before this is called (stripe-webhook/index.ts).
// Returns a short word for the logs. Throws if the database can't be
// reached, so Stripe tries again later.
export async function handleStripeEvent({ db, event, now = new Date() }) {
  const object = event && event.data ? event.data.object : null;
  if (!object) return 'ignored';
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return recordSession(db, object, event.livemode, now);
    case 'checkout.session.async_payment_failed':
      return bankPaymentFailed(db, object);
    case 'charge.refunded':
      return chargeRefunded(db, object, now);
    case 'charge.dispute.created':
      return flagByPaymentIntent(db, object.payment_intent, 'The student opened a dispute in Stripe. Answer it in the Stripe dashboard.');
    default:
      return 'ignored';
  }
}

// A checkout finished. Paid now (card, Link) or later (some bank methods).
async function recordSession(db, session, livemode, now = new Date()) {
  const paymentId = session.metadata && session.metadata.payment_id;
  if (!paymentId) return 'not-ours';
  const { data: row, error } = await db.from(TABLE)
    .select('id,status,amount_cents,payment_intent_id').eq('id', paymentId).maybeSingle();
  if (error) throw new Error('Cannot read the payment.');
  if (!row) return 'unknown-payment';

  const paymentIntent = typeof session.payment_intent === 'string'
    ? session.payment_intent : session.payment_intent && session.payment_intent.id;

  // The amount Stripe took must be the amount owed.
  if (session.amount_total !== row.amount_cents || String(session.currency).toLowerCase() !== 'usd') {
    await flag(db, row.id, 'Stripe amount does not match what was owed. Check this payment in Stripe.');
    return 'amount-mismatch';
  }

  if (row.status === 'paid' || row.status === 'refunded') {
    // Already recorded. A different Stripe payment for the same installment
    // means the student paid twice: someone should refund one.
    if (paymentIntent && row.payment_intent_id !== paymentIntent && session.payment_status === 'paid') {
      await flag(db, row.id, 'This installment was paid twice. Refund the second payment in Stripe.');
      return 'paid-twice';
    }
    return 'already-paid';
  }

  if (session.payment_status === 'paid') {
    const { error: updateError } = await db.from(TABLE).update({
      status: 'paid',
      paid_at: now.toISOString(),
      payment_intent_id: paymentIntent,
      checkout_session_id: session.id,
      livemode: livemode === true,
    }).eq('id', row.id).in('status', ['unpaid', 'processing']);
    if (updateError) throw new Error('Cannot mark the payment paid.');
    return 'paid';
  }

  // Finished, but the bank hasn't sent the money yet.
  if (row.status === 'unpaid') {
    const { error: updateError } = await db.from(TABLE).update({ status: 'processing', checkout_session_id: session.id })
      .eq('id', row.id).eq('status', 'unpaid');
    if (updateError) throw new Error('Cannot update the payment.');
  }
  return 'processing';
}

// A bank payment that was processing didn't go through: the student can pay again.
async function bankPaymentFailed(db, session) {
  const paymentId = session.metadata && session.metadata.payment_id;
  if (!paymentId) return 'not-ours';
  const { error } = await db.from(TABLE).update({ status: 'unpaid' })
    .eq('id', paymentId).eq('status', 'processing');
  if (error) throw new Error('Cannot update the payment.');
  return 'failed';
}

async function chargeRefunded(db, charge, now) {
  const paymentIntent = typeof charge.payment_intent === 'string' ? charge.payment_intent : charge.payment_intent && charge.payment_intent.id;
  if (!paymentIntent) return 'not-ours';
  if (charge.refunded === true) {
    const { data, error } = await db.from(TABLE).update({ status: 'refunded', refunded_at: now.toISOString() })
      .eq('payment_intent_id', paymentIntent).eq('status', 'paid').select('id');
    if (error) throw new Error('Cannot update the payment.');
    return data && data.length ? 'refunded' : 'not-ours';
  }
  return flagByPaymentIntent(db, paymentIntent, 'Part of this payment was refunded in Stripe.');
}

async function flagByPaymentIntent(db, paymentIntent, note) {
  const id = typeof paymentIntent === 'string' ? paymentIntent : paymentIntent && paymentIntent.id;
  if (!id) return 'not-ours';
  const { data, error } = await db.from(TABLE).update({ needs_review: note }).eq('payment_intent_id', id).select('id');
  if (error) throw new Error('Cannot update the payment.');
  return data && data.length ? 'flagged' : 'not-ours';
}

async function flag(db, id, note) {
  const { error } = await db.from(TABLE).update({ needs_review: note }).eq('id', id);
  if (error) throw new Error('Cannot update the payment.');
}
