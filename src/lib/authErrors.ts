/**
 * Maps Firebase Auth error codes and messages to clear, user-facing copy
 * without exposing raw "Firebase: ... (auth/...)" technical strings or
 * internal Console links to end users.
 */
export function mapFirebaseAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
      ? err.code.toLowerCase()
      : '';
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();

  const matches = (...tokens: string[]) =>
    tokens.some((t) => code === t || lower.includes(t));

  if (matches('auth/password-does-not-meet-requirements', 'password-does-not-meet-requirements', 'missing password requirements')) {
    const missing: string[] = [];
    if (lower.includes('non-alphanumeric') || lower.includes('special')) {
      missing.push('a symbol (e.g. ! @ # $ %)');
    }
    if (lower.includes('upper')) missing.push('an uppercase letter');
    if (lower.includes('lower')) missing.push('a lowercase letter');
    if (lower.includes('numeric') || lower.includes('number') || lower.includes('digit')) {
      missing.push('a number');
    }
    if (lower.includes('length') || lower.includes('characters')) {
      missing.push('at least 8 characters');
    }
    if (missing.length > 0) {
      return `Please choose a stronger password that includes ${missing.join(', ')}.`;
    }
    return 'Please choose a password with at least 8 characters, including uppercase and lowercase letters, a number, and a symbol (e.g. ! @ # $ %).';
  }

  if (matches('auth/weak-password', 'weak-password')) {
    return 'Please choose a password with at least 8 characters, including uppercase and lowercase letters, a number, and a symbol (e.g. ! @ # $ %).';
  }
  if (matches('auth/email-already-in-use', 'email-already-in-use', 'email_exists')) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (
    matches(
      'auth/invalid-credential',
      'auth/invalid-login-credentials',
      'auth/wrong-password',
      'auth/user-not-found',
      'invalid-credential',
      'invalid_login_credentials',
    )
  ) {
    return 'Incorrect email address or password. Please check and try again.';
  }
  if (matches('auth/invalid-email', 'auth/missing-email', 'invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (matches('auth/missing-password', 'missing-password')) {
    return 'Please enter your password.';
  }
  if (matches('auth/user-disabled', 'user-disabled', 'user_disabled')) {
    return 'This account has been disabled. Please contact CrewLife support for help.';
  }
  if (matches('auth/too-many-requests', 'too-many-requests', 'too_many_attempts_try_later')) {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (matches('auth/quota-exceeded', 'quota-exceeded')) {
    return 'Verification service is temporarily busy. Please wait a few minutes and try again.';
  }
  if (matches('auth/network-request-failed', 'network-request-failed')) {
    return 'Network error while reaching the sign-in service. Please check your connection and try again.';
  }
  if (matches('auth/timeout')) {
    return 'The sign-in request timed out. Please check your connection and try again.';
  }
  if (
    matches(
      'auth/popup-closed-by-user',
      'auth/cancelled-popup-request',
      'popup-closed-by-user',
      'cancelled-popup-request',
    )
  ) {
    return 'The sign-in window was closed before finishing. Please try again.';
  }
  if (matches('auth/popup-blocked', 'popup-blocked')) {
    return 'Your browser blocked the Google sign-in window. Please allow pop-ups or open CrewLife directly in Safari or Chrome.';
  }
  if (
    matches(
      'auth/operation-not-allowed',
      'operation-not-allowed',
      'password_login_disabled',
    )
  ) {
    return 'This sign-in method is currently unavailable. Please continue with Google, or try again shortly.';
  }
  if (matches('auth/unauthorized-domain', 'unauthorized-domain')) {
    return 'Sign-in is not yet enabled on this web address. Please contact CrewLife support or try again shortly.';
  }
  if (matches('auth/account-exists-with-different-credential', 'account-exists-with-different-credential')) {
    return 'An account already exists with this email using a different sign-in method. Please sign in with your original method.';
  }
  if (matches('auth/credential-already-in-use', 'credential-already-in-use')) {
    return 'That phone number is already linked to another account. Please use a different number or verify by email.';
  }
  if (matches('auth/requires-recent-login', 'requires-recent-login')) {
    return 'For your security, please sign out and sign back in before completing this action.';
  }
  if (matches('auth/user-token-expired', 'auth/invalid-user-token', 'token-expired')) {
    return 'Your session has expired. Please sign in again.';
  }
  if (matches('auth/invalid-action-code', 'auth/expired-action-code')) {
    return 'This verification or reset link has expired or was already used. Please request a fresh link.';
  }
  if (matches('auth/billing-not-enabled', 'billing-not-enabled')) {
    return 'SMS verification is temporarily unavailable. Please verify your account using your email link instead.';
  }
  if (matches('auth/invalid-phone-number', 'auth/missing-phone-number')) {
    return 'That phone number format looks invalid. Please include your country code and try again.';
  }
  if (matches('auth/invalid-verification-code', 'invalid-verification-code')) {
    return 'That 6-digit code does not match. Please double-check your SMS and try again.';
  }
  if (matches('auth/code-expired', 'auth/session-expired', 'code-expired')) {
    return 'That verification code has expired. Please request a new SMS code.';
  }
  if (
    matches(
      'auth/captcha-check-failed',
      'auth/invalid-app-credential',
      'auth/missing-app-credential',
    )
  ) {
    return 'Security verification could not complete right now. Please verify using your email link instead.';
  }
  if (matches('auth/web-storage-unsupported', 'web-storage-unsupported')) {
    return 'Your browser is blocking local storage needed for sign-in. Please disable private-mode restrictions or enable cookies.';
  }
  if (matches('auth/internal-error', 'internal-error')) {
    return 'A temporary sign-in error occurred. Please wait a moment and try again.';
  }

  return 'We couldn’t complete sign-in just now. Please try again, or contact support if the issue persists.';
}
