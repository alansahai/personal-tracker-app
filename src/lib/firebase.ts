import { initializeApp, getApps, getApp } from "firebase/app";
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  Firestore,
} from "firebase/firestore";

export const USE_EMULATOR = process.env.NEXT_PUBLIC_USE_EMULATOR === "true";

const firebaseConfig = USE_EMULATOR
  ? {
      apiKey: "demo-emulator-api-key",
      authDomain: "localhost",
      projectId:
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "demo-personal-tracker",
      storageBucket: "demo-personal-tracker.appspot.com",
      messagingSenderId: "000000000000",
      appId: "1:000000000000:web:demo",
    }
  : {
      apiKey:
        process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
        "AIzaSyBf8vGS9u8aOXRoX_Z6_Pt8Kg31jc-bcjI",
      authDomain:
        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
        "alan-personal-tracker.firebaseapp.com",
      projectId:
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "alan-personal-tracker",
      storageBucket:
        process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
        "alan-personal-tracker.firebasestorage.app",
      messagingSenderId:
        process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "295364021672",
      appId:
        process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
        "1:295364021672:web:a138bf9de69a86867f219d",
      measurementId:
        process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || "G-2PB16HCV9E",
    };

const ALLOWED_EMAIL = (
  process.env.NEXT_PUBLIC_ALLOWED_EMAIL || "alansahai123@gmail.com"
)
  .trim()
  .toLowerCase();

const isNewApp = getApps().length === 0;
const app = isNewApp ? initializeApp(firebaseConfig) : getApp();
const auth = getAuth(app);

let db: Firestore;
if (typeof window !== "undefined" && isNewApp && !USE_EMULATOR) {
  try {
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
      }),
    });
  } catch {
    db = getFirestore(app);
  }
} else {
  db = getFirestore(app);
}

const g = globalThis as typeof globalThis & { __firebaseEmulatorsConnected?: boolean };
if (USE_EMULATOR && !g.__firebaseEmulatorsConnected) {
  g.__firebaseEmulatorsConnected = true;
  try {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
  } catch {
    // Already connected on HMR
  }
  try {
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  } catch {
    // Already connected on HMR
  }
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  login_hint: ALLOWED_EMAIL,
  prompt: "select_account",
});

export { app, auth, db, googleProvider, ALLOWED_EMAIL };
