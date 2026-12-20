import test from 'node:test';
import assert from 'node:assert/strict';
import { ApiError, readApiJson, sanitizeUserErrorMessage } from './http.ts';

test('readApiJson parses valid 200 JSON responses', async () => {
  const res = new Response(JSON.stringify({ ok: true, count: 3 }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  const data = await readApiJson<{ ok: boolean; count: number }>(res);
  assert.deepEqual(data, { ok: true, count: 3 });
});

test('readApiJson turns Vercel plain-text 500 into a friendly ApiError instead of SyntaxError', async () => {
  const res = new Response('A server error has occurred\n\nFUNCTION_INVOCATION_FAILED\n', {
    status: 500,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
  await assert.rejects(
    () => readApiJson(res, 'Unable to load your workspace.'),
    (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 500);
      assert.equal(err.code, 'SERVER_UNAVAILABLE');
      assert.equal(
        err.message,
        'The CrewLife server is temporarily unavailable. Please try again in a moment.',
      );
      return true;
    },
  );
});

test('readApiJson turns HTML 502 error pages into a friendly ApiError', async () => {
  const res = new Response('<!DOCTYPE html><html><body>502 Bad Gateway</body></html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html' },
  });
  await assert.rejects(
    () => readApiJson(res),
    (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 502);
      assert.match(err.message, /temporarily unavailable/i);
      return true;
    },
  );
});

test('readApiJson preserves JSON error code and status', async () => {
  const res = new Response(
    JSON.stringify({ error: 'Please verify your email first.', code: 'VERIFICATION_REQUIRED' }),
    { status: 403, headers: { 'Content-Type': 'application/json' } },
  );
  await assert.rejects(
    () => readApiJson(res),
    (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 403);
      assert.equal(err.code, 'VERIFICATION_REQUIRED');
      assert.equal(err.message, 'Please verify your email first.');
      return true;
    },
  );
});

test('readApiJson handles empty 503 body cleanly', async () => {
  const res = new Response('', { status: 503 });
  await assert.rejects(
    () => readApiJson(res),
    (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, 'SERVER_UNAVAILABLE');
      return true;
    },
  );
});

test('sanitizeUserErrorMessage masks raw JSON parse errors and keeps real messages', () => {
  assert.equal(
    sanitizeUserErrorMessage(`Unexpected token 'A', "A server e"... is not valid JSON`),
    'The CrewLife server is temporarily unavailable. Please try again in a moment.',
  );
  assert.equal(
    sanitizeUserErrorMessage('Your account has been suspended.'),
    'Your account has been suspended.',
  );
});
