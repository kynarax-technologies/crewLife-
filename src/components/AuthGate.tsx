import { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Globe2,
  MessageSquareText,
  PiggyBank,
  Plane,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { CrewLifeMark } from './ui/CrewLifeMark';
import { ThemeToggle } from './ui/ThemeToggle';
import { signInWithGoogle } from '../lib/firebase';

interface AuthGateProps {
  errorMessage?: string | null;
}

export function AuthGate({ errorMessage }: AuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setLocalError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete sign-in.';
      if (msg.includes('popup-closed-by-user')) {
        setLocalError('Sign-in was cancelled before finishing. Please try again when ready.');
      } else {
        setLocalError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  const displayError = localError || errorMessage;

  return (
    <div className="min-h-screen flex flex-col bg-cl-midnight text-cl-text">
      {/* Strict 3-zone top bar */}
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between gap-8">
        <a href="#top" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <CrewLifeMark size={30} />
          <span className="font-display text-xl font-bold tracking-tight text-cl-text">
            CrewLife
          </span>
        </a>
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-cl-muted">
          <a href="#questions" className="hover:text-cl-text whitespace-nowrap shrink-0">
            Why CrewLife
          </a>
          <a href="#modules" className="hover:text-cl-text whitespace-nowrap shrink-0">
            Features
          </a>
          <a href="#privacy" className="hover:text-cl-text whitespace-nowrap shrink-0">
            Privacy
          </a>
        </nav>
        <div className="flex items-center gap-2.5 shrink-0">
          <ThemeToggle compact />
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="cl-btn-primary px-4 py-2 text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1 w-full max-w-6xl mx-auto px-6 pt-6 pb-20 md:pt-14">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-center">
            <p className="text-xs font-medium text-cl-gold tracking-wide mb-3.5">
              Personal finance & lifestyle platform for aviation professionals
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold leading-[1.12] tracking-[-0.015em] text-cl-text max-w-2xl [text-wrap:balance]">
              Your finances, your travels, your life.{' '}
              <span className="text-cl-purple">All in check.</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-cl-muted leading-relaxed max-w-xl">
              Manage irregular schedules, multi-currency layover spending, separate salary and
              per-diem income, savings goals, personal trips, and everyday commitments from one
              calm workspace.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="cl-btn-primary px-6 py-3 text-sm inline-flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <span>{signingIn ? 'Connecting with Google…' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href="#modules"
                className="cl-btn-secondary px-5 py-3 text-sm inline-flex items-center justify-center"
              >
                Explore features
              </a>
            </div>

            {displayError && (
              <div
                role="alert"
                className="mt-5 max-w-lg rounded-xl border border-cl-error/45 bg-cl-error/10 px-4 py-3 text-sm text-cl-text"
              >
                {displayError}
              </div>
            )}

            <p className="mt-6 text-xs text-cl-muted">
              Protected account sign-in · Private personal records · Decimal-safe multi-currency ledger
            </p>
          </div>

          {/* Right Panel: Five Questions Card */}
          <div
            id="questions"
            className="lg:col-span-5 cl-glass rounded-2xl p-6 sm:p-8 flex flex-col justify-between"
          >
            <div>
              <h2 className="font-display text-lg font-semibold text-cl-text">
                Built to answer five everyday questions
              </h2>
              <p className="mt-1.5 text-sm text-cl-muted">
                Designed to feel like a calm personal assistant rather than an accounting ledger.
              </p>

              <ol className="mt-6 space-y-4">
                {[
                  { n: '01', q: 'Where is my money going across destinations?' },
                  { n: '02', q: 'How much did I actually earn versus expect?' },
                  { n: '03', q: 'Am I on pace for my savings goals?' },
                  { n: '04', q: 'Can I comfortably afford my upcoming trips?' },
                  { n: '05', q: 'What financial habit should I adjust next?' },
                ].map((item) => (
                  <li
                    key={item.n}
                    className="flex items-start gap-3.5 pb-3.5 border-b border-cl-border/70 last:border-b-0 last:pb-0"
                  >
                    <span className="font-mono-num text-xs font-medium text-cl-gold pt-0.5 shrink-0">
                      {item.n}
                    </span>
                    <span className="text-sm text-cl-text leading-snug">{item.q}</span>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-6 pt-4 border-t border-cl-border/70 text-xs text-cl-muted">
              All figures inside your dashboard are calculated strictly from the records you enter.
            </p>
          </div>
        </section>

        {/* Core Modules Overview */}
        <section id="modules" className="mt-20 pt-14 border-t border-cl-border/60">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-cl-text">
              One calm platform around your schedule
            </h2>
            <p className="mt-2 text-sm sm:text-base text-cl-muted">
              Every module updates automatically when you add an expense, allowance, trip, or savings contribution.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              {
                icon: <Globe2 className="w-5 h-5 text-cl-purple" />,
                title: 'Multi-currency expenses',
                desc: 'Log layover meals and purchases in 23+ currencies while preserving the original amount, exchange rate, source, and home-currency equivalent.',
              },
              {
                icon: <Wallet className="w-5 h-5 text-cl-purple" />,
                title: 'Aviation income tracking',
                desc: 'Separate basic salary, flying hours, flight allowances, per diem, layover allowances, and reimbursements—tracking received and expected pay apart.',
              },
              {
                icon: <PiggyBank className="w-5 h-5 text-cl-purple" />,
                title: 'Flexible budgets & goals',
                desc: 'Create category, trip, family-support, or monthly limits alongside savings goals with required contribution pacing.',
              },
              {
                icon: <Plane className="w-5 h-5 text-cl-purple" />,
                title: 'Personal trip planning',
                desc: 'Organise personal holidays and trips, link travel expenses directly, and compare estimated versus actual trip spending.',
              },
              {
                icon: <CalendarDays className="w-5 h-5 text-cl-purple" />,
                title: 'Calendar & commitments',
                desc: 'Record duty days, rest days, birthdays, bills, and recurring commitments manually across monthly, weekly, and agenda views.',
              },
              {
                icon: <MessageSquareText className="w-5 h-5 text-cl-gold" />,
                title: 'CrewLife AI assistant',
                desc: 'Ask spending questions or log entries conversationally. Every proposed action waits for your explicit confirmation before saving.',
              },
            ].map((feature) => (
              <div
                key={feature.title}
                className="cl-glass rounded-2xl p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="mb-3.5">{feature.icon}</div>
                  <h3 className="text-base font-semibold text-cl-text">{feature.title}</h3>
                  <p className="mt-2 text-sm text-cl-muted leading-relaxed">{feature.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Privacy & Accuracy Strip */}
        <section
          id="privacy"
          className="mt-16 cl-glass rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
        >
          <div className="flex items-start gap-4 max-w-2xl">
            <ShieldCheck className="w-6 h-6 text-cl-success shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-semibold text-cl-text">
                Strict privacy, exact arithmetic, and user control
              </h2>
              <p className="mt-1 text-sm text-cl-muted leading-relaxed">
                Your financial records and AI conversations are strictly isolated to your account.
                Monetary calculations use decimal-safe precision, exports are available anytime, and
                CrewLife AI never writes records without your confirmation.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="cl-btn-primary px-5 py-2.5 text-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            {signingIn ? 'Signing in…' : 'Open your workspace'}
          </button>
        </section>
      </main>

      <footer className="w-full max-w-6xl mx-auto px-6 py-6 border-t border-cl-border/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-cl-muted">
        <span>© {new Date().getFullYear()} CrewLife</span>
        <span>Educational financial organisation tool · Not a licensed financial adviser</span>
      </footer>
    </div>
  );
}
