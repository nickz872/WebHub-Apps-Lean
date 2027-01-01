// ENROLLMENT AND WELCOME EMAIL (server only)
//
// The "enroll" Edge Function calls enroll(). The tests call it too, with a
// pretend database and a pretend email service.
//
// Rules this file follows:
// - The browser sends only the package name, the student's names and
//   "agreed: true". It never sends a price or an email address. Prices come
//   from PACKAGES below, and the email address comes from the signed-in account.
// - The enrollment is saved first. The welcome email comes after, so a failed
//   email never removes or changes a saved enrollment.
// - Each student gets only their own package's terms (welcome/welcome.mjs).
// - No real email is sent unless WELCOME_EMAIL_MODE is "live".
// - Nothing here moves money or starts a payroll deduction.

import { createWelcomeService } from './welcome/welcome.mjs';
import { supabaseEnrollmentStore } from './welcome/backend.mjs';
import { createResendTransport } from './welcome/resend.mjs';

// The three paid packages. The price is set here, on the server.
export const PACKAGES = {
  standard: { amountCents: 350000 },      // $3,500 deferred tuition
  introductory: { amountCents: 50000 },   // $500 in two weekly $250 installments
  annual: { amountCents: 4900 },          // $49 for one year of app access
};

// Plan names the app already saves, mapped to the canonical names.
const PLAN_NAMES = { standard: 'standard', intro: 'introductory', introductory: 'introductory', annual: 'annual' };

export function canonicalPackage(value) {
  return typeof value === 'string' && Object.hasOwn(PLAN_NAMES, value) ? PLAN_NAMES[value] : null;
}

const TABLE = 'enrollments';
const TIME_ZONE = 'America/New_York';     // dates follow WebHub Apps' calendar in Orlando
const CLAIM_MINUTES = 15;                 // a stuck send can be retried after this long
const RECEIPT_LOST = /Provider accepted email/;   // the welcome module's message when a receipt can't be saved

