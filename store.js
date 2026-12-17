const SHARED_KEY = 'neruna_umkm_v2';
const AUTH_SESSION_KEY = 'neruna_active_session_v2';
const BUYER_ORDERS_KEY = 'neruna_buyer_order_codes_v2';
const kanalSinkron = ('BroadcastChannel' in window) ? new BroadcastChannel('neruna_sync_channel') : null;

const EMAILJS_PUBLIC_KEY = 'mLCGUf9uON6DiYKK4';
const EMAILJS_SERVICE_ID = 'service_gqryds6';
const EMAILJS_TEMPLATE_ID = 'template_3ybqvle';

if (window.emailjs && EMAILJS_PUBLIC_KEY) {
    try {
        emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
    } catch (e) {
        console.warn('EmailJS init dilewati:', e);
    }
}

if (typeof initFirebaseFirestore === 'function') {
    initFirebaseFirestore();
}

function getBuyerOrderCodes() {
    try {
        const arr = JSON.parse(localStorage.getItem(BUYER_ORDERS_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
    } catch {
        return [];
    }
}

function simpanBuyerOrderCode(kode) {
    if (!kode) return;
    const list = getBuyerOrderCodes();
    if (!list.includes(kode)) {
        list.unshift(kode);
        localStorage.setItem(BUYER_ORDERS_KEY, JSON.stringify(list.slice(0, 50)));
    }
}

async function kirimEmailVerifikasiAsli({ email, namaUsaha, kodeVerifikasi }) {
    if (!window.emailjs) {
        throw new Error('SDK EmailJS belum termuat.');
    }
    return await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
        to_email: email,
        nama_usaha: namaUsaha,
        kode_verifikasi: kodeVerifikasi
    });
}

