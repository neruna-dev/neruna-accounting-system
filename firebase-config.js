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
  collection,
  query,
  where,
  getDocs,
  onSnapshot,
  updateDoc,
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

export function buatSlugUmkm(namaUsaha = "") {
  const dasar = String(namaUsaha)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return dasar || "umkm";
}

export function buatSlugUnikUmkm(namaUsaha = "", uid = "") {
  const dasar = buatSlugUmkm(namaUsaha);
  const akhiran = String(uid || "").replace(/[^a-zA-Z0-9]/g, "").slice(-4).toLowerCase();
  return akhiran ? `${dasar}-${akhiran}` : dasar;
}

export async function daftarFirebase({ namaUsaha, email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanNama = namaUsaha.trim();
  const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
  await sendEmailVerification(cred.user);

  const slug = buatSlugUnikUmkm(cleanNama, cred.user.uid);

  try {
    await setDoc(doc(db, "workspaces", cred.user.uid), {
      ownerUid: cred.user.uid,
      slug,
      namaUsaha: cleanNama,
      email: cleanEmail,
      terverifikasi: false,
      createdAt: serverTimestamp()
    }, { merge: true });
  } catch (err) {
    console.warn("Simpan profil awal workspace saat daftar:", err);
  }

  return cred.user;
}

export async function loginFirebase({ email, password }) {
  const cleanEmail = email.trim().toLowerCase();
  const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
  await cred.user.reload();

  if (!cred.user.emailVerified) {
    throw new Error("Email belum diverifikasi. Cek Inbox atau folder Spam lalu klik link verifikasi.");
  }

  const ref = doc(db, "workspaces", cred.user.uid);
  let dataAwal = {};
  try {
    const snapAwal = await getDoc(ref);
    if (snapAwal.exists()) dataAwal = snapAwal.data();
  } catch (err) {
    console.warn("Baca profil workspace awal:", err);
  }

  const namaUsaha = dataAwal.namaUsaha || "NERUNA";
  const slug = dataAwal.slug || buatSlugUnikUmkm(namaUsaha, cred.user.uid);
  let profileData = {
    ownerUid: cred.user.uid,
    namaUsaha,
    slug,
    terverifikasi: true
  };

  try {
    await setDoc(ref, {
      ownerUid: cred.user.uid,
      namaUsaha,
      slug,
      terverifikasi: true,
      lastLoginAt: serverTimestamp()
    }, { merge: true });

    const snap = await getDoc(ref);
    if (snap.exists()) profileData = snap.data();
  } catch (err) {
    console.warn("Simpan status login workspace:", err);
  }

  return { user: cred.user, profile: profileData };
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

export async function simpanDataTokoPublik(uid, payload = {}) {
  if (!uid) throw new Error("UID usaha tidak ditemukan.");
  const ref = doc(db, "workspaces", uid);
  let existing = {};
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) existing = snap.data();
  } catch (err) {
    console.warn("Baca data toko sebelum simpan:", err);
  }

  const namaUsaha = payload.namaUsaha ?? existing.namaUsaha ?? "NERUNA";
  const slug = payload.slug || existing.slug || buatSlugUnikUmkm(namaUsaha, uid);

  await setDoc(ref, {
    ownerUid: uid,
    namaUsaha,
    slug,
    infoPembayaran: payload.infoPembayaran ?? existing.infoPembayaran ?? {},
    produkKatalog: payload.produkKatalog ?? existing.produkKatalog ?? [],
    updatedAt: serverTimestamp()
  }, { merge: true });

  return { slug, namaUsaha };
}

export async function ambilDataTokoPublik(identifier = "") {
  const cleanId = String(identifier || "").trim();
  if (!cleanId) return null;

  const byUid = await getDoc(doc(db, "workspaces", cleanId));
  if (byUid.exists()) {
    return { id: byUid.id, ...byUid.data() };
  }

  const q = query(collection(db, "workspaces"), where("slug", "==", cleanId.toLowerCase()));
  const querySnap = await getDocs(q);
  if (!querySnap.empty) {
    const firstDoc = querySnap.docs[0];
    return { id: firstDoc.id, ...firstDoc.data() };
  }

  return null;
}

export async function kirimPesananPublik(umkmUid, pesanan = {}) {
  if (!umkmUid) throw new Error("Identitas UMKM tidak valid.");
  const orderId = pesanan.kode || `NRN-${Date.now().toString().slice(-6)}`;
  const orderRef = doc(db, "workspaces", umkmUid, "pesanan", orderId);

  await setDoc(orderRef, {
    ...pesanan,
    kode: orderId,
    umkmUid,
    status: "Menunggu Konfirmasi",
    lunas: false,
    createdAt: serverTimestamp()
  });

  return orderId;
}

export function pantauPesananUmkm(umkmUid, callback) {
  if (!umkmUid) return () => {};
  const colRef = collection(db, "workspaces", umkmUid, "pesanan");
  return onSnapshot(colRef, (snapshot) => {
    const daftar = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(daftar);
  });
}

export async function konfirmasiLunasPesanan(umkmUid, orderId) {
  if (!umkmUid || !orderId) throw new Error("Data pesanan tidak lengkap.");
  const orderRef = doc(db, "workspaces", umkmUid, "pesanan", orderId);
  await updateDoc(orderRef, {
    status: "Lunas",
    lunas: true,
    confirmedAt: serverTimestamp()
  });
}
