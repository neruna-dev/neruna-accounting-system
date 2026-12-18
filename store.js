const SHARED_KEY = 'neruna_umkm_v2';
const AUTH_SESSION_KEY = 'neruna_active_session_v2';
const BUYER_SESSION_KEY = 'neruna_buyer_id_v2';
const kanalSinkron = ('BroadcastChannel' in window) ? new BroadcastChannel('neruna_sync_channel') : null;

const EMAILJS_PUBLIC_KEY = '0XrOwvz7BRHTKax-0';
const EMAILJS_SERVICE_ID = 'service_gqryds6';
const EMAILJS_TEMPLATE_ID = 'template_3ybqvle';

if (window.emailjs && EMAILJS_PUBLIC_KEY) {
    emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
}

if (typeof initFirebaseFirestore === 'function') {
    initFirebaseFirestore();
}

function getBuyerId() {
    let buyerId = sessionStorage.getItem(BUYER_SESSION_KEY);
    if (!buyerId) {
        buyerId = 'buyer_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
        sessionStorage.setItem(BUYER_SESSION_KEY, buyerId);
    }
    return buyerId;
}

function resetSesiPembeliBaru() {
    const baru = 'buyer_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
    sessionStorage.setItem(BUYER_SESSION_KEY, baru);
    notaAktifId = null;
    if (typeof renderAll === 'function') renderAll();
}

async function kirimEmailVerifikasiAsli({ email, namaUsaha, kodeVerifikasi }) {
    if (!window.emailjs) {
        throw new Error('SDK EmailJS belum termuat. Periksa koneksi internet dan tag script EmailJS.');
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

let store = JSON.parse(localStorage.getItem(SHARED_KEY)) || structuredClone(defaultSharedStore);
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
    ['login', 'daftar', 'verifikasi'].forEach(m => {
        const btn = document.getElementById('tab-auth-' + m);
        const panel = document.getElementById('panel-auth-' + m);
        if (btn) {
            const aktif = m === mode;
            btn.classList.toggle('bg-[#640a0a]', aktif);
            btn.classList.toggle('text-white', aktif);
            btn.classList.toggle('bg-[#F7E8EA]', !aktif);
            btn.classList.toggle('text-[#640a0a]', !aktif);
        }
        if (panel) panel.classList.toggle('hidden', m !== mode);
    });
    perbaruiStatusGerbangUmkm();
}

async function daftarAkunUmkm(e) {
    e.preventDefault();
    const errEl = document.getElementById('daftar-error');
    const btnEl = e.target.querySelector('button[type="submit"]');
    const nama = (document.getElementById('daftar-nama-usaha')?.value || '').trim();
    const email = (document.getElementById('daftar-email')?.value || '').trim().toLowerCase();
    const pass = document.getElementById('daftar-password')?.value || '';
    const konf = document.getElementById('daftar-konfirmasi')?.value || '';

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

    if (errEl) errEl.classList.add('hidden');
    if (btnEl) { btnEl.disabled = true; btnEl.innerText = 'Mengirim kode ke email...'; }

    try {
        const pwHash = await hashPassword(pass);
        const kodeBaru = buatKodeVerifikasi();

        await kirimEmailVerifikasiAsli({
            email,
            namaUsaha: nama,
            kodeVerifikasi: kodeBaru
        });

        const existingEntry = Object.entries(store.workspaces).find(([, ws]) => ws.email === email);
        if (existingEntry) {
            const [existId, existWs] = existingEntry;
            if (existWs.terverifikasi) {
                if (errEl) { errEl.innerText = 'Email sudah terdaftar dan terverifikasi. Silakan login.'; errEl.classList.remove('hidden'); }
                return;
            }
            existWs.namaUsaha = nama;
            existWs.passwordHash = pwHash;
            existWs.kodeVerifikasi = kodeBaru;
            existWs.terverifikasi = false;
            store.activeId = existId;
            store.pendingVerifId = existId;
        } else {
            const id = 'usaha_' + Date.now();
            store.workspaces[id] = buatUsahaKosong(nama, email, pwHash, false);
            store.workspaces[id].kodeVerifikasi = kodeBaru;
            store.activeId = id;
            store.pendingVerifId = id;
        }

        modeGerbangAktif = 'verifikasi';
        saveData();
        alert(`Kode verifikasi 6 digit telah dikirim ke ${email}. Silakan cek kotak masuk atau folder Spam.`);
    } catch (err) {
        if (errEl) {
            errEl.innerText = 'Gagal mengirim email verifikasi: ' + (err?.message || 'Cek konfigurasi EmailJS.');
            errEl.classList.remove('hidden');
        }
    } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.innerText = 'Daftar & Kirim Kode Verifikasi'; }
    }
}

