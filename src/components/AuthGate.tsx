import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  Check,
  ChevronDown,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  HelpCircle,
  Lock,
  Mail,
  Plane,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { CrewLifeMark } from './ui/CrewLifeMark';
import { ThemeToggle } from './ui/ThemeToggle';
import { Modal } from './ui/Modal';
import { VerifyAccountPanel } from './auth/VerifyAccountPanel';
import {
  evaluatePasswordStrength,
  validateEmailAddress,
} from '../lib/authValidation';
import {
  activeFirebaseProjectId,
  resetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import { useTheme } from '../lib/theme';

interface AuthGateProps {
  errorMessage?: string | null;
  unverifiedUser?: User | null;
  onVerified?: () => Promise<void> | void;
}

type AuthMode = 'signin' | 'signup' | 'reset';
type LangCode = 'EN' | 'FR' | 'ES';

const PORTAL_CREW_BG = '/src/assets/images/crew_portal_bg_1797718827518.jpg';
const FIREBASE_PROVIDERS_URL = `https://console.firebase.google.com/project/${activeFirebaseProjectId}/authentication/providers`;
const FIREBASE_SETTINGS_URL = `https://console.firebase.google.com/project/${activeFirebaseProjectId}/authentication/settings`;

const COPY: Record<
  LangCode,
  {
    needHelp: string;
    heroLine1: string;
    heroLine2: string;
    heroLine3: string;
    heroAccent: string;
    heroDesc: string;
    features: [string, string, string, string, string];
    tagline1: string;
    tagline2: string;
    taglineAccent: string;
    welcomeTitle: string;
    welcomeSub: string;
    signupTitle: string;
    signupSub: string;
    resetTitle: string;
    resetSub: string;
    namePlaceholder: string;
    emailPlaceholder: string;
    passwordPlaceholder: string;
    confirmPasswordPlaceholder: string;
    rememberMe: string;
    forgotPassword: string;
    signInBtn: string;
    signUpBtn: string;
    resetBtn: string;
    orDivider: string;
    googleBtn: string;
    noAccount: string;
    signUpLink: string;
    hasAccount: string;
    signInLink: string;
    backToSignIn: string;
    trust1: string;
    trust2: string;
  }
> = {
  EN: {
    needHelp: 'Need help?',
    heroLine1: 'Your finances.',
    heroLine2: 'Your travels.',
    heroLine3: 'Your life.',
    heroAccent: 'All in check.',
    heroDesc:
      'The all-in-one personal finance, lifestyle and travel management platform for aviation professionals.',
    features: [
      'Track\nExpenses',
      'Plan &\nSave',
      'Manage\nTravel',
      'Track\nCommitments',
      'Get AI\nInsights',
    ],
    tagline1: 'Designed for aviation professionals.',
    tagline2: 'Built for a more',
    taglineAccent: 'organised life.',
    welcomeTitle: 'Welcome Back!',
    welcomeSub: 'Sign in to continue your journey',
    signupTitle: 'Create Account',
    signupSub: 'Sign up & verify with email or SMS code',
    resetTitle: 'Reset Password',
    resetSub: 'We’ll email you a secure reset link',
    namePlaceholder: 'Full name',
    emailPlaceholder: 'Email address',
    passwordPlaceholder: 'Password',
    confirmPasswordPlaceholder: 'Confirm password',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',
    signInBtn: 'Sign In',
    signUpBtn: 'Create Account',
    resetBtn: 'Send Reset Link',
    orDivider: 'or',
    googleBtn: 'Continue with Google',
    noAccount: "Don't have an account?",
    signUpLink: 'Sign Up',
    hasAccount: 'Already have an account?',
    signInLink: 'Sign In',
    backToSignIn: 'Back to Sign In',
    trust1: 'Your data is secure and private',
    trust2: 'Encrypted & isolated',
  },
  FR: {
    needHelp: 'Besoin d’aide ?',
    heroLine1: 'Vos finances.',
    heroLine2: 'Vos voyages.',
    heroLine3: 'Votre vie.',
    heroAccent: 'Tout sous contrôle.',
    heroDesc:
      'La plateforme tout-en-un de finances personnelles, style de vie et voyages conçue pour les professionnels de l’aviation.',
    features: [
      'Suivre les\ndépenses',
      'Planifier &\népargner',
      'Gérer les\nvoyages',
      'Suivre les\nengagements',
      'Analyses\nIA',
    ],
    tagline1: 'Pensé pour les navigants et équipes aériennes.',
    tagline2: 'Conçu pour une vie plus',
    taglineAccent: 'organisée.',
    welcomeTitle: 'Bon retour !',
    welcomeSub: 'Connectez-vous pour continuer',
    signupTitle: 'Créer un compte',
    signupSub: 'Inscription vérifiée par e-mail ou SMS',
    resetTitle: 'Mot de passe oublié',
    resetSub: 'Nous vous enverrons un lien sécurisé',
    namePlaceholder: 'Nom complet',
    emailPlaceholder: 'Adresse e-mail',
    passwordPlaceholder: 'Mot de passe',
    confirmPasswordPlaceholder: 'Confirmer le mot de passe',
    rememberMe: 'Se souvenir de moi',
    forgotPassword: 'Mot de passe oublié ?',
    signInBtn: 'Se connecter',
    signUpBtn: 'Créer le compte',
    resetBtn: 'Envoyer le lien',
    orDivider: 'ou',
    googleBtn: 'Continuer avec Google',
    noAccount: 'Pas encore de compte ?',
    signUpLink: 'S’inscrire',
    hasAccount: 'Déjà un compte ?',
    signInLink: 'Se connecter',
    backToSignIn: 'Retour à la connexion',
    trust1: 'Vos données sont privées',
    trust2: 'Chiffrées et isolées',
  },
  ES: {
    needHelp: '¿Necesitas ayuda?',
    heroLine1: 'Tus finanzas.',
    heroLine2: 'Tus viajes.',
    heroLine3: 'Tu vida.',
    heroAccent: 'Todo bajo control.',
    heroDesc:
      'La plataforma integral de finanzas personales, estilo de vida y viajes para profesionales de la aviación.',
    features: [
      'Controlar\ngastos',
      'Planificar y\nahorrar',
      'Gestionar\nviajes',
      'Seguir\ncompromisos',
      'Perspectivas\nIA',
    ],
    tagline1: 'Diseñado para profesionales de la aviación.',
    tagline2: 'Creado para una vida más',
    taglineAccent: 'organizada.',
    welcomeTitle: '¡Bienvenido de nuevo!',
    welcomeSub: 'Inicia sesión para continuar tu viaje',
    signupTitle: 'Crear cuenta',
    signupSub: 'Regístrate y verifica por correo o SMS',
    resetTitle: 'Restablecer clave',
    resetSub: 'Te enviaremos un enlace seguro',
    namePlaceholder: 'Nombre completo',
    emailPlaceholder: 'Correo electrónico',
    passwordPlaceholder: 'Contraseña',
    confirmPasswordPlaceholder: 'Confirmar contraseña',
    rememberMe: 'Recordarme',
    forgotPassword: '¿Olvidaste tu contraseña?',
    signInBtn: 'Iniciar sesión',
    signUpBtn: 'Crear cuenta',
    resetBtn: 'Enviar enlace',
    orDivider: 'o',
    googleBtn: 'Continuar con Google',
    noAccount: '¿No tienes cuenta?',
    signUpLink: 'Regístrate',
    hasAccount: '¿Ya tienes cuenta?',
    signInLink: 'Iniciar sesión',
    backToSignIn: 'Volver al inicio',
    trust1: 'Tus datos son privados',
    trust2: 'Cifrados y aislados',
  },
};

function friendlyAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err);

  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return 'Sign-in window was closed before completing. Please try again.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
    return 'Your browser blocked the Google sign-in window. Please allow pop-ups or open CrewLife directly in Safari/Chrome.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return 'Network error while reaching Firebase Authentication. Please check your connection and try again.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('invalid-credential')
  ) {
    return 'Incorrect email address or password. Please check and try again.';
  }
  if (code === 'auth/invalid-email' || msg.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
    return 'An account with this email already exists. Try signing in or resetting your password.';
  }
  if (code === 'auth/weak-password' || msg.includes('weak-password')) {
    return 'Please choose a stronger password (at least 8 characters with letters and numbers).';
  }
  if (code === 'auth/too-many-requests' || msg.includes('too-many-requests')) {
    return 'Too many attempts right now. Please wait a minute and try again.';
  }
  if (
    code === 'auth/operation-not-allowed' ||
    msg.includes('operation-not-allowed') ||
    msg.includes('PASSWORD_LOGIN_DISABLED')
  ) {
    return 'This sign-in or verification method is not enabled yet in Firebase Console. Please enable Email/Password (or Phone) under Authentication → Sign-in method, or continue with Google.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
    return `Sign-in is not yet authorized on "${host}" for Firebase project "${activeFirebaseProjectId}". Add "${host}" under Authentication → Settings → Authorized domains in Firebase Console (and verify VITE_FIREBASE_* env vars match your project).`;
  }
  if (code === 'auth/billing-not-enabled' || msg.includes('billing-not-enabled')) {
    return 'SMS phone verification requires the Blaze plan in Firebase Console. Please verify using Email Link instead.';
  }
  if (code === 'auth/invalid-phone-number') {
    return 'That phone number format looks invalid. Include your country code and try again.';
  }
  if (code === 'auth/invalid-verification-code') {
    return 'That 6-digit code does not match. Please double-check your SMS and try again.';
  }
  if (code === 'auth/code-expired') {
    return 'That verification code expired. Please tap Resend SMS code for a new one.';
  }
  if (code === 'auth/credential-already-in-use' || code === 'auth/account-exists-with-different-credential') {
    return 'That phone number is already linked to another account. Please use a different number or verify by email.';
  }
  if (code === 'auth/captcha-check-failed' || code === 'auth/invalid-app-credential') {
    return 'Security verification could not complete on this domain. Confirm this host is added to Authorized domains in Firebase Console, or verify using Email Link.';
  }
  return msg || 'Unable to complete sign-in. Please try again.';
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-[18px] h-[18px] shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

