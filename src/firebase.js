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
  } catch (err) {
    console.warn('[OMNIhub] Firebase init skipped:', err.message);
  }
}

export function isAuthorizedOmniAdmin(user) {
  return Boolean(
    user?.email && user.email.toLowerCase() === OMNI_ADMIN_EMAIL.toLowerCase()
  );
}

export function subscribeToAuthChanges(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    callback(user);
  });
}

export async function signInOmniAdmin() {
  if (!auth || !googleProvider) {
    throw new Error('Firebase Auth is not configured. Check VITE_FIREBASE_* in .env.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  if (!isAuthorizedOmniAdmin(result.user)) {
    const attemptedEmail = result.user?.email || 'Unknown account';
    await signOut(auth);
    throw new Error(
      `Access denied for ${attemptedEmail}. Admin Roster is locked strictly to ${OMNI_ADMIN_EMAIL}.`
    );
  }
  return result.user;
}

export async function signOutOmniAdmin() {
  if (!auth) return;
  await signOut(auth);
}

export async function logRecruitToFirestore(recruitPayload) {
  if (!db) {
    return { logged: false, reason: 'Local-only mode (VITE_FIREBASE_* not configured)' };
  }
  const docRef = await addDoc(collection(db, 'omnicorp_recruits'), {
    ...recruitPayload,
    createdAt: serverTimestamp()
  });
  return { logged: true, id: docRef.id };
}

export function subscribeToRecruitRoster(onData, onError) {
  if (!db) {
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

export async function deleteRecruitFromFirestore(recruitId) {
  if (!db) throw new Error('Firestore is not configured.');
  await deleteDoc(doc(db, 'omnicorp_recruits', recruitId));
}
