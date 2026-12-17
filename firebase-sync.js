const FIREBASE_CONFIG = {
    apiKey: "AIzaSyDWyl8YKQPycjmjRlk95I40Y1bHL4hdLkQ",
    authDomain: "neruna-b6b94.firebaseapp.com",
    projectId: "neruna-b6b94",
    storageBucket: "neruna-b6b94.firebasestorage.app",
    messagingSenderId: "436121053691",
    appId: "1:436121053691:web:7de133ae552f775e6b835e",
    measurementId: "G-TFES7VQ9BK"
};

let dbFirestore = null;
let unsubscribeWorkspace = null;
let unsubscribeOrders = null;

function initFirebaseFirestore() {
    try {
        if (!window.firebase || typeof FIREBASE_CONFIG === "undefined") return null;
        if (!FIREBASE_CONFIG.apiKey || FIREBASE_CONFIG.apiKey.startsWith("GANTI_")) return null;
        if (!firebase.apps.length) {
            firebase.initializeApp(FIREBASE_CONFIG);
        }
        dbFirestore = firebase.firestore();
        return dbFirestore;
    } catch (err) {
        console.warn("Inisialisasi Firebase gagal, memakai penyimpanan lokal:", err);
        return null;
    }
}
