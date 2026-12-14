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
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInAnonymously,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';

export const OMNI_ADMIN_EMAIL = 'plgprintco@gmail.com';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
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
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    getRedirectResult(auth).catch((err) => {
      console.warn('[OMNIhub] Redirect auth check:', err?.message || err);
    });
  } catch (err) {
    console.warn('[OMNIhub] Firebase init skipped:', err.message);
  }
}

export async function popupOrRedirectSignIn(authInst = auth, providerInst = googleProvider) {
  const targetAuth = authInst || auth;
  const targetProvider = providerInst || googleProvider;
  if (!targetAuth || !targetProvider) {
    throw new Error('Firebase Auth is not configured. Check VITE_FIREBASE_* in .env.');
  }
  try {
    return await signInWithPopup(targetAuth, targetProvider);
  } catch (err) {
    if (
      err?.code === 'auth/popup-blocked' ||
      err?.code === 'auth/cancelled-popup-request'
    ) {
      await signInWithRedirect(targetAuth, targetProvider);
      return null;
    }
    throw err;
  }
}

export function isVerifiedGoogleOperator(user) {
  if (!user || user.isAnonymous) return false;
  const hasGoogleProvider = Array.isArray(user.providerData)
    ? user.providerData.some((p) => p?.providerId === 'google.com')
    : false;
  return Boolean(user.email && user.emailVerified === true && hasGoogleProvider);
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
  const googleCred = await popupOrRedirectSignIn(auth, googleProvider);
  return googleCred?.user ? googleCred.user.getIdToken() : '';
}

export async function signInOmniOperator() {
  const result = await popupOrRedirectSignIn(auth, googleProvider);
  if (!result?.user) return null;
  if (!isVerifiedGoogleOperator(result.user)) {
    await signOut(auth);
    throw new Error('Sign-in requires a verified Google account.');
  }
  return result.user;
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
          createdAtIso: data.createdAt?.toDate
            ? data.createdAt.toDate().toLocaleString()
            : 'Just now'
        };
      });
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
    }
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
      const rows = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data()
      }));
      onData(rows);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function deleteRecruitFromFirestore(recruitId) {
  if (!db || !isSuperAdminOmni(auth?.currentUser)) {
    throw new Error('Super-Admin authorization required to delete global recruits.');
  }
  await deleteDoc(doc(db, 'omnicorp_recruits', recruitId));
}
