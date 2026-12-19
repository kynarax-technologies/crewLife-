import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  Check,
  ChevronDown,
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
import {
  resetPasswordEmail,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../lib/firebase';
import { useTheme } from '../lib/theme';

interface AuthGateProps {
  errorMessage?: string | null;
}

type AuthMode = 'signin' | 'signup' | 'reset';
type LangCode = 'EN' | 'FR' | 'ES';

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
    signupSub: 'Start your personal CrewLife workspace',
    resetTitle: 'Reset Password',
    resetSub: 'We’ll email you a secure reset link',
    namePlaceholder: 'Full name',
    emailPlaceholder: 'Email address',
    passwordPlaceholder: 'Password',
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
    signupSub: 'Ouvrez votre espace CrewLife privé',
    resetTitle: 'Mot de passe oublié',
    resetSub: 'Nous vous enverrons un lien sécurisé',
    namePlaceholder: 'Nom complet',
    emailPlaceholder: 'Adresse e-mail',
    passwordPlaceholder: 'Mot de passe',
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
    signupSub: 'Abre tu espacio privado de CrewLife',
    resetTitle: 'Restablecer clave',
    resetSub: 'Te enviaremos un enlace seguro',
    namePlaceholder: 'Nombre completo',
    emailPlaceholder: 'Correo electrónico',
    passwordPlaceholder: 'Contraseña',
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
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('popup-closed-by-user')) {
    return 'Sign-in window was closed before completing. Please try again.';
  }
  if (msg.includes('invalid-credential') || msg.includes('wrong-password') || msg.includes('user-not-found')) {
    return 'Incorrect email address or password. Please check and try again.';
  }
  if (msg.includes('invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (msg.includes('email-already-in-use')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('weak-password')) {
    return 'Please choose a password with at least 6 characters.';
  }
  if (msg.includes('too-many-requests')) {
    return 'Too many attempts right now. Please wait a moment and try again.';
  }
  if (msg.includes('operation-not-allowed')) {
    return 'Email/password sign-in isn’t enabled yet for this project. Please continue with Google.';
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

export function AuthGate({ errorMessage }: AuthGateProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [mode, setMode] = useState<AuthMode>('signin');
  const [lang, setLang] = useState<LangCode>('EN');
  const [langOpen, setLangOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const t = COPY[lang];
  const displayError = localError || errorMessage;

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setLocalError(null);
    setStatusMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setStatusMessage(null);

    if (!email.trim()) {
      setLocalError('Please enter your email address.');
      return;
    }

    if (mode !== 'reset' && password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password, rememberMe);
      } else if (mode === 'signup') {
        await signUpWithEmail(email, password, fullName, rememberMe);
      } else {
        await resetPasswordEmail(email);
        setStatusMessage('If an account exists for that email, a reset link is on its way.');
      }
    } catch (err) {
      setLocalError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setGoogleBusy(true);
    setLocalError(null);
    setStatusMessage(null);
    try {
      await signInWithGoogle(rememberMe);
    } catch (err) {
      setLocalError(friendlyAuthError(err));
    } finally {
      setGoogleBusy(false);
    }
  };

  return (
    <div
      className={`relative min-h-screen w-full overflow-x-clip flex flex-col ${
        isDark ? 'bg-[#080414] text-[#F5F1FC]' : 'bg-[#F3EEFB] text-[#1A122E]'
      }`}
    >
      {/* Atmospheric aviation twilight background (pure vector + gradients — sharp at every viewport) */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        {/* Sky twilight gradient */}
        <div
          className="absolute inset-0"
          style={{
            background: isDark
              ? 'radial-gradient(ellipse 68% 58% at 54% 48%, rgba(168, 94, 212, 0.34) 0%, rgba(92, 43, 158, 0.24) 36%, rgba(18, 9, 44, 0.85) 72%, #080414 100%), radial-gradient(ellipse 52% 28% at 45% 69%, rgba(249, 216, 161, 0.24) 0%, rgba(196, 114, 168, 0.14) 48%, transparent 78%), linear-gradient(155deg, #070313 0%, #140A33 46%, #231147 78%, #0E0721 100%)'
              : 'radial-gradient(ellipse 70% 56% at 52% 46%, rgba(154, 96, 236, 0.2) 0%, rgba(232, 220, 250, 0.65) 55%, #F3EEFB 100%), radial-gradient(ellipse 52% 30% at 42% 72%, rgba(249, 216, 161, 0.34) 0%, transparent 72%), linear-gradient(155deg, #F8F5FD 0%, #ECE4FA 55%, #E4DAF7 100%)',
          }}
        />

        {/* Sculpted sweeping purple orbital ribbons matching the portal aesthetic */}
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="absolute inset-0 w-full h-full"
        >
          <defs>
            <linearGradient id="cl-ribbon-top" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isDark ? '#6D28D9' : '#9A60EC'} stopOpacity={isDark ? '0.45' : '0.18'} />
              <stop offset="100%" stopColor={isDark ? '#1E0D42' : '#DDD0F7'} stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="cl-ribbon-br" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor={isDark ? '#7C3AED' : '#9A60EC'} stopOpacity={isDark ? '0.52' : '0.22'} />
              <stop offset="100%" stopColor={isDark ? '#3B1D7A' : '#CFC0F2'} stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="cl-contrail" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#F9D8A1" stopOpacity="0" />
              <stop offset="65%" stopColor="#F9D8A1" stopOpacity={isDark ? '0.48' : '0.35'} />
              <stop offset="100%" stopColor="#FFFFFF" stopOpacity={isDark ? '0.7' : '0.45'} />
            </linearGradient>
          </defs>

          {/* Upper sweeping orbital wave */}
          <path
            d="M410 -40 C580 180, 810 190, 1080 -30 L1080 -80 L410 -80 Z"
            fill="url(#cl-ribbon-top)"
          />
          <path
            d="M520 -20 C670 140, 870 135, 1060 -20"
            fill="none"
            stroke={isDark ? 'rgba(192,155,255,0.28)' : 'rgba(120,58,214,0.18)'}
            strokeWidth="1.5"
          />

          {/* Bottom-right sculpted ribbon */}
          <path
            d="M1190 920 C1250 760, 1345 660, 1460 580 L1460 920 Z"
            fill="url(#cl-ribbon-br)"
          />

          {/* Desktop-only ascending flight contrail and airliner so mobile hero text stays spotless */}
          <g className="hidden lg:block">
            <path
              d="M650 540 Q745 450, 820 355"
              fill="none"
              stroke="url(#cl-contrail)"
              strokeWidth="2"
              strokeLinecap="round"
            />

            <g
              transform="translate(595 255) rotate(12) scale(0.92)"
              opacity={isDark ? '0.42' : '0.26'}
              fill={isDark ? '#F5F1FC' : '#3B1D7A'}
            >
              {/* Fuselage */}
              <path d="M20 52 C60 44, 145 35, 200 33 C218 32, 232 37, 234 42 C230 48, 212 52, 185 55 C120 62, 55 62, 20 52 Z" />
              {/* Main near wing */}
              <path d="M122 50 L62 118 L76 122 L152 54 Z" />
              {/* Far wing */}
              <path d="M135 38 L108 -10 L118 -12 L158 36 Z" opacity="0.7" />
              {/* Vertical stabilizer */}
              <path d="M36 49 L8 12 L22 10 L58 46 Z" />
              {/* Horizontal stabilizer */}
              <path d="M34 56 L12 72 L24 75 L50 57 Z" />
            </g>
          </g>

          {/* Panoramic airport terminal glass mullions at bottom */}
          <g stroke={isDark ? 'rgba(185,177,201,0.14)' : 'rgba(91,80,116,0.14)'} strokeWidth="2">
            <line x1="0" y1="735" x2="960" y2="570" />
            <line x1="160" y1="708" x2="180" y2="900" />
            <line x1="365" y1="673" x2="395" y2="900" />
            <line x1="575" y1="636" x2="615" y2="900" />
            <line x1="785" y1="600" x2="835" y2="900" />
          </g>

          {/* Soft distant control tower silhouette (desktop-only) */}
          <g
            className="hidden lg:block"
            transform="translate(730 618)"
            fill={isDark ? 'rgba(15, 8, 36, 0.55)' : 'rgba(91, 80, 116, 0.14)'}
          >
            <rect x="14" y="28" width="12" height="90" />
            <polygon points="4,16 36,16 30,29 10,29" />
            <rect x="8" y="8" width="24" height="8" rx="1" />
            <line x1="20" y1="0" x2="20" y2="8" stroke="currentColor" strokeWidth="2" />
          </g>
        </svg>

        {/* Bottom horizon atmospheric wash */}
        <div
          className="absolute inset-x-0 bottom-0 h-56"
          style={{
            background: isDark
              ? 'linear-gradient(to top, rgba(8, 4, 20, 0.92), rgba(22, 10, 50, 0.25), transparent)'
              : 'linear-gradient(to top, rgba(243, 238, 251, 0.95), rgba(236, 228, 250, 0.2), transparent)',
          }}
        />
      </div>

      {/* Top Navigation Bar */}
      <header className="relative z-20 w-full max-w-[1360px] mx-auto px-5 sm:px-10 pt-5 sm:pt-7 pb-3 flex items-center justify-between gap-4">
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
              isDark ? 'text-[#E5DEF5] hover:text-white' : 'text-[#3F3559] hover:text-[#1A122E]'
            }`}
          >
            <span className="hidden sm:inline">{t.needHelp}</span>
            <HelpCircle className="w-4 h-4" />
          </button>

          <span
            className={`hidden sm:inline-block h-4 w-px ${
              isDark ? 'bg-white/20' : 'bg-[#6E5F92]/25'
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
                isDark ? 'text-[#E5DEF5] hover:text-white' : 'text-[#3F3559] hover:text-[#1A122E]'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>{lang}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-80" />
            </button>

            {langOpen && (
              <div className="absolute right-0 mt-2 w-28 cl-glass-elevated rounded-xl p-1.5 shadow-xl z-40">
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
                isDark ? 'text-white' : 'text-[#1A122E]'
              }`}
            >
              <span className="block">{t.heroLine1}</span>
              <span className="block">{t.heroLine2}</span>
              <span className="block">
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
                    />
                  </svg>
                </span>
              </span>
            </h1>

            <p
              className={`mt-7 text-base sm:text-lg leading-relaxed max-w-[440px] ${
                isDark ? 'text-[#DDD5EE]' : 'text-[#4B4065]'
              }`}
            >
              {t.heroDesc}
            </p>

            {/* 5 Rounded-Square Feature Tiles */}
            <div className="mt-8 flex flex-wrap justify-center gap-x-5 gap-y-4 sm:grid sm:grid-cols-5 sm:gap-4 max-w-[540px] mx-auto sm:mx-0">
              {t.features.map((label, idx) => {
                const Icon = FEATURE_ICONS[idx];
                return (
                  <div
                    key={label}
                    className="w-[88px] sm:w-auto flex flex-col items-center text-center gap-2"
                  >
                    <div
                      className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center backdrop-blur-md border ${
                        isDark
                          ? 'bg-[#2C1856]/65 border-[#9A60EC]/35 text-[#F9D8A1]'
                          : 'bg-white/75 border-[#9A60EC]/25 text-[#6D3DC4] shadow-sm'
                      }`}
                    >
                      <Icon className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={1.75} />
                    </div>
                    <span
                      className={`text-[11px] sm:text-xs font-medium leading-tight whitespace-pre-line ${
                        isDark ? 'text-[#E8E2F6]' : 'text-[#2F2548]'
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Frosted Sign-In / Sign-Up Card */}
          <section className="lg:col-span-5 flex justify-center lg:justify-end">
            <div
              className={`w-full max-w-[440px] rounded-[28px] p-6 sm:p-9 backdrop-blur-xl border ${
                isDark
                  ? 'bg-[#1D123D]/72 border-[#8B62D6]/40 shadow-[0_28px_70px_-20px_rgba(4,2,14,0.85)]'
                  : 'bg-white/88 border-[#9A60EC]/25 shadow-[0_28px_60px_-24px_rgba(62,32,120,0.22)]'
              }`}
            >
              {/* Card Brand Lockup */}
              <div className="flex items-center justify-center gap-2.5 mb-5">
                <CrewLifeMark size={40} />
                <span className="font-display text-2xl sm:text-[26px] font-bold tracking-tight leading-none">
                  <span className={isDark ? 'text-white' : 'text-[#1A122E]'}>Crew</span>
                  <span className={isDark ? 'text-[#9A60EC]' : 'text-[#6D3DC4]'}>Life</span>
                </span>
              </div>

              <div className="text-center mb-6">
                <h2
                  className={`font-display text-2xl sm:text-[28px] font-bold tracking-tight ${
                    isDark ? 'text-white' : 'text-[#1A122E]'
                  }`}
                >
                  {mode === 'signin'
                    ? t.welcomeTitle
                    : mode === 'signup'
                      ? t.signupTitle
                      : t.resetTitle}
                </h2>
                <p
                  className={`mt-1.5 text-sm ${
                    isDark ? 'text-[#D6CEE8]' : 'text-[#5B5074]'
                  }`}
                >
                  {mode === 'signin'
                    ? t.welcomeSub
                    : mode === 'signup'
                      ? t.signupSub
                      : t.resetSub}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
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
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder={t.namePlaceholder}
                      aria-label={t.namePlaceholder}
                      className={`w-full rounded-xl pl-10 pr-4 py-3 text-sm border outline-none transition-colors ${
                        isDark
                          ? 'bg-[#120A2A]/75 border-[#6E5F92]/50 text-white placeholder:text-[#A99EC4] focus:border-[#A774F2]'
                          : 'bg-[#F8F6FC] border-[#D3C8EA] text-[#1A122E] placeholder:text-[#786D91] focus:border-[#783AD6]'
                      }`}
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
                    className={`w-full rounded-xl pl-10 pr-4 py-3 text-sm border outline-none transition-colors ${
                      isDark
                        ? 'bg-[#120A2A]/75 border-[#6E5F92]/50 text-white placeholder:text-[#A99EC4] focus:border-[#A774F2]'
                        : 'bg-[#F8F6FC] border-[#D3C8EA] text-[#1A122E] placeholder:text-[#786D91] focus:border-[#783AD6]'
                    }`}
                  />
                </div>

                {mode !== 'reset' && (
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
                      className={`w-full rounded-xl pl-10 pr-11 py-3 text-sm border outline-none transition-colors ${
                        isDark
                          ? 'bg-[#120A2A]/75 border-[#6E5F92]/50 text-white placeholder:text-[#A99EC4] focus:border-[#A774F2]'
                          : 'bg-[#F8F6FC] border-[#D3C8EA] text-[#1A122E] placeholder:text-[#786D91] focus:border-[#783AD6]'
                      }`}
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
                  disabled={busy || googleBusy}
                  className="w-full py-3 px-5 rounded-xl font-semibold text-sm text-white inline-flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60 shadow-[0_12px_28px_-10px_rgba(154,96,236,0.7)] hover:brightness-110"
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
                          : t.resetBtn}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {mode !== 'reset' && (
                <>
                  <div className="my-5 flex items-center gap-3 text-xs">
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
                className={`mt-5 text-center text-xs sm:text-[13px] ${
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

              {/* Card Trust Strip */}
              <div
                className={`mt-6 pt-4 border-t flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] ${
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

        {/* Bottom-left tagline with vertical warm-gold bar */}
        <footer className="pb-2 pt-2 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="flex items-stretch gap-3">
            <span
              className={`w-[3px] rounded-full shrink-0 ${
                isDark ? 'bg-[#F9D8A1]' : 'bg-[#8A5E14]'
              }`}
              aria-hidden="true"
            />
            <div className="text-xs sm:text-sm leading-snug">
              <p className={isDark ? 'text-white/95' : 'text-[#1A122E]'}>{t.tagline1}</p>
              <p className={isDark ? 'text-white/90' : 'text-[#3F3559]'}>
                {t.tagline2}{' '}
                <span className={isDark ? 'text-[#F9D8A1] font-medium' : 'text-[#783AD6] font-semibold'}>
                  {t.taglineAccent}
                </span>
              </p>
            </div>
          </div>
          <p className={`text-[11px] ${isDark ? 'text-[#B9B1C9]' : 'text-[#5B5074]'}`}>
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
            Use <strong className="text-cl-text">Continue with Google</strong> for one-tap access,
            or create an account using your email address and a password of at least 6 characters.
          </p>
          <p>
            If you already registered with email and forgot your password, click{' '}
            <strong className="text-cl-text">Forgot password?</strong> on the sign-in card to
            receive a secure reset link.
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
