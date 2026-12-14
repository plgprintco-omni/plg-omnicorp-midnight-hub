import { GoogleAuthProvider as _FixedGoogleProvider, signInWithPopup as _fixedSignInWithPopup } from 'firebase/auth';
import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  collection,
  addDoc,
  deleteDoc,
  doc,
  query,
  orderBy,
  onSnapshot,
  serverTimestamp
} from 'firebase/firestore';
import {
  getAuth,
  GoogleAuthProvider,
  browserLocalPersistence,
  setPersistence,
  signInWithRedirect,
  getRedirectResult,
  signInAnonymously,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';

export const OMNI_ADMIN_EMAIL = 'plgprintco@gmail.com';

// Same-origin authDomain (`mc-omnihub.web.app`) prevents Chrome 3rd-party cookie blocking
// AND `signInWithRedirect` prevents all COOP `window.closed` popup errors!
const resolvedAuthDomain =
  typeof window !== 'undefined' && /\.(web\.app|firebaseapp\.com)$/i.test(window.location.hostname)
    ? window.location.hostname
    : (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'mc-omnihub.firebaseapp.com');

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: 'mc-omnihub.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.includes('PASTE_FIREBASE_API_KEY') &&
    firebaseConfig.projectId
);

let db = null;
let auth = null;
let googleProvider = null;

if (isFirebaseConfigured) {
  try {
    const app = initializeApp(firebaseConfig);
    db = getFirestore(app);
    auth = getAuth(app);
    setPersistence(auth, browserLocalPersistence).catch(() => {});
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    getRedirectResult(auth).catch((err) => {
      console.warn('[OMNIhub] Redirect auth result check:', err?.message || err);
    });
  } catch (err) {
    console.warn('[OMNIhub] Firebase init skipped:', err.message);
  }
}

async function clearLegacySwBeforeRedirect() {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      for (const r of regs) await r.unregister();
    } catch {}
  }
}

export async function startOmniGoogleSignIn() {
  // OMNI_FIXED_FIREBASEAPP_POPUP_SIGNIN
  const _p = new GoogleAuthProvider();
  _p.setCustomParameters({ prompt: 'select_account' });
  return _fixedSignInWithPopup(auth, _p);

  const targetAuth = authInst || auth;
  const targetProvider = providerInst || googleProvider;
  if (!targetAuth || !targetProvider) {
    throw new Error('Firebase Auth is not configured. Check VITE_FIREBASE_* in .env.');
  }
  await clearLegacySwBeforeRedirect();
  await signInWithRedirect(targetAuth, targetProvider);
  return null;
}

export const popupOrRedirectSignIn = startOmniGoogleSignIn;
export const startSameOriginGoogleSignIn = startOmniGoogleSignIn;

export function isVerifiedGoogleOperator(user) {
  if (!user || user.isAnonymous) return false;
  const hasGoogleProvider = Array.isArray(user.providerData)
    ? user.providerData.some((p) => p?.providerId === 'google.com')
    : true;
  return Boolean(user.email && hasGoogleProvider);
}

export function isSuperAdminOmni(user) {
  return (
    isVerifiedGoogleOperator(user) &&
    user.email.toLowerCase() === OMNI_ADMIN_EMAIL.toLowerCase()
  );
}

export function isAuthorizedOmniAdmin(user) {
  return isVerifiedGoogleOperator(user);
}

export function subscribeToAuthChanges(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    callback(user && !user.isAnonymous ? user : null);
  });
}

export async function ensureRecruitIdToken({ allowInteractiveFallback = true } = {}) {
  if (!auth) {
    throw new Error('Firebase Auth is not configured. Check VITE_FIREBASE_* in .env.');
  }
  if (auth.currentUser && !auth.currentUser.isAnonymous) {
    return auth.currentUser.getIdToken();
  }
  if (!allowInteractiveFallback) {
    if (auth.currentUser) return auth.currentUser.getIdToken();
    const anonCred = await signInAnonymously(auth);
    return anonCred.user.getIdToken();
  }
  await startOmniGoogleSignIn(auth, googleProvider);
  return '';
}

export async function signInOmniOperator() {
  await startOmniGoogleSignIn(auth, googleProvider);
  return null;
}

export const signInOmniAdmin = signInOmniOperator;

