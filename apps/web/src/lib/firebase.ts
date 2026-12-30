"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth";

// Strictly load Firebase Web App config from environment variables (zero hardcoded keys in repo).
// Configure NEXT_PUBLIC_FIREBASE_* in apps/web/.env.local (local) and AWS Amplify Env Vars (prod).
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "",
};

export function isFirebaseConfigured(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId);
}

export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase Google Sign-In is missing NEXT_PUBLIC_FIREBASE_* environment variables."
    );
  }
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export const GOOGLE_WORKSPACE_SCOPES = [
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.compose",
  "https://www.googleapis.com/auth/gmail.send",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/spreadsheets",
];

export interface GoogleAuthGrant {
  idToken: string;
  accessToken: string | null;
  email: string | null;
  scopes: string[];
}

/**
 * Single unified Google Sign-In popup via Firebase Auth: authenticates NEXORA AND requests
 * Gmail/Calendar/Drive/Sheets scopes in one click so users don't have to sign in twice!
 */
export async function signInWithGoogleFirebase(
  includeWorkspaceScopes = true
): Promise<GoogleAuthGrant> {
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  if (includeWorkspaceScopes) {
    GOOGLE_WORKSPACE_SCOPES.forEach((sc) => provider.addScope(sc));
  }
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
  const idToken = await cred.user.getIdToken(true);
  const accessToken = oauthCred?.accessToken || null;
  return {
    idToken,
    accessToken,
    email: cred.user.email,
    scopes: includeWorkspaceScopes && accessToken ? [...GOOGLE_WORKSPACE_SCOPES] : [],
  };
}

/**
 * Explicitly re-requests Google Workspace OAuth scopes (Gmail, Calendar, Drive/Sheets)
 * when a token expired or the user clicks Reconnect inside Integrations.
 */
export async function connectGoogleWorkspaceFirebase(): Promise<{
  email: string | null;
  scopes: string[];
  accessToken: string;
  idToken: string;
}> {
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  GOOGLE_WORKSPACE_SCOPES.forEach((sc) => provider.addScope(sc));
  provider.setCustomParameters({ prompt: "select_account consent" });
  const cred = await signInWithPopup(auth, provider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
  if (!oauthCred?.accessToken) {
    throw new Error("Google did not return an OAuth token — please approve the scopes.");
  }
  const idToken = await cred.user.getIdToken(true);
  return {
    email: cred.user.email,
    scopes: [...GOOGLE_WORKSPACE_SCOPES],
    accessToken: oauthCred.accessToken,
    idToken,
  };
}
