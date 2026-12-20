export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    minLength: boolean;
    hasMixedCase: boolean;
    hasUppercase: boolean;
    hasLowercase: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
  };
  meetsPolicy: boolean;
}

export interface CountryDialOption {
  code: string;
  name: string;
  dial: string;
}

export const COUNTRY_DIAL_OPTIONS: CountryDialOption[] = [
  { code: 'QA', name: 'Qatar', dial: '+974' },
  { code: 'AE', name: 'UAE', dial: '+971' },
  { code: 'SA', name: 'Saudi Arabia', dial: '+966' },
  { code: 'BH', name: 'Bahrain', dial: '+973' },
  { code: 'KW', name: 'Kuwait', dial: '+965' },
  { code: 'OM', name: 'Oman', dial: '+968' },
  { code: 'GB', name: 'United Kingdom', dial: '+44' },
  { code: 'US', name: 'United States / Canada', dial: '+1' },
  { code: 'FR', name: 'France', dial: '+33' },
  { code: 'DE', name: 'Germany', dial: '+49' },
  { code: 'ES', name: 'Spain', dial: '+34' },
  { code: 'IT', name: 'Italy', dial: '+39' },
  { code: 'NL', name: 'Netherlands', dial: '+31' },
  { code: 'TR', name: 'Türkiye', dial: '+90' },
  { code: 'EG', name: 'Egypt', dial: '+20' },
  { code: 'ZA', name: 'South Africa', dial: '+27' },
  { code: 'IN', name: 'India', dial: '+91' },
  { code: 'PK', name: 'Pakistan', dial: '+92' },
  { code: 'PH', name: 'Philippines', dial: '+63' },
  { code: 'SG', name: 'Singapore', dial: '+65' },
  { code: 'JP', name: 'Japan', dial: '+81' },
  { code: 'AU', name: 'Australia', dial: '+61' },
];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const E164_RE = /^\+[1-9]\d{6,14}$/;
const OTP_6_RE = /^\d{6}$/;

export function validateEmailAddress(raw: string): boolean {
  const trimmed = raw.trim();
  return trimmed.length <= 254 && EMAIL_RE.test(trimmed);
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const checks = {
    minLength: password.length >= 8,
    hasUppercase,
    hasLowercase,
    hasMixedCase: hasUppercase && hasLowercase,
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
  };

  const meetsPolicy =
    checks.minLength && checks.hasMixedCase && checks.hasNumber && checks.hasSymbol;

  if (password.length < 8) {
    return {
      score: password.length === 0 ? 0 : 1,
      label: 'Too short',
      checks,
      meetsPolicy: false,
    };
  }

  let points = 1;
  if (checks.hasMixedCase) points += 1;
  if (checks.hasNumber) points += 1;
  if (checks.hasSymbol) points += 1;

  const score = Math.min(4, points) as 1 | 2 | 3 | 4;
  const label: PasswordStrength['label'] =
    score === 4 ? 'Strong' : score === 3 ? 'Good' : score === 2 ? 'Fair' : 'Weak';

  return { score, label, checks, meetsPolicy };
}

export function getMissingPasswordRequirements(password: string): string[] {
  const { checks } = evaluatePasswordStrength(password);
  const missing: string[] = [];
  if (!checks.minLength) missing.push('at least 8 characters');
  if (!checks.hasUppercase) missing.push('an uppercase letter');
  if (!checks.hasLowercase) missing.push('a lowercase letter');
  if (!checks.hasNumber) missing.push('a number');
  if (!checks.hasSymbol) missing.push('a symbol (e.g. ! @ # $ %)');
  return missing;
}

export function normalizePhoneToE164(dialCode: string, localInput: string): string | null {
  const raw = localInput.trim();
  if (!raw) return null;

  // If the user pasted a full international number starting with +, normalize it directly.
  if (raw.startsWith('+')) {
    const cleaned = '+' + raw.slice(1).replace(/\D/g, '');
    return E164_RE.test(cleaned) ? cleaned : null;
  }

  const dialDigits = dialCode.replace(/\D/g, '');
  let localDigits = raw.replace(/\D/g, '');

  // Drop international exit prefix 00 if typed
  if (localDigits.startsWith('00')) {
    localDigits = localDigits.slice(2);
    const cleaned = '+' + localDigits;
    return E164_RE.test(cleaned) ? cleaned : null;
  }

  // Drop single trunk leading zero common in local mobile formats (e.g., 07700 900123 -> 7700900123)
  if (localDigits.startsWith('0') && localDigits.length >= 8) {
    localDigits = localDigits.replace(/^0+/, '');
  }

  // Avoid doubling dial code if the user already included it without '+'
  if (dialDigits && localDigits.startsWith(dialDigits) && localDigits.length > dialDigits.length + 6) {
    const candidate = '+' + localDigits;
    if (E164_RE.test(candidate)) return candidate;
  }

  const combined = `+${dialDigits}${localDigits}`;
  return E164_RE.test(combined) ? combined : null;
}

export function isValidOtpCode(raw: string): boolean {
  return OTP_6_RE.test(raw.trim());
}

export function isIdentityVerified(identity: {
  emailVerified?: boolean | null;
  phoneNumber?: string | null;
}): boolean {
  return identity.emailVerified === true || Boolean(identity.phoneNumber?.trim());
}

export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.indexOf('@');
  if (at <= 1) return trimmed;
  const local = trimmed.slice(0, at);
  const domain = trimmed.slice(at);
  return `${local[0]}${'•'.repeat(Math.min(Math.max(local.length - 2, 2), 6))}${local.slice(-1)}${domain}`;
}
