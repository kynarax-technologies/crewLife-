import fs from 'fs';
import path from 'path';
import { initializeApp, getApps, getApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function readDefaultFirebaseProjectId(): string | undefined {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      return parsed.projectId?.trim();
    }
  } catch {
    // Ignore missing or unreadable local config when FIREBASE_PROJECT_ID env is provided.
  }
  return undefined;
}

function initFirebaseAdminApp() {
  if (getApps().length) return getApp();

  const projectId =
    process.env['FIREBASE_PROJECT_ID']?.trim() ||
    process.env['VITE_FIREBASE_PROJECT_ID']?.trim() ||
    readDefaultFirebaseProjectId();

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

  return initializeApp(projectId ? { projectId } : undefined);
}

const adminApp = initFirebaseAdminApp();
export const adminAuth = getAuth(adminApp);
