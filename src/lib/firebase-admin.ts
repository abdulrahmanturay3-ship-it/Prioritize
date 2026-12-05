import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

/**
 * Initializes Firebase Admin SDK using Google Cloud Application Default Credentials (ADC)
 * when running on Cloud Run, avoiding static service-account JSON key files.
 */
if (!getApps().length) {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim() || firebaseConfig.projectId;
  initializeApp({
    projectId,
  });
}

export const adminAuth = getAuth();
