let dbFirestore = null;
let unsubscribeWorkspace = null;
let unsubscribeOrders = null;

// Ganti nilai di bawah ini dengan config proyek Firebase milikmu
const FIREBASE_CONFIG = {
    apiKey: 'ISI_API_KEY_FIREBASE',
    authDomain: 'ISI_PROJECT_ID.firebaseapp.com',
    projectId: 'ISI_PROJECT_ID',
    storageBucket: 'ISI_PROJECT_ID.firebasestorage.app',
    messagingSenderId: 'ISI_SENDER_ID',
    appId: 'ISI_APP_ID'
};

function initFirebaseFirestore() {
    if (dbFirestore) return dbFirestore;
    if (!window.firebase || !window.firebase.firestore) return null;
    if (!FIREBASE_CONFIG.apiKey || FIREBASE_CONFIG.apiKey.startsWith('ISI_')) return null;

    if (!firebase.apps.length) {
        firebase.initializeApp(FIREBASE_CONFIG);
    }
    dbFirestore = firebase.firestore();
    return dbFirestore;
}