async function hashPassword(plainText) {
    const clean = String(plainText || '');
    if (window.crypto && window.crypto.subtle) {
        const enc = new TextEncoder().encode(clean);
        const buf = await window.crypto.subtle.digest('SHA-256', enc);
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return 'plain:' + clean;
}

function buatKodeVerifikasi() {
    return String(Math.floor(100000 + Math.random() * 900000));
}

function buatUsahaKosong(namaUsaha, email = '', passwordHash = '', terverifikasi = false) {
    return {
        namaUsaha,
        email: (email || '').trim().toLowerCase(),
        passwordHash,
        terverifikasi,
        kodeVerifikasi: terverifikasi ? '' : buatKodeVerifikasi(),
        infoBayar: {
            bankNama: 'BCA',
            bankNoRek: '1234567890',
            bankAtasNama: namaUsaha || 'NERUNA UMKM',
            qrisLabel: 'QRIS NERUNA OFFICIAL',
            qrisGambar: ''
        },
        bahan: [],
        produk: [],
        aset: [],
        pesanan: [],
        transaksi: [],
        keranjang: []
    };
}

const defaultSharedStore = {
    activeId: 'usaha_1',
    pendingVerifId: '',
    workspaces: {
        usaha_1: buatUsahaKosong('', '', '', false)
    }
};

let store;
try {
    store = JSON.parse(localStorage.getItem(SHARED_KEY)) || structuredClone(defaultSharedStore);
} catch {
    store = structuredClone(defaultSharedStore);
}
if (!store.workspaces || !store.workspaces[store.activeId]) {
    store = structuredClone(defaultSharedStore);
}

let modeGerbangAktif = 'login';
let notaAktifId = null;

function getData(wsId = store.activeId) {
    const ws = store.workspaces[wsId] || store.workspaces[store.activeId];
    if (typeof ws.email !== 'string') ws.email = '';
    if (typeof ws.passwordHash !== 'string') ws.passwordHash = '';
    if (typeof ws.terverifikasi !== 'boolean') ws.terverifikasi = false;
    if (typeof ws.kodeVerifikasi !== 'string') ws.kodeVerifikasi = '';
    if (!ws.infoBayar || typeof ws.infoBayar !== 'object') {
        ws.infoBayar = {
            bankNama: 'BCA',
            bankNoRek: '1234567890',
            bankAtasNama: ws.namaUsaha || 'NERUNA UMKM',
            qrisLabel: 'QRIS NERUNA OFFICIAL',
            qrisGambar: ''
        };
    }
    if (!Array.isArray(ws.keranjang)) ws.keranjang = [];
    if (!Array.isArray(ws.pesanan)) ws.pesanan = [];
    if (!Array.isArray(ws.bahan)) ws.bahan = [];
    if (!Array.isArray(ws.produk)) ws.produk = [];
    if (!Array.isArray(ws.aset)) ws.aset = [];
    if (!Array.isArray(ws.transaksi)) ws.transaksi = [];
    return ws;
}

function getKatalogPublik(data) {
    return (data.produk || []).map(p => ({
        id: p.id,
        nama: p.nama,
        badge: p.badge || '',
        deskripsi: p.deskripsi || '',
        foto: p.foto || '',
        hargaJual: Number(p.hargaJual) || 0,
        stok: Number(p.stok) || 0
    }));
}

async function sinkronkanWorkspaceKeCloud(wsId = store.activeId) {
    if (!dbFirestore) return;
    const ws = getData(wsId);
    const payload = {
        namaUsaha: ws.namaUsaha || 'NERUNA',
        email: ws.email || '',
        passwordHash: ws.passwordHash || '',
        terverifikasi: Boolean(ws.terverifikasi),
        infoBayar: ws.infoBayar || {},
        bahan: ws.bahan || [],
        produk: ws.produk || [],
        aset: ws.aset || [],
        transaksi: ws.transaksi || [],
        updatedAt: new Date().toISOString()
    };
    try {
        await dbFirestore.collection('workspaces').doc(wsId).set(payload, { merge: true });
    } catch (err) {
        console.warn('Gagal sinkron workspace ke Firestore:', err);
    }
}

async function kirimPesananKeCloud(ps, wsId = store.activeId) {
    if (!dbFirestore || !ps) return;
    try {
        await dbFirestore.collection('orders').doc(String(ps.id)).set({
            ...ps,
            workspaceId: wsId,
            updatedAt: new Date().toISOString()
        }, { merge: true });
    } catch (err) {
        console.warn('Gagal kirim pesanan ke Firestore:', err);
    }
}

function mulaiListenerFirestore(wsId = store.activeId) {
    if (!dbFirestore) return;
    if (typeof unsubscribeWorkspace === 'function') unsubscribeWorkspace();
    if (typeof unsubscribeOrders === 'function') unsubscribeOrders();

    unsubscribeWorkspace = dbFirestore.collection('workspaces').doc(wsId).onSnapshot((doc) => {
        if (!doc.exists) return;
        const cloudWs = doc.data();
        const localWs = getData(wsId);
        store.workspaces[wsId] = {
            ...localWs,
            ...cloudWs,
            pesanan: localWs.pesanan || [],
            keranjang: localWs.keranjang || []
        };
        localStorage.setItem(SHARED_KEY, JSON.stringify(store));
        if (typeof renderAll === 'function') renderAll();
    });

    unsubscribeOrders = dbFirestore.collection('orders')
        .where('workspaceId', '==', wsId)
        .onSnapshot((snap) => {
            const daftar = [];
            snap.forEach((d) => daftar.push(d.data()));
            daftar.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
            const localWs = getData(wsId);
            localWs.pesanan = daftar;
            localStorage.setItem(SHARED_KEY, JSON.stringify(store));
            if (typeof renderAll === 'function') renderAll();
        });
}

function isPortalUmkmTerbuka(wsId = store.activeId) {
    const data = getData(wsId);
    if (!data.email || !data.passwordHash || !data.terverifikasi) return false;
    return sessionStorage.getItem(AUTH_SESSION_KEY) === wsId;
}

function setModeGerbang(mode) {
    modeGerbangAktif = mode;
    perbaruiStatusGerbangUmkm();
}

async function daftarAkunUmkm(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();

    const errEl = document.getElementById('daftar-error');
    const formEl = (e && e.target) || document.getElementById('form-daftar-umkm');
    const btnEl = formEl ? formEl.querySelector('button[type="submit"]') : null;

    const nama = (document.getElementById('daftar-nama-usaha')?.value || '').trim();
    const email = (document.getElementById('daftar-email')?.value || '').trim().toLowerCase();
    const pass = document.getElementById('daftar-password')?.value || '';
    const konf = document.getElementById('daftar-konfirmasi')?.value || '';

    if (errEl) errEl.classList.add('hidden');

    if (!nama || !email) {
        if (errEl) { errEl.innerText = 'Nama usaha dan email wajib diisi.'; errEl.classList.remove('hidden'); }
        return;
    }
    if (pass.length < 6) {
        if (errEl) { errEl.innerText = 'Password minimal 6 karakter.'; errEl.classList.remove('hidden'); }
        return;
    }
    if (pass !== konf) {
        if (errEl) { errEl.innerText = 'Konfirmasi password tidak sama.'; errEl.classList.remove('hidden'); }
        return;
    }

    if (btnEl) { btnEl.disabled = true; btnEl.innerText = 'Memproses pendaftaran...'; }

    try {
        const pwHash = await hashPassword(pass);
        const kodeBaru = buatKodeVerifikasi();
        let emailTerkirim = false;

        try {
            if (window.emailjs && typeof kirimEmailVerifikasiAsli === 'function') {
                await kirimEmailVerifikasiAsli({
                    email,
                    namaUsaha: nama,
                    kodeVerifikasi: kodeBaru
                });
                emailTerkirim = true;
            }
        } catch (mailErr) {
            console.warn('EmailJS gagal, pakai kode verifikasi lokal:', mailErr);
        }

        const existingEntry = Object.entries(store.workspaces).find(([, ws]) => ws.email === email);
        let targetId;
        if (existingEntry) {
            const [existId, existWs] = existingEntry;
            if (existWs.terverifikasi) {
                if (errEl) { errEl.innerText = 'Email sudah terdaftar dan terverifikasi. Silakan login.'; errEl.classList.remove('hidden'); }
                setModeGerbang('login');
                return;
            }
            existWs.namaUsaha = nama;
            existWs.passwordHash = pwHash;
            existWs.kodeVerifikasi = kodeBaru;
            existWs.terverifikasi = false;
            targetId = existId;
        } else {
            targetId = 'usaha_' + Date.now();
            store.workspaces[targetId] = buatUsahaKosong(nama, email, pwHash, false);
            store.workspaces[targetId].kodeVerifikasi = kodeBaru;
        }

        store.activeId = targetId;
        store.pendingVerifId = targetId;
        modeGerbangAktif = 'verifikasi';
        saveData(true, true);

        if (emailTerkirim) {
            alert(`Kode verifikasi 6 digit dikirim ke ${email}. Cek Inbox atau Spam.`);
        } else {
            alert(`Pendaftaran berhasil! Kode verifikasi kamu: ${kodeBaru}`);
        }
    } catch (err) {
        if (errEl) {
            errEl.innerText = 'Kendala pendaftaran: ' + (err?.message || 'Coba lagi.');
            errEl.classList.remove('hidden');
        }
    } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.innerText = 'Daftar & Kirim Kode Verifikasi'; }
    }
}

