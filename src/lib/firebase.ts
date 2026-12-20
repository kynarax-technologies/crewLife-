import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  type ConfirmationResult,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  linkWithPhoneNumber,
  RecaptchaVerifier,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import defaultFirebaseConfig from '../../firebase-applet-config.json';
import { isIdentityVerified } from './authValidation';

const envFirebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
};

export const isUsingEnvFirebaseConfig = Boolean(
  envFirebaseConfig.apiKey && envFirebaseConfig.projectId && envFirebaseConfig.appId,
);

const firebaseConfig = isUsingEnvFirebaseConfig
  ? {
      apiKey: envFirebaseConfig.apiKey!,
      authDomain: envFirebaseConfig.authDomain || `${envFirebaseConfig.projectId}.firebaseapp.com`,
      projectId: envFirebaseConfig.projectId!,
      ...(envFirebaseConfig.storageBucket
        ? { storageBucket: envFirebaseConfig.storageBucket }
        : {}),
      ...(envFirebaseConfig.messagingSenderId
        ? { messagingSenderId: envFirebaseConfig.messagingSenderId }
        : {}),
      appId: envFirebaseConfig.appId!,
    }
  : defaultFirebaseConfig;

export const activeFirebaseProjectId = firebaseConfig.projectId;

if (
  typeof window !== 'undefined' &&
  !isUsingEnvFirebaseConfig &&
  window.location.hostname !== 'localhost' &&
  window.location.hostname !== '127.0.0.1' &&
  !window.location.hostname.endsWith('.run.app')
) {
  console.warn(
    `[CrewLife] VITE_FIREBASE_* variables were not set at build time; currently falling back to project "${activeFirebaseProjectId}". Configure VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID in your hosting environment variables and redeploy.`,
  );
}

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export function isFirebaseUserVerified(user: User | null): boolean {
  if (!user) return false;
  return isIdentityVerified({
    emailVerified: user.emailVerified,
    phoneNumber: user.phoneNumber,
  });
}

function getActionUrl(): string | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.location.origin;
}

function isContinueUrlRejected(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  return (
    code === 'auth/unauthorized-continue-uri' ||
    code === 'auth/invalid-continue-uri' ||
    code === 'auth/missing-continue-uri'
  );
}

export async function signInWithGoogle(rememberMe = true) {
  await setAuthPersistence(rememberMe);
  return signInWithPopup(auth, googleAuthProvider);
}

export async function setAuthPersistence(rememberMe: boolean) {
  await setPersistence(
    auth,
    rememberMe ? browserLocalPersistence : browserSessionPersistence,
  );
}

export async function signInWithEmail(email: string, password: string, rememberMe = true) {
  await setAuthPersistence(rememberMe);
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function sendVerificationEmailToUser(user: User): Promise<void> {
  const url = getActionUrl();
  if (url) {
    try {
      await sendEmailVerification(user, { url, handleCodeInApp: false });
      return;
    } catch (err) {
      if (!isContinueUrlRejected(err)) throw err;
    }
  }
  await sendEmailVerification(user);
}

export async function sendVerificationEmailToCurrentUser(): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in first to resend your verification email.');
  }
  await sendVerificationEmailToUser(user);
}

export async function signUpWithEmail(
  email: string,
  password: string,
  fullName?: string,
  rememberMe = true,
): Promise<{
  user: User;
  verificationEmailSent: boolean;
  verificationEmailError: string | null;
}> {
  await setAuthPersistence(rememberMe);
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (fullName?.trim()) {
    await updateProfile(cred.user, { displayName: fullName.trim() }).catch(() => {});
  }

  let verificationEmailSent = false;
  let verificationEmailError: string | null = null;
  try {
    await sendVerificationEmailToUser(cred.user);
    verificationEmailSent = true;
  } catch (err) {
    verificationEmailError = err instanceof Error ? err.message : 'Could not send email right now.';
  }

  return {
    user: cred.user,
    verificationEmailSent,
    verificationEmailError,
  };
}

export async function refreshCurrentUserVerification(): Promise<{
  user: User | null;
  verified: boolean;
}> {
  const user = auth.currentUser;
  if (!user) return { user: null, verified: false };
  await reload(user);
  const refreshed = auth.currentUser;
  if (!refreshed) return { user: null, verified: false };
  // Force a fresh ID token so backend checks receive updated email_verified / phone_number claims.
  await refreshed.getIdToken(true);
  return {
    user: refreshed,
    verified: isFirebaseUserVerified(refreshed),
  };
}

export async function resetPasswordEmail(email: string): Promise<void> {
  const trimmed = email.trim();
  const url = getActionUrl();
  if (url) {
    try {
      await sendPasswordResetEmail(auth, trimmed, { url, handleCodeInApp: false });
      return;
    } catch (err) {
      if (!isContinueUrlRejected(err)) throw err;
    }
  }
  await sendPasswordResetEmail(auth, trimmed);
}

export function createPhoneRecaptcha(containerId: string): RecaptchaVerifier {
  return new RecaptchaVerifier(auth, containerId, {
    size: 'invisible',
  });
}

export async function sendPhoneOtpCode(
  phoneE164: string,
  verifier: RecaptchaVerifier,
): Promise<ConfirmationResult> {
  const currentUser = auth.currentUser;
  if (currentUser) {
    return linkWithPhoneNumber(currentUser, phoneE164, verifier);
  }
  return signInWithPhoneNumber(auth, phoneE164, verifier);
}

export async function confirmPhoneOtpCode(
  confirmation: ConfirmationResult,
  code: string,
): Promise<User> {
  const cred = await confirmation.confirm(code.trim());
  await cred.user.getIdToken(true);
  return cred.user;
}

export const logOut = () => signOut(auth);

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to continue.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
