import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  getMissingPasswordRequirements,
  isIdentityVerified,
  isValidOtpCode,
  maskEmail,
  normalizePhoneToE164,
  validateEmailAddress,
} from './authValidation.ts';

test('validateEmailAddress accepts standard emails and rejects malformed input', () => {
  assert.equal(validateEmailAddress('crew@airline.com'), true);
  assert.equal(validateEmailAddress('  pilot.jane+1@example.co.uk  '), true);
  assert.equal(validateEmailAddress('not-an-email'), false);
  assert.equal(validateEmailAddress('a@b'), false);
  assert.equal(validateEmailAddress(''), false);
});

test('evaluatePasswordStrength enforces 8+ chars and scores mixed rules', () => {
  assert.equal(evaluatePasswordStrength('Ab1!').score, 1);
  assert.equal(evaluatePasswordStrength('Ab1!').label, 'Too short');
  assert.equal(evaluatePasswordStrength('lowercaseonly').score, 1);
  assert.equal(evaluatePasswordStrength('Lower123').score, 3);
  assert.equal(evaluatePasswordStrength('Lower123').meetsPolicy, false);
  assert.deepEqual(getMissingPasswordRequirements('Lower123'), ['a symbol (e.g. ! @ # $ %)']);
  assert.equal(evaluatePasswordStrength('SkyCrew!2026').score, 4);
  assert.equal(evaluatePasswordStrength('SkyCrew!2026').label, 'Strong');
  assert.equal(evaluatePasswordStrength('SkyCrew!2026').meetsPolicy, true);
  assert.deepEqual(getMissingPasswordRequirements('SkyCrew!2026'), []);
  assert.deepEqual(getMissingPasswordRequirements('abc'), [
    'at least 8 characters',
    'an uppercase letter',
    'a number',
    'a symbol (e.g. ! @ # $ %)',
  ]);
});

test('normalizePhoneToE164 normalizes local, trunk-zero, and pasted international numbers', () => {
  assert.equal(normalizePhoneToE164('+974', '5512 3456'), '+97455123456');
  assert.equal(normalizePhoneToE164('+44', '07700 900123'), '+447700900123');
  assert.equal(normalizePhoneToE164('+974', '+971 50 123 4567'), '+971501234567');
  assert.equal(normalizePhoneToE164('+974', '00447700900123'), '+447700900123');
  assert.equal(normalizePhoneToE164('+974', '123'), null);
  assert.equal(normalizePhoneToE164('+974', ''), null);
});

test('isValidOtpCode requires exactly 6 ASCII digits', () => {
  assert.equal(isValidOtpCode('123456'), true);
  assert.equal(isValidOtpCode(' 004921 '), true);
  assert.equal(isValidOtpCode('12345'), false);
  assert.equal(isValidOtpCode('1234567'), false);
  assert.equal(isValidOtpCode('12a456'), false);
});

test('isIdentityVerified accepts either verified email or verified phone number', () => {
  assert.equal(isIdentityVerified({ emailVerified: true, phoneNumber: null }), true);
  assert.equal(isIdentityVerified({ emailVerified: false, phoneNumber: '+97455123456' }), true);
  assert.equal(isIdentityVerified({ emailVerified: false, phoneNumber: '' }), false);
  assert.equal(isIdentityVerified({ emailVerified: undefined, phoneNumber: null }), false);
});

test('maskEmail preserves first/last local characters and domain', () => {
  assert.equal(maskEmail('captain@crewlife.app'), 'c•••••n@crewlife.app');
  assert.equal(maskEmail('a@b.com'), 'a@b.com');
});