function verifikasiKodeEmail(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const errEl = document.getElementById('verif-error');
    const kodeInput = (document.getElementById('verif-kode-input')?.value || '').trim();
    const targetId = store.pendingVerifId || store.activeId;
    const ws = getData(targetId);

    if (!ws.email) {
        if (errEl) { errEl.innerText = 'Belum ada pendaftaran email. Silakan daftar dulu.'; errEl.classList.remove('hidden'); }
        return;
    }

    if (kodeInput && kodeInput === ws.kodeVerifikasi) {
        ws.terverifikasi = true;
        ws.kodeVerifikasi = '';
        if (!ws.infoBayar.bankAtasNama) ws.infoBayar.bankAtasNama = ws.namaUsaha || 'NERUNA UMKM';
        store.activeId = targetId;
        store.pendingVerifId = '';
        sessionStorage.setItem(AUTH_SESSION_KEY, targetId);
        if (errEl) errEl.classList.add('hidden');
        if (document.getElementById('verif-kode-input')) document.getElementById('verif-kode-input').value = '';
        modeGerbangAktif = 'login';
        mulaiListenerFirestore(targetId);
        saveData(true, true);
        alert(`Akun usaha "${ws.namaUsaha}" aktif! Selamat datang di portal UMKM.`);
    } else if (errEl) {
        errEl.innerText = `Kode verifikasi salah. Kode aktif saat ini: ${ws.kodeVerifikasi || '-'}`;
        errEl.classList.remove('hidden');
    }
}

