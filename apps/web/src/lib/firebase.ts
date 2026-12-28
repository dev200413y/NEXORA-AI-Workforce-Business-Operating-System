"use client";

import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth";

// Public Firebase Web App config for project `nexora-2f365`.
// (Safe client-side identifiers — never place Admin SDK service account secrets here.)
const firebaseConfig = {
  apiKey:
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyBv4tLQCC3wea2yS84R5KJ42gqp4oTe34Y",
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "nexora-2f365.firebaseapp.com",
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "nexora-2f365",
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || "nexora-2f365.firebasestorage.app",
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "706953713474",
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:706953713474:web:6700a045c06901a71a5adb",
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-EK3VSPH1JV",
};

export function getFirebaseApp(): FirebaseApp {
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

/**
 * Opens Google Sign-In popup via Firebase Auth and returns a cryptographically verifiable
 * Firebase ID token for the NEXORA FastAPI backend (`POST /api/v1/auth/firebase`).
 */
export async function signInWithGoogleFirebase(): Promise<string> {
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  const cred = await signInWithPopup(auth, provider);
  return cred.user.getIdToken(true);
}
