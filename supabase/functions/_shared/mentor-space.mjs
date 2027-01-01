import { timingSafeEqual } from 'node:crypto';

// Placeholder for Astra's classification. Only announcements need review.
// Check the actual message even when the caller omits or mislabels its topic.
const reviewSignals = [
  // Currency, tuition and pay
  /\p{Sc}|&(?:dollar|euro|pound|yen);|\b(?:money|cash|usd|eur|gbp|dollars?|cents?|tuition|costs?|fees?|prices?|pricing|discounts?|refunds?|scholarships?)\b/iu,
  /\b(?:pay|paid|paychecks?|payroll|payments?|salar(?:y|ies)|wages?|bonus(?:es)?|stipends?|compensation|raises?|funding|grants?)\b/i,
  // Employment
  /\b(?:jobs?|careers?|employ(?:ment|ers?|ees?|ed)?|hir(?:e[ds]?|ing)|recruit(?:ing|ment)?|internships?|vacanc(?:y|ies)|positions?|open roles?|work offers?)\b/i,
  // Relative dates, weekdays, months and numeric dates
  /\b(?:dates?|deadlines?|today|tonight|tomorrow|yesterday|weekends?|(?:next|last|this) (?:week|month|year)|in \d+ (?:days?|weeks?|months?))\b/i,
  /\b(?:mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs(?:day)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?)\b/i,
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i,
  /\bmay\s+\d|\b(?:in|by|from|until|next|this|of|early|late|\d{1,2}(?:st|nd|rd|th)?) may\b/i,
  /\b(?:20\d{2}|\d{1,2}\/\d{1,2}|\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4})\b/,
];

function needsReview(text) {
  const normalized = text.normalize('NFKC')
    .replace(/&#(x[\da-f]+|\d+);?/gi, (_, n) => {
      const value = Number.parseInt(n.replace(/^x/i, ''), /^x/i.test(n) ? 16 : 10);
      return value <= 0x10ffff ? String.fromCodePoint(value) : ' ';
    })
    .replace(/&nbsp;|\s+/gi, ' ');
  const plain = normalized.replace(/<[^<>]*>/g, '');
  return reviewSignals.some(rule => rule.test(normalized) || rule.test(plain));
}

function creation(body) {
  const { kind, title, summary = '', code = '', topic = '' } = body;
  if (!['app', 'website', 'announcement', 'idea'].includes(kind) ||
      ![title, summary, code, topic].every(field => typeof field === 'string') ||
      !title.trim() || title.trim().length > 200 || (!summary.trim() && !code.trim()) ||
      (['app', 'website'].includes(kind) && !code.trim())) return null;

  const needs_approval = kind === 'announcement' && needsReview([topic, title, summary, code].join(' '));
  return { kind, title: title.trim(), summary: summary.trim(), code, needs_approval };
}

function isServer(token, serviceKey) {
  if (!token || !serviceKey) return false;
  const encoder = new TextEncoder();
  const supplied = encoder.encode(token);
  const expected = encoder.encode(serviceKey);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function handleMentorSpace(request, { db, serviceKey, allowedOrigins }) {
  const origin = request.headers.get('Origin');
  const headers = {
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  const send = (status, body) => Response.json(body, { status, headers });
  if (origin && !allowedOrigins.includes(origin)) return send(403, { error: 'Origin denied.' });
  if (origin) headers['Access-Control-Allow-Origin'] = origin;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return send(405, { error: 'Use POST.' });

  const token = request.headers.get('Authorization')?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!token) return send(401, { error: 'Authentication required.' });
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return send(400, { error: 'Expected a JSON object.' });
  }

  try {
    if (body.action === 'approve') {
      if (typeof body.id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(body.id)) {
        return send(400, { error: 'Invalid item ID.' });
      }
      const { data, error } = await db.auth.getUser(token);
      if (error || !data?.user || data.user.is_anonymous) return send(401, { error: 'Sign in again.' });
      // The service-only SQL function checks profiles.role at the time of approval.
      const result = await db.rpc('approve_mentor_space_item', {
        item_id: body.id, reviewer_id: data.user.id,
      });
      if (result.error) throw result.error;
      if (result.data !== true) return send(403, { error: 'Only admins can approve pending items.' });
      return send(200, { approved: true });
    }

    if (origin || !isServer(token, serviceKey)) return send(403, { error: 'Server only.' });
    if (body.action !== undefined && body.action !== 'create') return send(400, { error: 'Invalid action.' });
    const row = creation(body);
    if (!row) return send(400, { error: 'Provide a valid kind, title and content.' });
    const { data, error } = await db.from('mentor_space_items').insert(row)
      .select('id, needs_approval').single();
    if (error) throw error;
    return send(201, data);
  } catch {
    return send(500, { error: 'Could not save the Mentor Space change.' });
  }
}