async function kirimUlangKodeVerifikasi() {
    const errEl = document.getElementById('verif-error');
    const targetId = store.pendingVerifId || store.activeId;
    const ws = getData(targetId);
    if (!ws.email) return alert('Isi data pendaftaran di tab Daftar terlebih dahulu.');

    const kodeBaru = buatKodeVerifikasi();
    ws.kodeVerifikasi = kodeBaru;
    ws.terverifikasi = false;
    store.pendingVerifId = targetId;
    if (errEl) errEl.classList.add('hidden');
    saveData(true, false);

    try {
        await kirimEmailVerifikasiAsli({
            email: ws.email,
            namaUsaha: ws.namaUsaha || 'Usaha UMKM',
            kodeVerifikasi: kodeBaru
        });
        alert(`Kode verifikasi baru dikirim ke ${ws.email}.`);
    } catch {
        alert(`Kode verifikasi baru kamu: ${kodeBaru}`);
    }
}

async function loginPortalUmkm(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    const errEl = document.getElementById('umkm-login-error');
    const emailInput = (document.getElementById('umkm-login-email')?.value || '').trim().toLowerCase();
    const passInput = document.getElementById('umkm-login-password')?.value || '';

    let found = Object.entries(store.workspaces).find(([, ws]) => ws.email === emailInput);

    if (!found && dbFirestore) {
        try {
            const snap = await dbFirestore.collection('workspaces').where('email', '==', emailInput).limit(1).get();
            if (!snap.empty) {
                const docSnap = snap.docs[0];
                store.workspaces[docSnap.id] = {
                    ...buatUsahaKosong('', '', '', false),
                    ...docSnap.data()
                };
                found = [docSnap.id, store.workspaces[docSnap.id]];
            }
        } catch (err) {
            console.warn('Gagal cek akun di Firestore:', err);
        }
    }

    if (!found) {
        if (errEl) { errEl.innerText = 'Email belum terdaftar. Silakan daftar terlebih dahulu.'; errEl.classList.remove('hidden'); }
        return;
    }

    const [wsId, ws] = found;
    if (!ws.terverifikasi) {
        store.pendingVerifId = wsId;
        store.activeId = wsId;
        if (!ws.kodeVerifikasi) ws.kodeVerifikasi = buatKodeVerifikasi();
        modeGerbangAktif = 'verifikasi';
        saveData(true, false);
        if (errEl) { errEl.innerText = 'Akun belum diverifikasi. Masukkan kode verifikasi.'; errEl.classList.remove('hidden'); }
        return;
    }

    const inputHash = await hashPassword(passInput);
    if (inputHash === ws.passwordHash) {
        store.activeId = wsId;
        sessionStorage.setItem(AUTH_SESSION_KEY, wsId);
        if (errEl) errEl.classList.add('hidden');
        if (document.getElementById('umkm-login-password')) document.getElementById('umkm-login-password').value = '';
        mulaiListenerFirestore(wsId);
        perbaruiStatusGerbangUmkm();
        if (typeof renderAll === 'function') renderAll();
    } else if (errEl) {
        errEl.innerText = 'Email atau password tidak sesuai.';
        errEl.classList.remove('hidden');
    }
}

function kunciPortalUmkm() {
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    modeGerbangAktif = 'login';
    perbaruiStatusGerbangUmkm();
}

async function gantiPasswordUmkm() {
    if (!isPortalUmkmTerbuka()) return;
    const data = getData();

    const passLama = prompt('Masukkan password saat ini:');
    if (passLama === null) return;
    const hashLama = await hashPassword(passLama);
    if (hashLama !== data.passwordHash) {
        return alert('Password saat ini tidak sesuai.');
    }

    const passBaru = prompt('Masukkan password baru (minimal 6 karakter):');
    if (passBaru === null) return;
    if (passBaru.length < 6) {
        return alert('Password baru minimal 6 karakter.');
    }

    const konfirmasi = prompt('Ulangi password baru:');
    if (konfirmasi !== passBaru) {
        return alert('Konfirmasi password baru tidak cocok.');
    }

    data.passwordHash = await hashPassword(passBaru);
    saveData();
    alert('Password akun usaha berhasil diperbarui.');
}