export async function signOutOmniAdmin() {
  if (!auth) return;
  await signOut(auth);
}

export async function logRecruitToFirestore(recruitPayload) {
  if (!db) {
    return { logged: false, reason: 'Local-only mode (VITE_FIREBASE_* not configured)' };
  }
  try {
    await ensureRecruitIdToken({ allowInteractiveFallback: false });
  } catch {
    return { logged: false, reason: 'Skipped remote log (unauthenticated client)' };
  }
  const boundedPayload = {
    handle: String(recruitPayload.handle || '@Recruit').slice(0, 40),
    agentName: String(recruitPayload.agentName || 'OMNI_Operative').slice(0, 40),
    timezone: String(recruitPayload.timezone || 'EST').slice(0, 32),
    trackId: String(recruitPayload.trackId || 'nfc-hardware').slice(0, 32),
    trackLabel: String(recruitPayload.trackLabel || '').slice(0, 64),
    experience: String(recruitPayload.experience || '').slice(0, 40),
    bandwidth: String(recruitPayload.bandwidth || '').slice(0, 40),
    hackingLvl: Number(recruitPayload.hackingLvl) || 1,
    infiltrationLvl: Number(recruitPayload.infiltrationLvl) || 1,
    engineeringLvl: Number(recruitPayload.engineeringLvl) || 1,
    techStack: String(recruitPayload.techStack || '').slice(0, 140),
    customGoal: String(recruitPayload.customGoal || '').slice(0, 200),
    isAiEnhanced: Boolean(recruitPayload.isAiEnhanced),
    createdAt: serverTimestamp()
  };
  const docRef = await addDoc(collection(db, 'omnicorp_recruits'), boundedPayload);
  return { logged: true, id: docRef.id };
}

export function subscribeToRecruitRoster(onData, onError) {
  if (!db || !isSuperAdminOmni(auth?.currentUser)) {
    onData([]);
    return () => {};
  }
  const q = query(collection(db, 'omnicorp_recruits'), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toLocaleString() : 'Just now'
        };
      });
      onData(rows);
    },
    (err) => { if (onError) onError(err); }
  );
}

export function subscribeToTenantNfcQueue(uid, onData, onError) {
  if (!db || !uid) {
    onData([]);
    return () => {};
  }
  const q = query(
    collection(db, 'omni_saas_tenants', uid, 'nfc_offer_queue'),
    orderBy('createdAt', 'desc')
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      onData(rows);
    },
    (err) => { if (onError) onError(err); }
  );
}

export async function deleteRecruitFromFirestore(recruitId) {
  if (!db || !isSuperAdminOmni(auth?.currentUser)) {
    throw new Error('Super-Admin authorization required to delete global recruits.');
  }
  await deleteDoc(doc(db, 'omnicorp_recruits', recruitId));
}


// OMNI_STRICT_MCITY_FETCH_GUARD: attach verified Firebase Google ID token to every /api/mcity/* & /api/tenant/* mutation request
if (typeof window !== 'undefined' && !window.__OMNI_MCITY_AUTH_FETCH_INSTALLED__) {
  window.__OMNI_MCITY_AUTH_FETCH_INSTALLED__ = true;
  const origFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const urlStr = typeof input === 'string' ? input : String((input && input.url) || '');
    const method = String((init && init.method) || (typeof input === 'object' && input && input.method) || 'GET').toUpperCase();
    const isProtectedApi = urlStr.includes('/api/mcity/') || urlStr.includes('/api/tenant/');
    if (isProtectedApi && method !== 'GET' && method !== 'HEAD') {
      const curUser = auth && auth.currentUser;
      if (curUser && typeof curUser.getIdToken === "function") {
        try {
          const idTok = await curUser.getIdToken();
          const nextHeaders = new Headers((init && init.headers) || {});
          if (!nextHeaders.has("Authorization")) {
            nextHeaders.set("Authorization", "Bearer " + idTok);
          }
          init = { ...init, headers: nextHeaders };
        } catch {}
      }
    }
    return origFetch(input, init);
  };
}


// OMNI_FIXED_FIREBASEAPP_POPUP_SIGNIN
export async function signInWithGoogle() {
  const _p = new GoogleAuthProvider();
  _p.setCustomParameters({ prompt: 'select_account' });
  return _fixedSignInWithPopup(auth, _p);
}
