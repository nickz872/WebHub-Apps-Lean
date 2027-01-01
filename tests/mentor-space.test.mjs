// Exercise the Edge Function handler offline. The SQL test checks the real role rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { handleMentorSpace } from '../supabase/functions/_shared/mentor-space.mjs';

const origin = 'https://bootcamp.example.org';
const itemId = '11111111-1111-4111-8111-111111111111';
const adminId = '22222222-2222-4222-8222-222222222222';
const post = { kind: 'announcement', title: 'Welcome', summary: 'You may now try Code lab version 1.2.' };

function setup() {
  const rows = [], calls = [];
  const db = {
    auth: {
      async getUser(token) {
        if (token === 'expired') return { error: { message: 'Token expired' } };
        const user = { id: token === 'admin' ? adminId : 'student-id', is_anonymous: token === 'guest' };
        return { data: { user } };
      },
    },
    from(table) {
      assert.equal(table, 'mentor_space_items');
      return {
        insert(row) { rows.push(row); return this; },
        select() { return this; },
        async single() { return { data: { id: itemId, needs_approval: rows.at(-1).needs_approval } }; },
      };
    },
    async rpc(name, args) {
      calls.push({ name, args });
      return { data: args.reviewer_id === adminId };
    },
  };
  function call(body, token = 'server', browserOrigin) {
    const headers = {};
    if (token) headers.Authorization = 'Bearer ' + token;
    if (browserOrigin) headers.Origin = browserOrigin;
    const request = new Request(origin, { method: 'POST', headers, body: JSON.stringify(body) });
    return handleMentorSpace(request, { db, serviceKey: 'server', allowedOrigins: [origin] });
  }
  return { rows, calls, call };
}

test('only a server call can create a row, even with a valid admin session', async () => {
  const { call, rows } = setup();
  assert.equal((await call(post, null)).status, 401);
  for (const token of ['student', 'admin', 'forged']) {
    assert.equal((await call(post, token)).status, 403);
  }
  assert.equal((await call(post, 'server', origin)).status, 403);
  assert.equal(rows.length, 0);
});

test('money, jobs and dates wait for review regardless of supplied approval fields', async () => {
  const { call, rows } = setup();
  for (const content of [
    { title: 'A $250 bonus' }, { summary: 'We are hiring!' }, { code: '<p>Next Monday</p>' },
    { summary: 'Class starts in May.' }, { code: '<p>&#36;50</p>' }, { summary: 'We are hir<b>ing</b>!' },
    { summary: 'Class starts 2027-03-05' }, { topic: 'money' }, { topic: 'jobs' }, { topic: 'dates' },
  ]) {
    const item = { ...post, ...content };
    const response = await call({ ...item, needs_approval: false, approved_at: 'now', approved_by: adminId });
    assert.equal(response.status, 201);
    assert.deepEqual(rows.at(-1), { kind: item.kind, title: item.title, summary: item.summary,
      code: item.code ?? '', needs_approval: true });
  }
});

test('ordinary announcements and other kinds post immediately, preserving the source', async () => {
  const { call, rows } = setup();
  const code = '<button>Calculate $5 tip</button>';
  for (const item of [post, { kind: 'idea', title: 'Jobs board', summary: 'Build a prototype.' },
    { kind: 'app', title: 'Calculator', code }, { kind: 'website', title: 'Example', code }]) {
    assert.equal((await call({ ...item, needs_approval: true })).status, 201);
    assert.equal(rows.at(-1).needs_approval, false);
    assert.equal(rows.at(-1).code, item.code ?? '');
  }
  assert.equal((await call({ ...post, kind: 'unknown' })).status, 400);
  assert.equal((await call({ ...post, kind: 'app' })).status, 400);
  assert.equal(rows.length, 4);
});

test('approval uses the verified user ID and honors the database decision', async () => {
  const { call, calls, rows } = setup();
  const request = { action: 'approve', id: itemId, approved_by: adminId, reviewer_id: adminId };
  assert.equal((await call(request, 'admin', 'https://other.example.org')).status, 403);
  assert.equal((await call(request, 'expired', origin)).status, 401);
  assert.equal((await call(request, 'guest', origin)).status, 401);
  assert.equal((await call({ ...request, id: 'bad' }, 'admin', origin)).status, 400);
  assert.equal(calls.length, 0);
  assert.equal((await call(request, 'student', origin)).status, 403);
  assert.equal(calls[0].args.reviewer_id, 'student-id');
  const response = await call(request, 'admin', origin);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { approved: true });
  assert.deepEqual(calls[1], {
    name: 'approve_mentor_space_item', args: { item_id: itemId, reviewer_id: adminId },
  });
  assert.equal(rows.length, 0);
});