function perbaruiStatusGerbangUmkm() {
    const gate = document.getElementById('umkm-auth-gate');
    const appShell = document.getElementById('umkm-protected-content');
    if (!gate || !appShell) return;

    const terbuka = isPortalUmkmTerbuka();
    gate.classList.toggle('hidden', terbuka);
    appShell.classList.toggle('hidden', !terbuka);

    const targetId = store.pendingVerifId || store.activeId;
    const wsVerif = getData(targetId);
    const emailEl = document.getElementById('verif-email-tujuan');
    if (emailEl) emailEl.innerText = wsVerif.email || '-';

    ['login', 'daftar', 'verifikasi'].forEach(m => {
        const btn = document.getElementById('tab-auth-' + m);
        const panel = document.getElementById('panel-auth-' + m);
        const aktif = m === modeGerbangAktif;
        if (btn) {
            btn.classList.toggle('bg-[#640a0a]', aktif);
            btn.classList.toggle('text-white', aktif);
            btn.classList.toggle('bg-[#F7E8EA]', !aktif);
            btn.classList.toggle('text-[#640a0a]', !aktif);
        }
        if (panel) panel.classList.toggle('hidden', !aktif);
    });
}

function saveData(broadcast = true, syncCloud = true) {
    localStorage.setItem(SHARED_KEY, JSON.stringify(store));
    if (syncCloud && dbFirestore) {
        sinkronkanWorkspaceKeCloud(store.activeId);
    }
    if (broadcast && kanalSinkron) {
        kanalSinkron.postMessage({ type: 'UPDATE_STORE' });
    }
    if (typeof renderAll === 'function') renderAll();
}

window.addEventListener('storage', (e) => {
    if (e.key === SHARED_KEY && e.newValue) {
        try {
            store = JSON.parse(e.newValue);
            if (typeof renderAll === 'function') renderAll();
        } catch {}
    }
});

if (kanalSinkron) {
    kanalSinkron.onmessage = () => {
        try {
            store = JSON.parse(localStorage.getItem(SHARED_KEY)) || store;
            if (typeof renderAll === 'function') renderAll();
        } catch {}
    };
}

function gantiWorkspace(id) {
    if (store.workspaces[id] && id === sessionStorage.getItem(AUTH_SESSION_KEY)) {
        store.activeId = id;
        mulaiListenerFirestore(id);
        saveData();
    }
}

function formatRupiah(num) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(num || 0);
}

function toggleMenuDrawer(forceState = null) {
    const drawer = document.getElementById('nav-drawer');
    const backdrop = document.getElementById('nav-drawer-backdrop');
    if (!drawer || !backdrop) return;

    const akanBuka = forceState !== null ? forceState : drawer.classList.contains('hidden');
    drawer.classList.toggle('hidden', !akanBuka);
    backdrop.classList.toggle('hidden', !akanBuka);
}

function switchTab(tab) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    const target = document.getElementById('tab-' + tab);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.classList.remove('bg-[#640a0a]', 'text-white', 'font-bold');
        btn.classList.add('text-[#6a3742]', 'font-semibold');
    });
    const active = document.getElementById('nav-' + tab);
    if (active) {
        active.classList.add('bg-[#640a0a]', 'text-white', 'font-bold');
        active.classList.remove('text-[#6a3742]', 'font-semibold');
    }

    const titles = {
        dashboard: 'Dashboard Ringkas',
        pesanan: 'Pesanan & Pembayaran',
        pengeluaran: 'Pengeluaran, Kas & Modal',
        bom: 'Bahan Baku, Resep & Stok',
        aset: 'Aset & Penyusutan',
        laporan: 'Laporan Keuangan'
    };
    const titleEl = document.getElementById('page-title');
    if (titleEl && titles[tab]) titleEl.innerText = titles[tab];
    toggleMenuDrawer(false);
}

function sw
