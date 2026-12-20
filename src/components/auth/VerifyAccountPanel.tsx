import { useEffect, useRef, useState } from 'react';
import type { ConfirmationResult, RecaptchaVerifier, User } from 'firebase/auth';
import {
  ArrowRight,
  CheckCircle2,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  COUNTRY_DIAL_OPTIONS,
  isValidOtpCode,
  maskEmail,
  normalizePhoneToE164,
} from '../../lib/authValidation';
import {
  confirmPhoneOtpCode,
  createPhoneRecaptcha,
  logOut,
  refreshCurrentUserVerification,
  sendPhoneOtpCode,
  sendVerificationEmailToCurrentUser,
} from '../../lib/firebase';
import { sanitizeUserErrorMessage } from '../../lib/http';

interface VerifyAccountPanelProps {
  user: User;
  isDark: boolean;
  onVerified: () => Promise<void> | void;
  externalError?: string | null;
  friendlyError: (err: unknown) => string;
}

type VerifyMethod = 'email' | 'phone';

const RESEND_COOLDOWN_SEC = 60;

export function VerifyAccountPanel({
  user,
  isDark,
  onVerified,
  externalError,
  friendlyError,
}: VerifyAccountPanelProps) {
  const [method, setMethod] = useState<VerifyMethod>('email');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Email verification state
  const [emailCooldown, setEmailCooldown] = useState(0);

  // Phone verification state
  const [dialCode, setDialCode] = useState('+974');
  const [phoneInput, setPhoneInput] = useState('');
  const [sentToPhone, setSentToPhone] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [phoneCooldown, setPhoneCooldown] = useState(0);

  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (emailCooldown <= 0) return;
    const id = window.setInterval(() => setEmailCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [emailCooldown]);

  useEffect(() => {
    if (phoneCooldown <= 0) return;
    const id = window.setInterval(() => setPhoneCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [phoneCooldown]);

  useEffect(() => {
    return () => {
      try {
        recaptchaRef.current?.clear();
      } catch {
        // Ignore cleanup errors on already-cleared widgets
      }
      recaptchaRef.current = null;
    };
  }, []);

  const clearAlerts = () => {
    setLocalError(null);
    setStatusMessage(null);
  };

  const resetRecaptcha = () => {
    try {
      recaptchaRef.current?.clear();
    } catch {
      // Ignore clear failures
    }
    recaptchaRef.current = null;
  };

  const handleCheckEmailVerified = async () => {
    setBusy(true);
    clearAlerts();
    try {
      const result = await refreshCurrentUserVerification();
      if (result.verified) {
        setStatusMessage('Account verified. Opening your dashboard…');
        await onVerified();
      } else {
        setLocalError(
          'Your email is not verified yet. Please click the verification link in your inbox (check spam/junk), then try again.',
        );
      }
    } catch (err) {
      setLocalError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendEmail = async () => {
    if (emailCooldown > 0) return;
    setBusy(true);
    clearAlerts();
    try {
      await sendVerificationEmailToCurrentUser();
      setEmailCooldown(RESEND_COOLDOWN_SEC);
      setStatusMessage('A fresh verification link has been sent to your email.');
    } catch (err) {
      setLocalError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendSmsCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    clearAlerts();
    const e164 = normalizePhoneToE164(dialCode, phoneInput);
    if (!e164) {
      setLocalError('Please enter a valid mobile phone number including digits only.');
      return;
    }

    setBusy(true);
    try {
      resetRecaptcha();
      const verifier = createPhoneRecaptcha('cl-phone-recaptcha');
      recaptchaRef.current = verifier;
      const result = await sendPhoneOtpCode(e164, verifier);
      setConfirmation(result);
      setSentToPhone(e164);
      setOtpDigits(['', '', '', '', '', '']);
      setPhoneCooldown(RESEND_COOLDOWN_SEC);
      setStatusMessage(`We sent a 6-digit verification code to ${e164}.`);
      window.setTimeout(() => otpRefs.current[0]?.focus(), 60);
    } catch (err) {
      resetRecaptcha();
      setLocalError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleOtpChange = (idx: number, raw: string) => {
    const digitsOnly = raw.replace(/\D/g, '');
    if (!digitsOnly) {
      setOtpDigits((prev) => {
        const next = [...prev];
        next[idx] = '';
        return next;
      });
      return;
    }

    // Handle multi-digit paste or SMS autofill smoothly
    if (digitsOnly.length > 1) {
      const sliced = digitsOnly.slice(0, 6).split('');
      setOtpDigits((prev) => {
        const next = [...prev];
        sliced.forEach((d, offset) => {
          if (idx + offset < 6) next[idx + offset] = d;
        });
        return next;
      });
      const targetIdx = Math.min(5, idx + sliced.length - 1);
      otpRefs.current[targetIdx]?.focus();
      return;
    }

    setOtpDigits((prev) => {
      const next = [...prev];
      next[idx] = digitsOnly;
      return next;
    });
    if (idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[idx] && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      otpRefs.current[idx - 1]?.focus();
    } else if (e.key === 'ArrowRight' && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleConfirmSmsCode = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const code = otpDigits.join('');
    if (!confirmation) {
      setLocalError('Please request a verification code first.');
      return;
    }
    if (!isValidOtpCode(code)) {
      setLocalError('Please enter all 6 digits from your SMS message.');
      return;
    }

    setBusy(true);
    try {
      await confirmPhoneOtpCode(confirmation, code);
      setStatusMessage('Phone number verified. Opening your dashboard…');
      await onVerified();
    } catch (err) {
      setLocalError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  };

  const displayError = localError
    ? sanitizeUserErrorMessage(localError)
    : externalError
      ? sanitizeUserErrorMessage(externalError)
      : null;
  const inputCls = isDark
    ? 'bg-[#120A2A]/78 border-[#6E5F92]/50 text-white placeholder:text-[#A99EC4] focus:border-[#A774F2]'
    : 'bg-[#F8F6FC] border-[#D3C8EA] text-[#1A122E] placeholder:text-[#786D91] focus:border-[#783AD6]';

  return (
    <div className="cl-panel-swap">
      <div className="text-center mb-5">
        <div
          className={`w-12 h-12 mx-auto mb-3 rounded-2xl flex items-center justify-center border ${
            isDark
              ? 'bg-[#2C1856]/75 border-[#9A60EC]/45 text-[#F9D8A1]'
              : 'bg-[#EFE8FB] border-[#9A60EC]/30 text-[#6D3DC4]'
          }`}
        >
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h2
          className={`font-display text-2xl font-bold tracking-tight ${
            isDark ? 'text-white' : 'text-[#1A122E]'
          }`}
        >
          Verify your account
        </h2>
        <p className={`mt-1.5 text-sm ${isDark ? 'text-[#D6CEE8]' : 'text-[#5B5074]'}`}>
          Choose email link or a 6-digit SMS code to continue.
        </p>
      </div>

      {/* Method switcher */}
      <div
        role="tablist"
        aria-label="Verification method"
        className={`grid grid-cols-2 gap-1 p-1 rounded-xl border mb-5 ${
          isDark
            ? 'bg-[#120A2A]/75 border-[#6E5F92]/40'
            : 'bg-[#F2ECFA] border-[#D3C8EA]'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={method === 'email'}
          onClick={() => {
            setMethod('email');
            clearAlerts();
          }}
          className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            method === 'email'
              ? isDark
                ? 'bg-[#342063] text-white shadow-sm'
                : 'bg-white text-[#1A122E] shadow-sm'
              : isDark
                ? 'text-[#B9B1C9] hover:text-white'
                : 'text-[#5B5074] hover:text-[#1A122E]'
          }`}
        >
          <MailCheck className="w-3.5 h-3.5" />
          Email Link
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === 'phone'}
          onClick={() => {
            setMethod('phone');
            clearAlerts();
          }}
          className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            method === 'phone'
              ? isDark
                ? 'bg-[#342063] text-white shadow-sm'
                : 'bg-white text-[#1A122E] shadow-sm'
              : isDark
                ? 'text-[#B9B1C9] hover:text-white'
                : 'text-[#5B5074] hover:text-[#1A122E]'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5" />
          Phone Code
        </button>
      </div>

      {method === 'email' ? (
        <div key="email-tab" className="cl-panel-swap space-y-4">
          <div
            className={`rounded-xl p-4 border text-xs leading-relaxed ${
              isDark
                ? 'bg-[#120A2A]/60 border-[#6E5F92]/40 text-[#DDD5EE]'
                : 'bg-[#F8F6FC] border-[#DDD4ED] text-[#3F3559]'
            }`}
          >
            <p className="font-medium mb-1">
              Verification email sent to{' '}
              <span className={isDark ? 'text-[#F9D8A1]' : 'text-[#6D3DC4]'}>
                {user.email ? maskEmail(user.email) : 'your email address'}
              </span>
            </p>
            <p className={isDark ? 'text-[#B9B1C9]' : 'text-[#5B5074]'}>
              Open the message, click the verification link, then return here and press{' '}
              <strong className={isDark ? 'text-white' : 'text-[#1A122E]'}>
                I’ve verified — Continue
              </strong>
              .
            </p>
          </div>

          {displayError && (
            <div
              role="alert"
              className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                isDark
                  ? 'border-[#F07183]/50 bg-[#F07183]/12 text-[#FFD6DC]'
                  : 'border-[#C22B45]/35 bg-[#C22B45]/8 text-[#8F192D]'
              }`}
            >
              {displayError}
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-center gap-2 ${
                isDark
                  ? 'border-[#42C99A]/45 bg-[#42C99A]/12 text-[#C8F7E6]'
                  : 'border-[#168661]/35 bg-[#42C99A]/12 text-[#0E5E43]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleCheckEmailVerified}
            className="group w-full py-3 px-5 rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60 shadow-[0_12px_28px_-10px_rgba(154,96,236,0.7)] hover:brightness-110"
            style={{
              background: 'linear-gradient(90deg, #7C3AED 0%, #9A60EC 55%, #B478F5 100%)',
            }}
          >
            <span>{busy ? 'Checking status…' : "I've verified — Continue"}</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
          </button>

          <button
            type="button"
            disabled={busy || emailCooldown > 0}
            onClick={handleResendEmail}
            className={`w-full py-2.5 px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 border cursor-pointer disabled:opacity-55 ${
              isDark
                ? 'bg-[#120A2A]/55 border-[#7A6A9E]/45 text-[#E5DEF5] hover:bg-[#241449]/75'
                : 'bg-white border-[#CFC3E8] text-[#3F3559] hover:bg-[#F3EEFB]'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {emailCooldown > 0
                ? `Resend email in ${emailCooldown}s`
                : 'Resend verification email'}
            </span>
          </button>
        </div>
      ) : (
        <div key="phone-tab" className="cl-panel-swap space-y-4">
          {!confirmation ? (
            <form onSubmit={handleSendSmsCode} className="space-y-3.5" noValidate>
              <p className={`text-xs leading-relaxed ${isDark ? 'text-[#C8BFE0]' : 'text-[#5B5074]'}`}>
                Enter your mobile number to receive a one-time 6-digit SMS short code.
              </p>

              <div className="flex gap-2">
                <select
                  aria-label="Country dial code"
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  className={`rounded-xl px-2.5 py-3 text-xs font-medium border outline-none transition-colors w-[112px] shrink-0 ${inputCls}`}
                >
                  {COUNTRY_DIAL_OPTIONS.map((c) => (
                    <option key={c.code} value={c.dial} className={isDark ? 'bg-[#171226]' : 'bg-white'}>
                      {c.code} {c.dial}
                    </option>
                  ))}
                </select>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="5512 3456"
                  aria-label="Mobile phone number"
                  className={`flex-1 min-w-0 rounded-xl px-3.5 py-3 text-sm border outline-none transition-colors font-mono-num ${inputCls}`}
                />
              </div>

              {displayError && (
                <div
                  role="alert"
                  className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                    isDark
                      ? 'border-[#F07183]/50 bg-[#F07183]/12 text-[#FFD6DC]'
                      : 'border-[#C22B45]/35 bg-[#C22B45]/8 text-[#8F192D]'
                  }`}
                >
                  {displayError}
                </div>
              )}

              {statusMessage && (
                <div
                  role="status"
                  className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                    isDark
                      ? 'border-[#42C99A]/45 bg-[#42C99A]/12 text-[#C8F7E6]'
                      : 'border-[#168661]/35 bg-[#42C99A]/12 text-[#0E5E43]'
                  }`}
                >
                  {statusMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="group w-full py-3 px-5 rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60 shadow-[0_12px_28px_-10px_rgba(154,96,236,0.7)] hover:brightness-110"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9A60EC 55%, #B478F5 100%)',
                }}
              >
                <span>{busy ? 'Sending code…' : 'Send 6-digit code'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleConfirmSmsCode} className="space-y-4" noValidate>
              <div className="flex items-center justify-between text-xs">
                <span className={isDark ? 'text-[#DDD5EE]' : 'text-[#3F3559]'}>
                  Code sent to <strong className="font-mono-num">{sentToPhone}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmation(null);
                    setOtpDigits(['', '', '', '', '', '']);
                    clearAlerts();
                  }}
                  className={`font-medium hover:underline cursor-pointer ${
                    isDark ? 'text-[#C195FF]' : 'text-[#6D3DC4]'
                  }`}
                >
                  Change
                </button>
              </div>

              <div
                className="grid grid-cols-6 gap-2"
                role="group"
                aria-label="6-digit SMS verification code"
              >
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    aria-label={`Digit ${idx + 1}`}
                    className={`w-full h-12 text-center text-lg font-bold font-mono-num rounded-xl border outline-none transition-all ${inputCls}`}
                  />
                ))}
              </div>

              {displayError && (
                <div
                  role="alert"
                  className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                    isDark
                      ? 'border-[#F07183]/50 bg-[#F07183]/12 text-[#FFD6DC]'
                      : 'border-[#C22B45]/35 bg-[#C22B45]/8 text-[#8F192D]'
                  }`}
                >
                  {displayError}
                </div>
              )}

              {statusMessage && (
                <div
                  role="status"
                  className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                    isDark
                      ? 'border-[#42C99A]/45 bg-[#42C99A]/12 text-[#C8F7E6]'
                      : 'border-[#168661]/35 bg-[#42C99A]/12 text-[#0E5E43]'
                  }`}
                >
                  {statusMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || otpDigits.join('').length < 6}
                className="group w-full py-3 px-5 rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60 shadow-[0_12px_28px_-10px_rgba(154,96,236,0.7)] hover:brightness-110"
                style={{
                  background: 'linear-gradient(90deg, #7C3AED 0%, #9A60EC 55%, #B478F5 100%)',
                }}
              >
                <span>{busy ? 'Verifying…' : 'Verify code & continue'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                disabled={busy || phoneCooldown > 0}
                onClick={() => handleSendSmsCode()}
                className={`w-full py-2 px-4 rounded-xl text-xs font-medium inline-flex items-center justify-center gap-2 border cursor-pointer disabled:opacity-55 ${
                  isDark
                    ? 'bg-[#120A2A]/55 border-[#7A6A9E]/45 text-[#E5DEF5] hover:bg-[#241449]/75'
                    : 'bg-white border-[#CFC3E8] text-[#3F3559] hover:bg-[#F3EEFB]'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{phoneCooldown > 0 ? `Resend code in ${phoneCooldown}s` : 'Resend SMS code'}</span>
              </button>
            </form>
          )}
        </div>
      )}

      {/* Invisible reCAPTCHA mount target for Firebase Phone Auth */}
      <div id="cl-phone-recaptcha" aria-hidden="true" />

      <div className="mt-5 pt-4 border-t border-white/10 text-center">
        <button
          type="button"
          onClick={() => logOut()}
          className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:underline ${
            isDark ? 'text-[#CFC6E4] hover:text-white' : 'text-[#5B5074] hover:text-[#1A122E]'
          }`}
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign out & use a different account
        </button>
      </div>
    </div>
  );
}
