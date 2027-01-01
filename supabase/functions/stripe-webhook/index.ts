// Supabase Edge Function: stripe-webhook
//
// Stripe calls this address when something happens to a payment (paid,
// bank payment failed, refunded, disputed). It is the only place that marks
// an installment paid.
//
// Every message is checked with the webhook signing secret first, so nobody
// but Stripe can mark a payment paid.
// All the rules are in ../_shared/payments.mjs (tested with `npm test`).
//
// Secrets (Supabase dashboard, Edge Functions > Secrets):
//   STRIPE_SECRET_KEY      the same key the "pay" function uses
//   STRIPE_WEBHOOK_SECRET  the signing secret of this webhook in Stripe (starts with whsec_)

import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@23';
import { handleStripeEvent } from '../_shared/payments.mjs';

const env = (name: string) => Deno.env.get(name) ?? '';

const stripeKey = env('STRIPE_SECRET_KEY');
const webhookSecret = env('STRIPE_WEBHOOK_SECRET');
const stripe = stripeKey ? new Stripe(stripeKey, { httpClient: Stripe.createFetchHttpClient() }) : null;
const cryptoProvider = Stripe.createSubtleCryptoProvider();

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('Use POST.', { status: 405 });
  if (!stripe || !webhookSecret) return new Response('Payments are not switched on.', { status: 503 });

  // 1. Check that Stripe really sent this (the raw body is needed for that).
  const signature = req.headers.get('Stripe-Signature') ?? '';
  const rawBody = await req.text();
  let event;
  try {
    event = await stripe.webhooks.constructEventAsync(rawBody, signature, webhookSecret, undefined, cryptoProvider);
  } catch {
    return new Response('Bad signature.', { status: 400 });
  }

  // 2. Record it. If the database can't be reached, answer 500 and Stripe
  //    sends the same event again later (recording it twice is safe).
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  try {
    const outcome = await handleStripeEvent({ db, event });
    console.log('stripe event', event.type, outcome);   // no personal data
    return new Response(JSON.stringify({ received: true }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  } catch {
    console.error('stripe event failed', event.type);
    return new Response('Try again later.', { status: 500 });
  }
});