const FEATURE_ICONS = [Wallet, BarChart3, Plane, CalendarCheck2, Sparkles];

export function AuthGate({ errorMessage, unverifiedUser, onVerified }: AuthGateProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [mode, setMode] = useState<AuthMode>('signin');
  const [lang, setLang] = useState<LangCode>('EN');
  const [langOpen, setLangOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [resetCooldown, setResetCooldown] = useState(0);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [authHelpKind, setAuthHelpKind] = useState<'provider' | 'domain' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const t = COPY[lang];
  const displayError = localError || errorMessage;
  const pwdStrength = evaluatePasswordStrength(password);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const id = window.setInterval(() => setResetCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(id);
  }, [resetCooldown]);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setAuthHelpKind(null);
    setStatusMessage(null);
    setPassword('');
    setConfirmPassword('');
  };

  const captureAuthError = (err: unknown) => {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err);
    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      setAuthHelpKind('domain');
    } else if (
      code === 'auth/operation-not-allowed' ||
      msg.includes('operation-not-allowed') ||
      msg.includes('PASSWORD_LOGIN_DISABLED')
    ) {
      setAuthHelpKind('provider');
    } else {
      setAuthHelpKind(null);
    }
    setLocalError(friendlyAuthError(err));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setAuthHelpKind(null);
    setStatusMessage(null);

    if (!validateEmailAddress(email)) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      if (resetCooldown > 0) return;
      setBusy(true);
      try {
        await resetPasswordEmail(email);
        setResetCooldown(60);
        setStatusMessage(
          'If an account exists for that email, a password reset link is on its way. Please check your inbox and spam folder.',
        );
      } catch (err) {
        captureAuthError(err);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'signup') {
      if (!fullName.trim()) {
        setLocalError('Please enter your full name.');
        return;
      }
      if (!pwdStrength.checks.minLength || pwdStrength.score < 2) {
        setLocalError(
          'Please use at least 8 characters and include a mix of letters, numbers, or a symbol.',
        );
        return;
      }
      if (password !== confirmPassword) {
        setLocalError('Passwords do not match. Please re-enter to confirm.');
        return;
      }
    } else if (password.length < 6) {
      setLocalError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password, rememberMe);
      } else {
        const res = await signUpWithEmail(email, password, fullName, rememberMe);
        if (!res.verificationEmailSent && res.verificationEmailError) {
          setStatusMessage(
            'Account created. You can resend the verification email or verify using a 6-digit SMS code.',
          );
        }
      }
    } catch (err) {
      captureAuthError(err);
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setLocalError(null);
    setAuthHelpKind(null);
    setStatusMessage(null);
    try {
      await signInWithGoogle(rememberMe);
    } catch (err) {
      captureAuthError(err);
    } finally {
      setGoogleBusy(false);
    }
  };

  const inputCls = isDark
    ? 'bg-[#120A2A]/78 border-[#6E5F92]/55 text-white placeholder:text-[#A99EC4] focus:border-[#A774F2]'
    : 'bg-[#F8F6FC] border-[#D3C8EA] text-[#1A122E] placeholder:text-[#786D91] focus:border-[#783AD6]';

  const strengthColor =
    pwdStrength.score === 4
      ? 'bg-[#42C99A]'
      : pwdStrength.score === 3
        ? 'bg-[#7CE0BD]'
        : pwdStrength.score === 2
          ? 'bg-[#F2B95D]'
          : 'bg-[#F07183]';

  return (
    <div
      className={`relative min-h-screen w-full overflow-x-clip flex flex-col ${
        isDark ? 'bg-[#080414] text-[#F5F1FC]' : 'bg-[#F3EEFB] text-[#1A122E]'
      }`}
    >
      {/* Full-bleed twilight airport background with poised cabin crew member + gentle motion */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <img
          src={PORTAL_CREW_BG}
          alt=""
          className={`cl-bg-drift absolute inset-0 w-full h-full object-cover object-[50%_38%] lg:object-[42%_50%] ${
            isDark ? 'opacity-90' : 'opacity-45 saturate-90'
          }`}
        />

        {/* Atmospheric contrast & brand-harmony scrims */}
        <div
          className="absolute inset-0"
          style={{
            background: isDark
              ? 'linear-gradient(96deg, rgba(8, 4, 22, 0.9) 0%, rgba(16, 8, 42, 0.62) 34%, rgba(28, 12, 62, 0.28) 54%, rgba(12, 6, 30, 0.72) 76%, rgba(8, 4, 20, 0.92) 100%), linear-gradient(180deg, rgba(8, 4, 22, 0.72) 0%, rgba(12, 6, 30, 0.14) 36%, rgba(12, 6, 30, 0.16) 72%, rgba(8, 4, 20, 0.88) 100%)'
              : 'linear-gradient(96deg, rgba(246, 242, 253, 0.94) 0%, rgba(243, 238, 251, 0.8) 38%, rgba(235, 226, 250, 0.56) 56%, rgba(243, 238, 251, 0.88) 80%, rgba(246, 242, 253, 0.96) 100%), linear-gradient(180deg, rgba(246, 242, 253, 0.82) 0%, rgba(246, 242, 253, 0.32) 45%, rgba(246, 242, 253, 0.86) 100%)',
          }}
        />

        {/* Subtle sculpted purple orbital ribbons echoing the brand arc */}
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full cl-orb-float"
        >
          <defs>
            <linearGradient id="cl-ribbon-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isDark ? '#7C3AED' : '#9A60EC'} stopOpacity={isDark ? '0.36' : '0.16'} />
              <stop offset="100%" stopColor={isDark ? '#1E0D42' : '#DDD0F7'} stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="cl-ribbon-br" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor={isDark ? '#8B5CF6' : '#9A60EC'} stopOpacity={isDark ? '0.45' : '0.2'} />
              <stop offset="100%" stopColor={isDark ? '#3B1D7A' : '#CFC0F2'} stopOpacity="0.03" />
            </linearGradient>
          </defs>
          <path
            d="M440 -40 C600 165, 830 175, 1100 -30 L1100 -80 L440 -80 Z"
            fill="url(#cl-ribbon-top)"
          />
          <path
            d="M1195 920 C1255 765, 1345 660, 1460 580 L1460 920 Z"
            fill="url(#cl-ribbon-br)"
          />
        </svg>
      </div>

      {/* Top Navigation Bar */}
      <header className="cl-fade-down relative z-20 w-full max-w-[1360px] mx-auto px-5 sm:px-10 pt-5 sm:pt-7 pb-3 flex items-center justify-between gap-4">
        <a href="#top" className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <CrewLifeMark size={38} />
          <span className="font-display text-[22px] sm:text-[26px] font-bold tracking-tight leading-none">
            <span className={isDark ? 'text-white' : 'text-[#1A122E]'}>Crew</span>
            <span className={isDark ? 'text-[#9A60EC]' : 'text-[#6D3DC4]'}>Life</span>
          </span>
        </a>

        <div className="flex items-center gap-3 sm:gap-5 shrink-0">
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer ${
              isDark ? 'text-[#EAE4F8] hover:text-white' : 'text-[#3F3559] hover:text-[#1A122E]'
            }`}
          >
            <span className="hidden sm:inline">{t.needHelp}</span>
            <HelpCircle className="w-4 h-4" />
          </button>

          <span
            className={`hidden sm:inline-block h-4 w-px ${
              isDark ? 'bg-white/25' : 'bg-[#6E5F92]/25'
            }`}
            aria-hidden="true"
          />

          <div className="relative">
            <button
              type="button"
              onClick={() => setLangOpen((o) => !o)}
              aria-expanded={langOpen}
              aria-label="Select language"
              className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium whitespace-nowrap cursor-pointer ${
                isDark ? 'text-[#EAE4F8] hover:text-white' : 'text-[#3F3559] hover:text-[#1A122E]'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>{lang}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            </button>

            {langOpen && (
              <div className="cl-panel-swap absolute right-0 mt-2 w-28 cl-glass-elevated rounded-xl p-1.5 shadow-xl z-40">
                {(['EN', 'FR', 'ES'] as LangCode[]).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => {
                      setLang(code);
                      setLangOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      lang === code
                        ? 'bg-cl-plum text-cl-text'
                        : 'text-cl-muted hover:text-cl-text hover:bg-cl-elevated'
                    }`}
                  >
                    <span>
                      {code === 'EN' ? 'English' : code === 'FR' ? 'Français' : 'Español'}
                    </span>
                    {lang === code && <Check className="w-3.5 h-3.5 text-cl-purple" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <ThemeToggle compact />
        </div>
      </header>

      {/* Main Split Onboarding Portal */}
      <main
        id="top"
        className="relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-5 sm:px-10 py-6 sm:py-8 flex flex-col justify-between gap-8"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center my-auto">
          {/* Left Hero Column */}
          <section className="lg:col-span-7 flex flex-col justify-center">
            <h1
              className={`font-display text-[38px] sm:text-[52px] xl:text-[60px] font-bold leading-[1.08] tracking-[-0.02em] ${
                isDark ? 'text-white drop-shadow-[0_2px_18px_rgba(8,4,22,0.55)]' : 'text-[#1A122E]'
              }`}
            >
              <span className="block cl-fade-up cl-delay-1">{t.heroLine1}</span>
              <span className="block cl-fade-up cl-delay-2">{t.heroLine2}</span>
              <span className="block cl-fade-up cl-delay-3">
                {t.heroLine3}{' '}
                <span
                  className={`relative inline-block ${
                    isDark ? 'text-[#F9D8A1]' : 'text-[#783AD6]'
                  }`}
                >
                  {t.heroAccent}
                  <svg
                    viewBox="0 0 260 22"
                    fill="none"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                    className="absolute left-0 -bottom-2.5 w-full h-4 sm:h-[18px]"
                  >
                    <path
                      d="M4 15 C64 4, 152 2, 256 12"
                      stroke={isDark ? '#9A60EC' : '#D99E3D'}
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      className="cl-draw-swoosh"
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <p
              className={`cl-fade-up cl-delay-4 mt-7 text-base sm:text-lg leading-relaxed max-w-[440px] ${
                isDark ? 'text-[#ECE6F8] drop-shadow-[0_1px_10px_rgba(8,4,22,0.75)]' : 'text-[#3F3559]'
              }`}
            >
              {t.heroDesc}
            </p>

            {/* 5 Rounded-Square Feature Tiles */}
            <div className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-4 sm:grid sm:grid-cols-5 sm:gap-4 max-w-[540px] mx-auto sm:mx-0">
              {t.features.map((label, idx) => {
                const Icon = FEATURE_ICONS[idx];
                const delayCls =
                  idx === 0
                    ? 'cl-delay-2'
                    : idx === 1
                      ? 'cl-delay-3'
                      : idx === 2
                        ? 'cl-delay-4'
                        : idx === 3
                          ? 'cl-delay-5'
                          : 'cl-delay-6';
                return (
                  <div
                    key={label}
                    className={`cl-fade-up ${delayCls} w-[88px] sm:w-auto flex flex-col items-center text-center gap-2 group`}
                  >
                    <div
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center backdrop-blur-md border transition-all duration-300 group-hover:-translate-y-1 ${
                        isDark
                          ? 'bg-[#25144A]/72 border-[#9A60EC]/40 text-[#F9D8A1] group-hover:border-[#F9D8A1]/65 group-hover:bg-[#321A63]/85'
                          : 'bg-white/84 border-[#9A60EC]/28 text-[#6D3DC4] shadow-sm group-hover:border-[#783AD6]/55'
                      }`}
                    >
                      <Icon className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.75} />
                    </div>
                    <span
                      className={`text-[11px] sm:text-xs font-medium leading-tight whitespace-pre-line ${
                        isDark ? 'text-[#F2EEFC] drop-shadow-[0_1px_6px_rgba(8,4,22,0.85)]' : 'text-[#2F2548]'
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Frosted Auth / Verification Card */}
          <section className="lg:col-span-5 flex justify-center lg:justify-end">
            <div
              className={`cl-card-enter w-full max-w-[440px] rounded-[28px] p-6 sm:p-8 backdrop-blur-2xl border ${
                isDark
                  ? 'bg-[#190F35]/80 border-[#8B62D6]/45 shadow-[0_32px_80px_-20px_rgba(4,2,14,0.9)]'
                  : 'bg-white/90 border-[#9A60EC]/28 shadow-[0_28px_60px_-24px_rgba(62,32,120,0.22)]'
              }`}
            >
              {/* Card Brand Lockup */}
              <div className="flex items-center justify-center gap-2.5 mb-5">
                <CrewLifeMark size={38} />
                <span className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-none">
                  <span className={isDark ? 'text-white' : 'text-[#1A122E]'}>Crew</span>
                  <span className={isDark ? 'text-[#9A60EC]' : 'text-[#6D3DC4]'}>Life</span>
                </span>
              </div>

              {unverifiedUser && onVerified ? (
                <VerifyAccountPanel
                  user={unverifiedUser}
                  isDark={isDark}
                  onVerified={onVerified}
                  externalError={errorMessage}
                  friendlyError={friendlyAuthError}
                />
              ) : (
                <div key={mode} className="cl-panel-swap">
                  <div className="text-center mb-5">
                    <h2
                      className={`font-display text-2xl sm:text-[27px] font-bold tracking-tight ${
                        isDark ? 'text-white' : 'text-[#1A122E]'
                      }`}
                    >
                      {mode === 'signin'
                        ? t.welcomeTitle
                        : mode === 'signup'
                          ? t.signupTitle
                          : t.resetTitle}
                    </h2>
                    <p className={`mt-1.5 text-sm ${isDark ? 'text-[#D6CEE8]' : 'text-[#5B5074]'}`}>
                      {mode === 'signin'
                        ? t.welcomeSub
                        : mode === 'signup'
                          ? t.signupSub
                          : t.resetSub}
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-3" noValidate>
                    {mode === 'signup' && (
                      <div className="relative">
                        <UserIcon
                          className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                            isDark ? 'text-[#C4BADB]' : 'text-[#6F618F]'
                          }`}
                        />
                        <input
                          type="text"
                          autoComplete="name"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder={t.namePlaceholder}
                          aria-label={t.namePlaceholder}
                          className={`w-full rounded-xl pl-10 pr-4 py-3 text-sm border outline-none transition-colors ${inputCls}`}
                        />
                      </div>
                    )}

                    <div className="relative">
                      <Mail
                        className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                          isDark ? 'text-[#C4BADB]' : 'text-[#6F618F]'
                        }`}
                      />
                      <input
                        type="email"
                        autoComplete="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder={t.emailPlaceholder}
                        aria-label={t.emailPlaceholder}
                        className={`w-full rounded-xl pl-10 pr-4 py-3 text-sm border outline-none transition-colors ${inputCls}`}
                      />
                    </div>

                    {mode !== 'reset' && (
                      <div className="space-y-2">
                        <div className="relative">
                          <Lock
                            className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                              isDark ? 'text-[#C4BADB]' : 'text-[#6F618F]'
                            }`}
                          />
                          <input
                            type={showPassword ? 'text' : 'password'}
                            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={t.passwordPlaceholder}
                            aria-label={t.passwordPlaceholder}
                            className={`w-full rounded-xl pl-10 pr-11 py-3 text-sm border outline-none transition-colors ${inputCls}`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((s) => !s)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className={`p-1.5 rounded-lg absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer ${
                              isDark
                                ? 'text-[#C4BADB] hover:text-white'
                                : 'text-[#6F618F] hover:text-[#1A122E]'
                            }`}
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>

                        {mode === 'signup' && password.length > 0 && (
                          <div className="px-0.5 space-y-1.5" aria-live="polite">
                            <div className="grid grid-cols-4 gap-1.5">
                              {[1, 2, 3, 4].map((seg) => (
                                <span
                                  key={seg}
                                  className={`h-1 rounded-full transition-colors ${
                                    pwdStrength.score >= seg
                                      ? strengthColor
                                      : isDark
                                        ? 'bg-white/15'
                                        : 'bg-[#DDD4ED]'
                                  }`}
                                />
                              ))}
                            </div>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className={isDark ? 'text-[#C4BADB]' : 'text-[#5B5074]'}>
                                Use 8+ chars, mixed case, number & symbol
                              </span>
                              <span
                                className={`font-semibold ${
                                  pwdStrength.score >= 3
                                    ? isDark
                                      ? 'text-[#42C99A]'
                                      : 'text-[#137C58]'
                                    : pwdStrength.score === 2
                                      ? isDark
                                        ? 'text-[#F2B95D]'
                                        : 'text-[#A96507]'
                                      : isDark
                                        ? 'text-[#F07183]'
                                        : 'text-[#C22B45]'
                                }`}
                              >
                                {pwdStrength.label}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {mode === 'signup' && (
                      <div className="relative">
                        <Lock
                          className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                            isDark ? 'text-[#C4BADB]' : 'text-[#6F618F]'
                          }`}
                        />
                        <input
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          required
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder={t.confirmPasswordPlaceholder}
                          aria-label={t.confirmPasswordPlaceholder}
                          className={`w-full rounded-xl pl-10 pr-4 py-3 text-sm border outline-none transition-colors ${inputCls}`}
                        />
                      </div>
                    )}

                    {mode === 'signin' && (
                      <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
                        <label
                          className={`inline-flex items-center gap-2 cursor-pointer select-none ${
                            isDark ? 'text-[#E3DCF3]' : 'text-[#3F3559]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-[#9A60EC]"
                          />
                          <span>{t.rememberMe}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className={`font-medium hover:underline cursor-pointer ${
                            isDark ? 'text-[#C195FF]' : 'text-[#6D3DC4]'
                          }`}
                        >
                          {t.forgotPassword}
                        </button>
                      </div>
                    )}

                    {displayError && (
                      <div
                        role="alert"
                        className={`rounded-xl px-3.5 py-2.5 text-xs border space-y-2 ${
                          isDark
                            ? 'border-[#F07183]/50 bg-[#F07183]/12 text-[#FFD6DC]'
                            : 'border-[#C22B45]/35 bg-[#C22B45]/8 text-[#8F192D]'
                        }`}
                      >
                        <p>{displayError}</p>
                        {authHelpKind === 'domain' && (
                          <div className="pt-1.5 border-t border-current/15 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
                            <a
                              href={FIREBASE_SETTINGS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold underline hover:opacity-85"
                            >
                              <span>Open Authorized domains ({activeFirebaseProjectId})</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                        )}
                        {authHelpKind === 'provider' && (
                          <div className="pt-1.5 border-t border-current/15 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px]">
                            <a
                              href={FIREBASE_PROVIDERS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold underline hover:opacity-85"
                            >
                              <span>Open Sign-in providers</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <a
                              href={FIREBASE_SETTINGS_URL}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold underline hover:opacity-85"
                            >
                              <span>Authorized domains</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={handleGoogleSignIn}
                              disabled={googleBusy || busy}
                              className="font-semibold underline cursor-pointer hover:opacity-85"
                            >
                              Sign in with Google now
                            </button>
                          </div>
                        )}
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
                      disabled={busy || googleBusy || (mode === 'reset' && resetCooldown > 0)}
                      className="group w-full py-3 px-5 rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60 shadow-[0_12px_28px_-10px_rgba(154,96,236,0.7)] hover:brightness-110"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9A60EC 55%, #B478F5 100%)',
                      }}
                    >
                      <span>
                        {busy
                          ? 'Please wait…'
                          : mode === 'signin'
                            ? t.signInBtn
                            : mode === 'signup'
                              ? t.signUpBtn
                              : resetCooldown > 0
                                ? `Resend in ${resetCooldown}s`
                                : t.resetBtn}
                      </span>
                      <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </form>

                  {mode !== 'reset' && (
                    <>
                      <div className="my-4 flex items-center gap-3 text-xs">
                        <span
                          className={`flex-1 h-px ${isDark ? 'bg-white/15' : 'bg-[#6E5F92]/20'}`}
                        />
                        <span className={isDark ? 'text-[#C4BADB]' : 'text-[#5B5074]'}>
                          {t.orDivider}
                        </span>
                        <span
                          className={`flex-1 h-px ${isDark ? 'bg-white/15' : 'bg-[#6E5F92]/20'}`}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleGoogleSignIn}
                        disabled={googleBusy || busy}
                        className={`w-full py-3 px-4 rounded-xl text-sm font-medium inline-flex items-center justify-center gap-2.5 border transition-colors cursor-pointer disabled:opacity-60 ${
                          isDark
                            ? 'bg-[#120A2A]/55 border-[#7A6A9E]/55 text-white hover:bg-[#241449]/75 hover:border-[#A774F2]'
                            : 'bg-white border-[#CFC3E8] text-[#1A122E] hover:bg-[#F3EEFB]'
                        }`}
                      >
                        <GoogleMark />
                        <span>{googleBusy ? 'Connecting…' : t.googleBtn}</span>
                      </button>
                    </>
                  )}

                  <p
                    className={`mt-4 text-center text-xs sm:text-[13px] ${
                      isDark ? 'text-[#D6CEE8]' : 'text-[#5B5074]'
                    }`}
                  >
                    {mode === 'signin' ? (
                      <>
                        {t.noAccount}{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signup')}
                          className={`font-semibold hover:underline cursor-pointer ${
                            isDark ? 'text-[#F9D8A1]' : 'text-[#783AD6]'
                          }`}
                        >
                          {t.signUpLink}
                        </button>
                      </>
                    ) : mode === 'signup' ? (
                      <>
                        {t.hasAccount}{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('signin')}
                          className={`font-semibold hover:underline cursor-pointer ${
                            isDark ? 'text-[#F9D8A1]' : 'text-[#783AD6]'
                          }`}
                        >
                          {t.signInLink}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => switchMode('signin')}
                        className={`font-semibold hover:underline cursor-pointer ${
                          isDark ? 'text-[#F9D8A1]' : 'text-[#783AD6]'
                        }`}
                      >
                        {t.backToSignIn}
                      </button>
                    )}
                  </p>
                </div>
              )}

              {/* Card Trust Strip */}
              <div
                className={`mt-5 pt-4 border-t flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] ${
                  isDark
                    ? 'border-white/12 text-[#CFC6E4]'
                    : 'border-[#6E5F92]/20 text-[#5B5074]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {t.trust1}
                </span>
                <span
                  className={`hidden sm:inline-block h-3 w-px ${
                    isDark ? 'bg-white/20' : 'bg-[#6E5F92]/25'
                  }`}
                  aria-hidden="true"
                />
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" />
                  {t.trust2}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom-left tagline */}
        <footer className="cl-fade-up cl-delay-5 pb-2 pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-center gap-3 text-xs sm:text-sm leading-snug">
            <div>
              <p className={isDark ? 'text-white/95 drop-shadow-[0_1px_8px_rgba(8,4,22,0.8)]' : 'text-[#1A122E]'}>
                {t.tagline1}
              </p>
              <p className={isDark ? 'text-white/90 drop-shadow-[0_1px_8px_rgba(8,4,22,0.8)]' : 'text-[#3F3559]'}>
                {t.tagline2}{' '}
                <span className={isDark ? 'text-[#F9D8A1] font-medium' : 'text-[#783AD6] font-semibold'}>
                  {t.taglineAccent}
                </span>
              </p>
            </div>
          </div>
          <p className={`text-[11px] ${isDark ? 'text-[#CFC7E3]' : 'text-[#5B5074]'}`}>
            © {new Date().getFullYear()} CrewLife · Personal finance organisation assistant
          </p>
        </footer>
      </main>

      <Modal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Need help signing in?"
        subtitle="Quick answers for accessing your CrewLife workspace."
        maxWidth="max-w-md"
      >
        <div className="space-y-3 text-sm text-cl-muted leading-relaxed">
          <p>
            Use <strong className="text-cl-text">Continue with Google</strong> for instant verified
            access, or sign up with your email and a strong password.
          </p>
          <p>
            New email accounts must verify once—either by clicking the link sent to your inbox or by
            entering a <strong className="text-cl-text">6-digit SMS short code</strong> on your
            mobile phone—before entering the dashboard.
          </p>
          <p>
            Forgot your password? Click <strong className="text-cl-text">Forgot password?</strong>{' '}
            on the sign-in card to receive a secure reset link.
          </p>
          <p className="text-xs pt-2 border-t border-cl-border">
            Your financial records, trips, voice notes, and AI chats are strictly isolated to your
            account. CrewLife is an educational financial organisation tool, not a licensed
            financial adviser.
          </p>
        </div>
      </Modal>
    </div>
  );
}
