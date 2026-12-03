"use client";

import { getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaV3Provider,
} from "firebase/app-check";
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
  type Auth,
} from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId
  );
}

let cachedApp: FirebaseApp | null = null;
let persistenceApplied = false;
let appCheckInitialized = false;

export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) return cachedApp;
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase client environment variables are not configured. Copy .env.example to .env.local and add your Firebase Web App credentials."
    );
  }
  cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);

  if (
    typeof window !== "undefined" &&
    !appCheckInitialized &&
    process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY
  ) {
    appCheckInitialized = true;
    try {
      initializeAppCheck(cachedApp, {
        provider: new ReCaptchaV3Provider(
          process.env.NEXT_PUBLIC_FIREBASE_APP_CHECK_SITE_KEY
        ),
        isTokenAutoRefreshEnabled: true,
      });
    } catch {
      // Ignore duplicate App Check init in HMR
    }
  }

  return cachedApp;
}

export function getFirebaseAuth(): Auth {
  const auth = getAuth(getFirebaseApp());
  if (typeof window !== "undefined" && !persistenceApplied) {
    persistenceApplied = true;
    setPersistence(auth, browserLocalPersistence).catch(() => {
      // Ignore persistence fallback in restricted private browsing modes
    });
  }
  return auth;
}

export function getFirebaseDb(): Firestore {
  return getFirestore(getFirebaseApp());
}

export function getFirebaseStorage(): FirebaseStorage {
  return getStorage(getFirebaseApp());
}
