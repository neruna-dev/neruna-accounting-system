// js/firebase-config.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDWyl8YKQPycjmjRlk95I40Y1bHL4hdLkQ",
  authDomain: "neruna-b6b94.firebaseapp.com",
  projectId: "neruna-b6b94",
  storageBucket: "neruna-b6b94.firebasestorage.app",
  messagingSenderId: "436121053691",
  appId: "1:436121053691:web:7de133ae552f775e6b835e",
  measurementId: "G-TFES7VQ9BK"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

export async function daftarFirebase({ namaUsaha, email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await sendEmailVerification(cred.user);

  await setDoc(doc(db, "workspaces", cred.user.uid), {
    ownerUid: cred.user.uid,
    namaUsaha: namaUsaha.trim(),
    email: cleanEmail,
    terverifikasi: false,
    createdAt: serverTimestamp()
  }, { merge: true });

  return cred.user;
}

export async function loginFirebase({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  await cred.user.reload();

  if (!cred.user.emailVerified) {
    throw new Error("Email belum diverifikasi. Cek Inbox atau folder Spam lalu klik link verifikasi.");
  }

  await setDoc(doc(db, "workspaces", cred.user.uid), {
    terverifikasi: true,
    lastLoginAt: serverTimestamp()
  }, { merge: true });

  const snap = await getDoc(doc(db, "workspaces", cred.user.uid));
  return { user: cred.user, profile: snap.exists() ? snap.data() : null };
}

export async function kirimUlangVerifikasiFirebase() {
  if (!auth.currentUser) {
    throw new Error("Sesi belum aktif. Coba daftar ulang atau login dulu.");
  }
  await sendEmailVerification(auth.currentUser);
}

export async function logoutFirebase() {
  await signOut(auth);
}

export function pantauAuthFirebase(callback) {
  return onAuthStateChanged(auth, callback);
}
