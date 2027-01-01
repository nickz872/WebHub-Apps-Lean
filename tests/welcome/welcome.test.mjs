import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWelcome, createWelcomeService } from '../../supabase/functions/_shared/welcome/welcome.mjs';

// All examples are synthetic. No real account, database, clock, or email service is used.
const allowedOrigin = 'https://example.org';
const common = {
  id: 'enr_123',
  status: 'confirmed',
  studentName: 'Alex',
  studentEmail: 'alex@example.com',
  currency: 'USD',
  agreementUrl: allowedOrigin + '/agreements/enr_123',
  welcomeMessageId: null,
};
const annual = {
  ...common, packageKey: 'annual', amountCents: 4900,
  accessStartsOn: '2027-01-12', accessEndsOn: '2028-01-11',
  renewalTerms: 'Your access renews automatically unless you cancel.',
};
const introductory = {
  ...common, packageKey: 'introductory', amountCents: 50000,
  firstDueOn: '2027-01-29', secondDueOn: '2027-02-05',
};
const standard = { ...common, packageKey: 'standard', amountCents: 350000 };
const render = record => renderWelcome(record, { allowedOrigin });
const visible = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ');

function backend(record, overrides = {}) {
  const calls = { loaded: [], sent: [], accepted: [] };
  const welcome = createWelcomeService({
    allowedOrigin,
    loadEnrollment: async id => { calls.loaded.push(id); return record; },
    send: async mail => { calls.sent.push(mail); return { id: 'msg_123' }; },
    markAccepted: async (id, messageId) => { calls.accepted.push([id, messageId]); },
    ...overrides,
  });
  return { welcome, calls };
}

const annualPrice = /\$49(?!\d)/;
const initialPrice = /\$(?:500|250)(?!\d)/;
const deferredPrice = /\$3,?500(?!\d)/;

for (const [record, required, excluded] of [
  [annual, [annualPrice, /January 12, 2027/, /January 11, 2028/], [initialPrice, deferredPrice]],
  [introductory, [/\$500/, /\$250/, /January 29, 2027/, /February 5, 2027/], [annualPrice, deferredPrice]],
  [standard, [deferredPrice, /payroll/i], [annualPrice, initialPrice]],
]) {
  test(record.packageKey + ' renders one financial agreement in HTML and text', () => {
    const { subject, html, text } = render(record);
    assert.ok(subject.trim() && !/[\r\n]/.test(subject));
    assert.doesNotMatch(html, /<\s*(?:script|iframe|form|input|select|button)\b|\son\w+\s*=|javascript:/i);
    for (const part of [html, text]) {
      assert.ok(part.includes(record.agreementUrl));
      assert.doesNotMatch(part, /\[(?:STUDENT|WEBHUB)_\w+\]|\{\{[^}]+\}\}/);
      // Check the full source as well as the displayed text for hidden alternatives.
      for (const pattern of excluded) assert.doesNotMatch(part, pattern);
    }
    for (const part of [visible(html), text.replace(/\s+/g, ' ')]) {
      assert.ok(part.includes(record.studentName));
      for (const pattern of required) assert.match(part, pattern);
      if (record === annual) {
        assert.ok(part.includes(annual.renewalTerms));
        assert.match(part, /(?:no\b|not\b|doesn.t\b|without\b|exclude\w*)[^.]{0,80}(?:job|employment)|(?:job|employment)[^.]{0,80}(?:not\b|excluded)/i);
      }
    }
  });
}

test('only the saved renewal terms are used, including a change in renewal policy', () => {
  const renewalTerms = 'Renewal is manual. Your account expires unless you extend access.';
  const { html, text } = render({ ...annual, renewalTerms });
  for (const part of [visible(html), text]) {
    assert.ok(part.includes(renewalTerms));
    assert.ok(!part.includes(annual.renewalTerms));
  }
});

test('HTML escapes names and renewal text while plain text remains readable', () => {
  const studentName = 'Renée & Sam';
  const renewalTerms = 'Review terms A & B before renewing.';
  const { html, text } = render({ ...annual, studentName, renewalTerms });
  assert.match(html, /Renée &amp; Sam/);
  assert.match(html, /A &amp; B/);
  assert.ok(text.includes(studentName) && text.includes(renewalTerms));
});

