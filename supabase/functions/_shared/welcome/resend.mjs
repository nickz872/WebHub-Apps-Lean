// Server-only REST transport. No network request is made until send() is called.
const address = /^[a-z0-9_%+'-]+(?:\.[a-z0-9_%+'-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;
const fromName = /^[\p{L}\p{N} .&'_-]{1,80} <([^<>]+)>$/u;
const textPresent = value => typeof value === 'string' && value.trim().length > 0;
const validAddress = value => typeof value === 'string' && value.length <= 254 &&
  value.indexOf('@') <= 64 && address.test(value);

export function createResendTransport({ apiKey, from, replyTo, fetchImpl = globalThis.fetch } = {}) {
  if (typeof apiKey !== 'string' || !/^[!-~]+$/.test(apiKey)) {
    throw new Error('Missing or invalid Resend API key.');
  }
  const sender = typeof from === 'string' && (fromName.exec(from)?.[1] ?? from);
  if (!validAddress(sender)) throw new Error('Invalid sender address.');
  if (replyTo !== undefined && !validAddress(replyTo)) throw new Error('Invalid reply address.');
  if (typeof fetchImpl !== 'function') throw new Error('A server-side fetch implementation is required.');

  return async function send({ to, subject, html, text, idempotencyKey } = {}) {
    if (!validAddress(to)) throw new Error('One recipient email address is required.');
    if (!textPresent(subject) || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(subject)) {
      throw new Error('A single-line subject is required.');
    }
    if (!textPresent(html) || !textPresent(text)) throw new Error('HTML and plain text are required.');
    if (typeof idempotencyKey !== 'string' || !/^[a-zA-Z0-9._:/-]{1,256}$/.test(idempotencyKey)) {
      throw new Error('Invalid message idempotency key.');
    }

    // Never forward extra properties (including cc, bcc, headers or enrollment records).
    const signal = AbortSignal.timeout(10_000);
    let response;
    let result;
    try {
      response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        signal,
        headers: {
          'Authorization': 'Bearer ' + apiKey,
          'Content-Type': 'application/json',
          'User-Agent': 'webhub-bootcamp/1.0',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({ from, to: [to], subject, html, text, reply_to: replyTo }),
      });
      if (response.ok) result = await response.json();
      else await response.body?.cancel();
    } catch {
      // Transport errors and provider payloads can include private details.
      throw new Error(signal.aborted ? 'Resend request timed out.' : 'Resend request failed or returned invalid JSON.');
    }
    if (!response.ok) throw new Error('Resend rejected the request (HTTP ' + response.status + ').');
    if (typeof result?.id !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(result.id)) {
      throw new Error('Invalid Resend message ID.');
    }
    return { id: result.id };
  };
}
