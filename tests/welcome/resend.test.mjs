import test from 'node:test';
import assert from 'node:assert/strict';
import { createResendTransport } from '../../supabase/functions/_shared/welcome/resend.mjs';

const config = {
  apiKey: 'test-key-not-real',
  from: 'WebHub Apps <team@example.com>',
  replyTo: 'help@example.com',
};
const mail = {
  to: 'student+01@example.org',
  subject: 'Welcome to WebHub Apps',
  html: '<p>Welcome!</p>',
  text: 'Welcome!',
  idempotencyKey: 'bootcamp-welcome/enrollment-234',
};
const id = '49a3999c-0ce1-4ea6-ab68-afcd6dc2e794';

test('Resend sends only the selected recipient and whitelisted content', async () => {
  const calls = [];
  const send = createResendTransport({ ...config, fetchImpl: async (...args) => {
    calls.push(args);
    return Response.json({ id, extra: 'ignored' });
  } });
  assert.deepEqual(await send({ ...mail, cc: 'other@example.org', bcc: 'hidden@example.org',
    from: 'fake@example.org', studentRecord: { private: true } }), { id });
  assert.equal(calls.length, 1);
  const [endpoint, request] = calls[0];
  assert.equal(endpoint, 'https://api.resend.com/emails');
  assert.equal(request.method, 'POST');
  assert.equal(request.redirect, 'error');
  assert.ok(request.signal instanceof AbortSignal);
  const headers = new Headers(request.headers);
  assert.equal(headers.get('content-type'), 'application/json');
  assert.equal(headers.get('authorization'), 'Bearer ' + config.apiKey);
  assert.equal(headers.get('idempotency-key'), mail.idempotencyKey);
  assert.ok(headers.has('user-agent'));
  const { to, subject, html, text } = mail;
  assert.deepEqual(JSON.parse(request.body), { from: config.from, to: [to], subject, html, text, reply_to: config.replyTo });
});

test('accepts a plain sender without a reply address', async () => {
  let posted;
  const send = createResendTransport({ apiKey: config.apiKey, from: 'team@example.com',
    fetchImpl: async (_, init) => { posted = JSON.parse(init.body); return Response.json({ id }); } });
  await send(mail);
  assert.equal(posted.from, 'team@example.com');
  assert.equal(Object.hasOwn(posted, 'reply_to'), false);
});

test('rejects malformed headers and bulk recipients before any call', async () => {
  let count = 0;
  const fetchImpl = async () => { count++; return Response.json({ id }); };
  for (const invalid of [{ apiKey: '' }, { apiKey: 'bad\nkey' }, { from: 'bad <a@example.org>\n' },
    { replyTo: ['one@example.net'] }, { from: 'a@example.org,b@example.org' }, { replyTo: 'a@example.org\r\nbcc:b@example.net' }]) {
    assert.throws(() => createResendTransport({ ...config, ...invalid, fetchImpl }));
  }
  const send = createResendTransport({ ...config, fetchImpl });
  for (const invalid of [{ to: ['a@example.org'] }, { to: 'a@example.org, b@example.org' }, { to: 'a@bad' },
    { to: 'a@example.org\rbcc:b@example.net' }, { subject: 'Hi\nCc: other' }, { subject: 'a\u2028b' },
    { idempotencyKey: 'x'.repeat(257) }, { idempotencyKey: 'a\nb' }, { idempotencyKey: undefined },
    { text: ' ' }, { html: null }]) {
    await assert.rejects(send({ ...mail, ...invalid }));
  }
  assert.equal(count, 0);
});

test('Resend errors and malformed receipts are sanitized and never retried automatically', async () => {
  const privateData = mail.to + ' ' + config.apiKey;
  for (const response of [
    () => { throw new Error(privateData); },
    () => new Response(privateData, { status: 429 }),
    () => new Response(privateData),
    () => Response.json({}),
    () => Response.json({ id: '' }),
    () => Response.json({ id: privateData }),
  ]) {
    let calls = 0;
    const send = createResendTransport({ ...config, fetchImpl: async () => { calls++; return response(); } });
    await assert.rejects(send(mail), error => {
      assert.ok(!error.message.includes(mail.to) && !error.message.includes(config.apiKey));
      assert.equal(error.cause, undefined);
      return true;
    });
    assert.equal(calls, 1);
  }
});