test('saved package selection controls the message even if unused columns have old data', () => {
  const { html, text } = render({ ...annual, ...introductory, ...standard });
  for (const part of [html, text]) {
    assert.match(part, deferredPrice);
    assert.doesNotMatch(part, /January 12, 2027|January 29, 2027|February 5, 2027/);
    assert.ok(!part.includes(annual.renewalTerms));
  }
});

test('incomplete and inconsistent financial records fail before delivery', async () => {
  for (const invalid of [
    { ...annual, packageKey: 'unknown' }, { ...annual, packageKey: '__proto__' },
    { ...annual, packageKey: null }, { ...annual, packageKey: ['annual', 'standard'] },
    { ...annual, amountCents: 50000 }, { ...introductory, amountCents: 4900 },
    { ...standard, amountCents: 349999 }, { ...annual, currency: 'EUR' },
    { ...annual, studentName: '   ' }, { ...annual, accessStartsOn: undefined },
    { ...annual, accessEndsOn: null }, { ...annual, accessEndsOn: '2026-01-11' },
    { ...annual, accessStartsOn: '2027-02-29' }, { ...annual, renewalTerms: '' },
    { ...annual, renewalTerms: undefined }, { ...introductory, firstDueOn: '' },
    { ...introductory, secondDueOn: '2027-02-06' }, { ...introductory, secondDueOn: '2027-02-30' },
    { ...annual, agreementUrl: 'https://example.org.evil.example/terms' },
    { ...annual, agreementUrl: 'https://example.org@evil.example/terms' },
    { ...annual, agreementUrl: 'http://example.org/terms' },
    { ...annual, agreementUrl: 'javascript:alert(1)' },
  ]) {
    assert.throws(() => render(invalid));
    const { welcome, calls } = backend(invalid);
    await assert.rejects(async () => welcome(common.id));
    assert.deepEqual(calls.sent, []);
    assert.deepEqual(calls.accepted, []);
  }
});

test('service takes a single enrollment ID and routes to the saved student', async () => {
  const { welcome, calls } = backend(annual);
  await assert.rejects(async () => welcome({ id: common.id, packageKey: 'standard', to: 'other@example.net' }));
  assert.deepEqual(calls.sent, []);
  await welcome(common.id);
  assert.equal(calls.loaded.at(-1), common.id);
  assert.equal(calls.sent.length, 1);
  const mail = calls.sent[0];
  assert.equal(mail.to, common.studentEmail);
  assert.ok(mail.idempotencyKey);
  for (const [key, value] of Object.entries(render(annual))) assert.equal(mail[key], value);
  assert.deepEqual(calls.accepted, [[common.id, 'msg_123']]);
});

test('unconfirmed, unrelated or unsafe records cannot trigger a send', async () => {
  for (const record of [
    null, { ...annual, id: 'enr_other' }, { ...annual, status: 'cancelled' },
    { ...annual, status: 'pending' }, { ...annual, studentEmail: '' },
    { ...annual, studentEmail: 'first@example.org,second@example.org' },
    { ...annual, studentEmail: 'a@example.org\r\nBcc: b@example.org' },
  ]) {
    const { welcome, calls } = backend(record);
    await assert.rejects(async () => welcome(common.id));
    assert.deepEqual(calls.sent, []);
    assert.deepEqual(calls.accepted, []);
  }
});

test('accepted email IDs prevent later delivery attempts', async () => {
  const { welcome, calls } = backend({ ...introductory, welcomeMessageId: 'msg_already_sent' });
  await welcome(common.id);
  assert.deepEqual(calls.sent, []);
  assert.deepEqual(calls.accepted, []);
});

test('failure propagates, does not record success, and the retry uses the same key', async () => {
  const keys = [];
  const { welcome, calls } = backend(standard, {
    send: async ({ idempotencyKey }) => {
      keys.push(idempotencyKey);
      if (keys.length === 1) throw new Error('Delivery failed');
      return { id: 'msg_retry' };
    },
  });
  await assert.rejects(async () => welcome(common.id));
  assert.deepEqual(calls.accepted, []);
  await welcome(common.id);
  assert.ok(keys[0] && keys[0] === keys[1]);
  assert.deepEqual(calls.accepted, [[common.id, 'msg_retry']]);
});
