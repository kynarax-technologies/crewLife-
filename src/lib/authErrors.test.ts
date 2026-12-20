import test from 'node:test';
import assert from 'node:assert/strict';
import { mapFirebaseAuthError } from './authErrors.ts';

test('mapFirebaseAuthError explains missing password policy requirements cleanly', () => {
  const err = Object.assign(
    new Error(
      'Firebase: Missing password requirements: [Password must contain a non-alphanumeric character] (auth/password-does-not-meet-requirements).',
    ),
    { code: 'auth/password-does-not-meet-requirements' },
  );
  const out = mapFirebaseAuthError(err);
  assert.match(out, /symbol/i);
  assert.doesNotMatch(out, /firebase:/i);
  assert.doesNotMatch(out, /auth\//i);
});

test('mapFirebaseAuthError covers multiple missing policy items and generic fallback', () => {
  const err = Object.assign(
    new Error('Missing password requirements: [uppercase, numeric]'),
    { code: 'auth/password-does-not-meet-requirements' },
  );
  const out = mapFirebaseAuthError(err);
  assert.match(out, /uppercase letter/i);
  assert.match(out, /number/i);

  const generic = mapFirebaseAuthError({ code: 'auth/password-does-not-meet-requirements' });
  assert.match(generic, /8 characters/i);
  assert.match(generic, /symbol/i);
});

test('mapFirebaseAuthError translates sign-in, popup, account-disabled, and phone errors cleanly', () => {
  assert.match(
    mapFirebaseAuthError({ code: 'auth/invalid-login-credentials' }),
    /incorrect email address or password/i,
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/user-disabled' }),
    /disabled/i,
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/account-exists-with-different-credential' }),
    /original method/i,
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/credential-already-in-use' }),
    /phone number is already linked/i,
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/billing-not-enabled' }),
    /email link instead/i,
  );
  assert.match(
    mapFirebaseAuthError({ code: 'auth/cancelled-popup-request' }),
    /window was closed/i,
  );
});

test('mapFirebaseAuthError never leaks unknown raw Firebase errors', () => {
  const out = mapFirebaseAuthError({
    code: 'auth/some-future-code',
    message: 'Firebase: Internal secret detail (auth/some-future-code).',
  });
  assert.doesNotMatch(out, /firebase:/i);
  assert.doesNotMatch(out, /some-future-code/i);
});