// Today's date as YYYY-MM-DD in Orlando.
export function todayIn(now, timeZone = TIME_ZONE) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
function addDays(ymd, days) {
  const d = new Date(ymd + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
// The last day of a one-year period: Jan 1, 2027 -> Dec 31, 2027.
function lastDayOfYear(ymd) {
  const d = new Date(ymd + 'T00:00:00Z');
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

// A short, single-line name. Returns null when it isn't usable.
function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  if (!name || name.length > 120 || /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name)) return null;
  return name;
}

function reply(status, body) { return { status, body }; }

// Builds the row to save. Dates and renewal wording come from the server.
export function buildEnrollmentRow({ user, packageKey, studentName, acceptedName, env, now }) {
  const today = todayIn(now);
  const row = {
    student_id: user.id,
    status: 'confirmed',
    package_key: packageKey,
    amount_cents: PACKAGES[packageKey].amountCents,
    currency: 'USD',
    student_name: studentName,
    student_email: user.email,
    accepted_name: acceptedName,
  };
  if (packageKey === 'introductory') {
    row.first_due_on = today;                 // first $250: at enrollment
    row.second_due_on = addDays(today, 7);    // second $250: one week later
  }
  if (packageKey === 'annual') {
    row.access_starts_on = today;
    row.access_ends_on = lastDayOfYear(today);
    row.renewal_terms = env.ANNUAL_RENEWAL_TERMS.trim();
  }
  return row;
}

// Main entry point. Returns { status, body } for the HTTP response.
export async function enroll({ db, user, body, env = {}, now = new Date(), fetchImpl }) {
  if (!user || !user.id) return reply(401, { error: 'Sign in to enroll.' });
  if (!user.email || !user.email_confirmed_at) {
    return reply(403, { error: 'Confirm your email address first (tap the link we sent you).' });
  }
  body = body && typeof body === 'object' ? body : {};
  const packageKey = canonicalPackage(body.package);
  if (!packageKey) return reply(400, { error: 'Choose a package: standard, introductory or annual.' });
  if (body.agreed !== true) return reply(400, { error: 'Accept the agreement to enroll.' });
  const acceptedName = cleanName(body.acceptedName);
  if (!acceptedName) return reply(400, { error: 'Type your full name to accept.' });
  const studentName = cleanName(body.studentName) || acceptedName;

  // Already enrolled? Then don't save a second row. Just make sure the
  // welcome email went out (calling again is a safe retry).
  const existing = await findConfirmed(db, user.id);
  let enrollmentId;
  let created = false;
  if (existing) {
    if (existing.package_key !== packageKey) {
      return reply(409, { error: 'You are already enrolled in the ' + existing.package_key + ' package.', package: existing.package_key });
    }
    enrollmentId = existing.id;
  } else {
    if (packageKey === 'annual' && !(typeof env.ANNUAL_RENEWAL_TERMS === 'string' && env.ANNUAL_RENEWAL_TERMS.trim())) {
      // No approved renewal wording yet: refuse rather than save an incomplete record.
      return reply(409, { error: 'The annual package is not open yet.' });
    }
    const row = buildEnrollmentRow({ user, packageKey, studentName, acceptedName, env, now });
    const { data, error } = await db.from(TABLE).insert(row).select('id').single();
    if (error) {
      // Two taps at once: the database kept the first one.
      if (error.code === '23505') {
        const again = await findConfirmed(db, user.id);
        if (!again || again.package_key !== packageKey) return reply(409, { error: 'You are already enrolled.' });
        enrollmentId = again.id;
      } else {
        return reply(500, { error: 'Could not save your enrollment. Nothing was charged. Please try again.' });
      }
    } else {
      enrollmentId = data.id;
      created = true;
    }
  }

  const email = await sendWelcome({ db, enrollmentId, env, now, fetchImpl });
  return reply(created ? 201 : 200, { enrollment: { id: enrollmentId, package: packageKey, created }, email });
}

async function findConfirmed(db, studentId) {
  const { data, error } = await db.from(TABLE).select('id,package_key')
    .eq('student_id', studentId).eq('status', 'confirmed').maybeSingle();
  if (error) throw new Error('Cannot read enrollments.');
  return data;
}

// Sends the welcome email once. Returns a short status for the app:
// sent, already-sent, simulated, in-progress or failed.
export async function sendWelcome({ db, enrollmentId, env = {}, now = new Date(), fetchImpl }) {
  const live = env.WELCOME_EMAIL_MODE === 'live';

  // 1. Read where it stands.
  const { data: row, error } = await db.from(TABLE)
    .select('id,welcome_message_id,welcome_claimed_at,welcome_last_error').eq('id', enrollmentId).maybeSingle();
  if (error || !row) return { status: 'failed', reason: 'Enrollment not found.' };
  if (row.welcome_message_id) return { status: 'already-sent' };
  // Resend took an earlier email but its receipt wasn't saved. Never send again
  // by itself: someone checks Resend first, then clears welcome_last_error
  // (if no email went out) or fills in welcome_message_id (if it did).
  if (typeof row.welcome_last_error === 'string' && RECEIPT_LOST.test(row.welcome_last_error)) {
    return { status: 'needs-check', reason: 'An earlier email may have been sent. Check Resend before sending again.' };
  }

  const store = supabaseEnrollmentStore({ db, table: TABLE });

  // Simulated delivery (the default): build and check the email, send nothing,
  // record nothing, so a real send can still happen later.
  if (!live) {
    const simulate = createWelcomeService({
      loadEnrollment: store.loadEnrollment,
      markAccepted: async () => {},
      send: async () => ({ id: 'simulated' }),
      allowedOrigin: env.WELCOME_APP_ORIGIN,
    });
    try {
      await simulate(enrollmentId);
      return { status: 'simulated' };
    } catch (e) {
      await note(db, enrollmentId, { welcome_last_error: safeReason(e) });
      return { status: 'failed', reason: safeReason(e) };
    }
  }

  // 2. Claim it, so two servers never send the same email at the same time.
  const claimedAt = row.welcome_claimed_at ? new Date(row.welcome_claimed_at) : null;
  if (claimedAt && now - claimedAt < CLAIM_MINUTES * 60000) return { status: 'in-progress' };
  let claim = db.from(TABLE).update({ welcome_claimed_at: now.toISOString() })
    .eq('id', enrollmentId).is('welcome_message_id', null);
  claim = row.welcome_claimed_at ? claim.eq('welcome_claimed_at', row.welcome_claimed_at) : claim.is('welcome_claimed_at', null);
  const { data: claimed, error: claimError } = await claim.select('id').maybeSingle();
  if (claimError) return { status: 'failed', reason: 'Could not start the email.' };
  if (!claimed) return { status: 'in-progress' };

  // 3. Send through Resend with the key kept on the server.
  let transport;
  try {
    transport = createResendTransport({
      apiKey: env.RESEND_API_KEY, from: env.WELCOME_FROM,
      replyTo: env.WELCOME_REPLY_TO || undefined, fetchImpl,
    });
  } catch (e) {
    await note(db, enrollmentId, { welcome_claimed_at: null, welcome_last_error: safeReason(e) });
    return { status: 'failed', reason: safeReason(e) };
  }
  const welcome = createWelcomeService({ ...store, send: transport, allowedOrigin: env.WELCOME_APP_ORIGIN });
  try {
    const result = await welcome(enrollmentId);
    await note(db, enrollmentId, { welcome_claimed_at: null, welcome_last_error: null });
    return { status: result.status === 'already-accepted' ? 'already-sent' : 'sent' };
  } catch (e) {
    const reason = safeReason(e);
    // If Resend took the email but saving its ID failed, keep the claim so it
    // isn't sent again right away. Someone checks Resend before retrying.
    const keepClaim = RECEIPT_LOST.test(reason);
    await note(db, enrollmentId, keepClaim ? { welcome_last_error: reason } : { welcome_claimed_at: null, welcome_last_error: reason });
    return { status: 'failed', reason };
  }
}

// Error messages from the email modules never include names, addresses or keys.
// Anything unexpected is replaced with a general message.
function safeReason(e) {
  const text = e && typeof e.message === 'string' ? e.message : '';
  return /^[\w .,'()\-/]{1,200}$/.test(text) && !/@/.test(text) ? text : 'The welcome email could not be prepared.';
}

async function note(db, id, values) {
  try { await db.from(TABLE).update(values).eq('id', id); } catch { /* the enrollment itself is already saved */ }
}
