// Supabase Edge Function: enroll
//
// The app calls this when a signed-in student accepts the agreement.
// It saves the enrollment and then handles the welcome email.
// All the rules are in ../_shared/enroll.mjs (tested with `npm test`).
//
// Secrets are set in the Supabase dashboard (Edge Functions > Secrets),
// never in this file. See the README for the list.

import { createClient } from 'npm:@supabase/supabase-js@2';
import { enroll } from '../_shared/enroll.mjs';

const env = (name: string) => Deno.env.get(name) ?? '';

// Only the bootcamp site may call this from a browser.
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

Deno.serve(async (req: Request) => {
  const headers = corsHeaders(req.headers.get('Origin') ?? '');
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

  let body = {};
  try { body = await req.json(); } catch { /* empty or not JSON: enroll() rejects it */ }

  try {
    const result = await enroll({
      db, user, body,
      env: {
        WELCOME_EMAIL_MODE: env('WELCOME_EMAIL_MODE'),
        RESEND_API_KEY: env('RESEND_API_KEY'),
        WELCOME_FROM: env('WELCOME_FROM'),
        WELCOME_REPLY_TO: env('WELCOME_REPLY_TO'),
        WELCOME_APP_ORIGIN: env('WELCOME_APP_ORIGIN') || undefined,
        ANNUAL_RENEWAL_TERMS: env('ANNUAL_RENEWAL_TERMS'),
      },
    });
    return send(result.status, result.body);
  } catch {
    // No details in the response or the logs: they could hold personal data.
    return send(500, { error: 'Something went wrong. Your enrollment may not be saved. Please try again.' });
  }
});
