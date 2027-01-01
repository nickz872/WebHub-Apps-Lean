// Supabase Edge Function: pay
//
// The app calls this when a signed-in student taps Pay in My tuition.
// It opens a Stripe Checkout page for the next installment the student owes
// and sends back its address. Stripe shows card, Link and the other payment
// methods turned on in the Stripe dashboard.
// All the rules are in ../_shared/payments.mjs (tested with `npm test`).
//
// Secrets are set in the Supabase dashboard (Edge Functions > Secrets),
// never in this file. This function needs STRIPE_SECRET_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2';
import Stripe from 'npm:stripe@23';
import { startCheckout } from '../_shared/payments.mjs';

const env = (name: string) => Deno.env.get(name) ?? '';

// Only the bootcamp site may call this from a browser, and Stripe sends the
// student back to the same site.
const allowedOrigins = (env('APP_ORIGINS') || 'https://webhub-apps-lean.vercel.app')
  .split(',').map((o) => o.trim()).filter(Boolean);

function corsHeaders(origin: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Content-Type': 'application/json',
    'Vary': 'Origin',
  };
  if (allowedOrigins.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

// One Stripe client for the whole function. No key means payments are off.
const stripeKey = env('STRIPE_SECRET_KEY');
const stripe = stripeKey ? new Stripe(stripeKey, { httpClient: Stripe.createFetchHttpClient() }) : null;

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get('Origin') ?? '';
  const headers = corsHeaders(requestOrigin);
  const send = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return send(405, { error: 'Use POST.' });

  // The service role key is provided to Edge Functions by Supabase itself.
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Who is calling: checked with Supabase Auth from the sign-in token.
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  let user = null;
  if (token) {
    const { data } = await db.auth.getUser(token);
    user = data?.user ?? null;
  }

  // Stripe sends the student back to the site they came from, if it is allowed.
  const origin = allowedOrigins.includes(requestOrigin) ? requestOrigin : allowedOrigins[0];

  try {
    const result = await startCheckout({ db, stripe, user, origin });
    return send(result.status, result.body);
  } catch (e) {
    // Only Stripe's error type goes in the logs (it never holds card details).
    console.error('pay failed:', (e as { type?: string })?.type ?? 'error');
    return send(500, { error: 'We could not open the payment page. Nothing was charged. Please try again.' });
  }
});