function verifikasiKodeEmail(e) {
    e.preventDefault();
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
        if (errEl) errEl.classList.add('hidden');
        if (document.getElementById('verif-kode-input')) document.getElementById('verif-kode-input').value = '';
        if (document.getElementById('umkm-login-email')) document.getElementById('umkm-login-email').value = ws.email;
        modeGerbangAktif = 'login';
        saveData();
        alert('Verifikasi email berhasil! Sekarang silakan login.');
    } else if (errEl) {
        errEl.innerText = 'Kode verifikasi salah. Periksa kembali kode 6 digit di email kamu.';
        errEl.classList.remove('hidden');
    }
}

async function kirimUlangKodeVerifikasi() {
    const errEl = document.getElementById('verif-error');
    const targetId = store.pendingVerifId || store.activeId;
    const ws = getData(targetId);
    if (!ws.email) return alert('Isi data pendaftaran di tab Daftar terlebih dahulu.');

    try {
        const kodeBaru = buatKodeVerifikasi();
        await kirimEmailVerifikasiAsli({
            email: ws.email,
            namaUsaha: ws.namaUsaha || 'Usaha UMKM',
            kodeVerifikasi: kodeBaru
        });
        ws.kodeVerifikasi = kodeBaru;
        ws.terverifikasi = false;
        store.pendingVerifId = targetId;
        if (errEl) errEl.classList.add('hidden');
        saveData();
        alert(`Kode verifikasi baru telah dikirim ulang ke ${ws.email}.`);
    } catch (err) {
        if (errEl) {
            errEl.innerText = 'Gagal kirim ulang kode: ' + (err?.message || 'Cek koneksi atau EmailJS.');
            errEl.classList.remove('hidden');
        }
    }
}

async function loginPortalUmkm(e) {
    if (e) e.preventDefault();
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
        saveData();
        if (errEl) { errEl.innerText = 'Akun belum diverifikasi. Silakan masukkan kode verifikasi dari email.'; errEl.classList.remove('hidden'); }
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
        if (btn) {
            const aktif = m === modeGerbangAktif;
            btn.classList.toggle('bg-[#640a0a]', aktif);
            btn.classList.toggle('text-white', aktif);
            btn.classList.toggle('bg-[#F7E8EA]', !aktif);
            btn.classList.toggle('text-[#640a0a]', !aktif);
        }
        if (panel) panel.classList.toggle('hidden', m !== modeGerbangAktif);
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
        store = JSON.parse(e.newValue);
        if (typeof renderAll === 'function') renderAll();
    }
});

