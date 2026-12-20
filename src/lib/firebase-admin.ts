import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

function initFirebaseAdminApp() {
  if (getApps().length) return getApp();

  const projectId =
    process.env['FIREBASE_PROJECT_ID']?.trim() ||
    process.env['VITE_FIREBASE_PROJECT_ID']?.trim() ||
    firebaseConfig.projectId;

  const rawServiceAccount = process.env['FIREBASE_SERVICE_ACCOUNT_JSON']?.trim();
  if (rawServiceAccount) {
    try {
      const parsed = JSON.parse(rawServiceAccount) as { project_id?: string };
      return initializeApp({
        credential: cert(parsed as Parameters<typeof cert>[0]),
        projectId: parsed.project_id || projectId,
      });
    } catch {
      console.error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON; falling back to projectId.');
    }
  }

  return initializeApp({ projectId });
}

const adminApp = initFirebaseAdminApp();
export const adminAuth = getAuth(adminApp);