if (kanalSinkron) {
    kanalSinkron.onmessage = () => {
        store = JSON.parse(localStorage.getItem(SHARED_KEY)) || store;
        if (typeof renderAll === 'function') renderAll();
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

function switchLaporanSub(subId) {
    document.querySelectorAll('.sublap-panel').forEach(el => el.classList.add('hidden'));
    const panel = document.getElementById('sublap-' + subId);
    if (panel) panel.classList.remove('hidden');

    document.querySelectorAll('.sublap-btn').forEach(btn => {
        btn.classList.remove('bg-[#640a0a]', 'text-white');
        btn.classList.add('bg-white', 'border', 'border-[#640a0a]/20', 'text-[#6a3742]');
    });
    const active = document.getElementById('subbtn-' + subId);
    if (active) {
        active.classList.remove('bg-white', 'border', 'border-[#640a0a]/20', 'text-[#6a3742]');
        active.classList.add('bg-[#640a0a]', 'text-white');
    }
}

function simpanNamaUsaha(inputId = 'nama-usaha') {
    const data = getData();
    const el = document.getElementById(inputId);
    if (el) {
        data.namaUsaha = el.value.trim();
        if (!data.infoBayar.bankAtasNama) data.infoBayar.bankAtasNama = data.namaUsaha;
        saveData();
    }
}

function simpanInfoPembayaran(e) {
    if (e) e.preventDefault();
    const data = getData();
    data.infoBayar.bankNama = (document.getElementById('bayar-bank-nama')?.value || 'BCA').trim();
    data.infoBayar.bankNoRek = (document.getElementById('bayar-bank-rek')?.value || '').trim();
    data.infoBayar.bankAtasNama = (document.getElementById('bayar-bank-an')?.value || data.namaUsaha || 'NERUNA').trim();
    data.infoBayar.qrisLabel = (document.getElementById('bayar-qris-label')?.value || 'QRIS NERUNA').trim();
    saveData();
    alert('Info rekening & QRIS berhasil disimpan.');
}

function prosesFotoQris(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const maxW = 480;
            const scale = Math.min(1, maxW / img.width);
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const data = getData();
            data.infoBayar.qrisGambar = canvas.toDataURL('image/jpeg', 0.82);
            saveData();
        };
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
}

function catatModalAwal() {
    const nominal = Number(prompt('Masukkan nominal setoran modal (Rp):') || 0);
    if (nominal <= 0) return;
    const metode = prompt('Metode setoran (ketik "Bank" untuk transfer/QRIS, atau biarkan kosong untuk Kas Tunai):', 'Kas (Tunai)');
    const data = getData();
    data.transaksi.unshift({
        id: Date.now(),
        tanggal: new Date().toISOString().split('T')[0],
        jenis: 'modal',
        metode: (metode || '').toLowerCase().includes('bank') ? 'Bank / Transfer / QRIS' : 'Kas (Tunai)',
        akun: 'Modal Pemilik',
        keterangan: 'Setoran Modal Usaha',
        nominal,
        hppTotal: 0
    });
    saveData();
}

function tambahPengeluaranAkun(e) {
    e.preventDefault();
    const data = getData();
    const tanggal = document.getElementById('pengeluaran-tanggal')?.value || new Date().toISOString().split('T')[0];
    const akun = document.getElementById('pengeluaran-akun')?.value || 'Beban Operasional';
    const metode = document.getElementById('pengeluaran-metode')?.value || 'Kas (Tunai)';
    const nominal = Number(document.getElementById('pengeluaran-nominal')?.value) || 0;
    const keterangan = (document.getElementById('pengeluaran-ket')?.value || '').trim() || akun;

    if (nominal <= 0) return alert('Nominal pengeluaran harus lebih dari 0.');

    let jenis = 'beban';
    if (akun === 'Persediaan Bahan Baku') jenis = 'pembelian_bahan';
    else if (akun === 'Prive Pemilik') jenis = 'prive';

    data.transaksi.unshift({
        id: Date.now(),
        tanggal,
        jenis,
        metode,
        akun,
        keterangan,
        nominal,
        hppTotal: 0
    });

    if (document.getElementById('pengeluaran-nominal')) document.getElementById('pengeluaran-nominal').value = 0;
    if (document.getElementById('pengeluaran-ket')) document.getElementById('pengeluaran-ket').value = '';
    saveData();
}

function exportData() {
    const data = getData();
    const slug = (data.namaUsaha || 'neruna-usaha').toLowerCase().replace(/\s+/g, '-');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-neruna.json`;
    a.click();
    URL.revokeObjectURL(url);
}

function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            if (parsed && Array.isArray(parsed.transaksi)) {
                const current = getData();
                store.workspaces[store.activeId] = {
                    namaUsaha: parsed.namaUsaha || current.namaUsaha || '',
                    email: current.email,
                    passwordHash: current.passwordHash,
                    terverifikasi: current.terverifikasi,
                    kodeVerifikasi: '',
                    infoBayar: parsed.infoBayar || current.infoBayar,
                    bahan: Array.isArray(parsed.bahan) ? parsed.bahan : [],
                    produk: Array.isArray(parsed.produk) ? parsed.produk : [],
                    aset: Array.isArray(parsed.aset) ? parsed.aset : [],
                    pesanan: Array.isArray(parsed.pesanan) ? parsed.pesanan : [],
                    transaksi: parsed.transaksi,
                    keranjang: []
                };
                saveData();
            }
        } catch {
            alert('Berkas cadangan tidak sesuai format.');
        }
    };
    reader.readAsText(file);
    e.target.value = '';
}

function resetWorkspaceAktif() {
    const data = getData();
    const nama = data.namaUsaha || '';
    const email = data.email;
    const passwordHash = data.passwordHash;
    const terverifikasi = data.terverifikasi;
    const infoBayar = structuredClone(data.infoBayar);
    if (!confirm('Kosongkan seluruh data transaksi, stok, dan menu pada ruang usaha ini? (Akun & login tetap dipertahankan)')) return;
    store.workspaces[store.activeId] = buatUsahaKosong(nama, email, passwordHash, terverifikasi);
    store.workspaces[store.activeId].infoBayar = infoBayar;
    saveData();
}

getBuyerId();
mulaiListenerFirestore(store.activeId);
