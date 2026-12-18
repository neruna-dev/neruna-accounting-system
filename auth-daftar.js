(function () {
  const FIREBASE_API_KEY = 'AIzaSyDWyl8YKQPycjmjRlk95I40Y1bHL4hdLkQ'; //[cite: 16]
  const AUTH_SESSION_KEY = typeof AUTH_SESSION_KEY !== 'undefined' ? window.AUTH_SESSION_KEY : 'neruna_active_session_v2';

  function setTab(mode) {
    window.modeGerbangAktif = mode;
    ['login', 'daftar', 'verifikasi'].forEach((m) => {
      const btn = document.getElementById('tab-auth-' + m);
      const panel = document.getElementById('panel-auth-' + m);
      if (btn) {
        const aktif = m === mode;
        btn.className = aktif
          ? 'py-2 rounded-full text-xs font-bold bg-[#640a0a] text-white cursor-pointer'
          : 'py-2 rounded-full text-xs font-bold bg-[#F7E8EA] text-[#640a0a] cursor-pointer';
      }
      if (panel) {
        panel.classList.toggle('hidden', m !== mode);
      }
    });
  }

  async function firebasePost(url, body) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `HTTP ${res.status}`);
    }
    return data;
  }

  async function handleDaftar(e) {
    if (e) e.preventDefault();
    const errEl = document.getElementById('daftar-error');
    const form = document.getElementById('panel-auth-daftar');
    const btn = form ? form.querySelector('button[type="submit"]') : null;

    const nama = (document.getElementById('daftar-nama-usaha')?.value || '').trim();
    const email = (document.getElementById('daftar-email')?.value || '').trim().toLowerCase();
    const pass = document.getElementById('daftar-password')?.value || '';
    const konf = document.getElementById('daftar-konfirmasi')?.value || '';

    if (errEl) errEl.classList.add('hidden');

    if (!nama || !email) {
      if (errEl) { errEl.innerText = 'Nama usaha dan email wajib diisi.'; errEl.classList.remove('hidden'); }
      return;
    }
    if (pass.length < 6 || pass !== konf) {
      if (errEl) { errEl.innerText = 'Password minimal 6 karakter dan harus sama.'; errEl.classList.remove('hidden'); }
      return;
    }

    if (btn) { btn.disabled = true; btn.innerText = 'Mendaftarkan...'; }

    try {
      const signUp = await firebasePost(
        `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE_API_KEY}`,
        { email, password: pass, returnSecureToken: true }
      );

      await firebasePost(
        `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${FIREBASE_API_KEY}`,
        { requestType: 'VERIFY_EMAIL', idToken: signUp.idToken }
      );

      if (typeof store !== 'undefined' && typeof buatUsahaKosong === 'function') {
        const wsId = signUp.localId || ('usaha_' + Date.now());
        store.workspaces[wsId] = buatUsahaKosong(nama, email, wsId, false);
        store.activeId = wsId;
        store.pendingEmail = email;
        store.pendingNama = nama;
        store.pendingIdToken = signUp.idToken;
        if (typeof saveData === 'function') saveData(false);
      }

      const emailTujuan = document.getElementById('verif-email-tujuan');
      if (emailTujuan) emailTujuan.innerText = email;
      setTab('verifikasi');
      alert(`Akun berhasil dibuat! Link verifikasi dikirim ke ${email}. Cek Inbox/Spam lalu login.`);
    } catch (err) {
      const raw = String(err?.message || 'Gagal daftar.');
      let msg = raw;
      if (raw.includes('EMAIL_EXISTS')) msg = 'Email sudah terdaftar. Silakan pindah ke tab Login.';
      else if (raw.includes('OPERATION_NOT_ALLOWED')) msg = 'Aktifkan Email/Password di Firebase Console -> Authentication -> Sign-in method.';
      else if (raw.includes('WEAK_PASSWORD')) msg = 'Password minimal 6 karakter.';

      if (errEl) { errEl.innerText = msg; errEl.classList.remove('hidden'); }
    } finally {
      if (btn) { btn.disabled = false; btn.innerText = 'Daftar & Kirim Kode Verifikasi'; }
    }
  }

  async function handleLogin(e) {
    if (e) e.preventDefault();
    const errEl = document.getElementById('umkm-login-error');
    const form = document.getElementById('panel-auth-login');
    const btn = form ? form.querySelector('button[type="submit"]') : null;

    const email = (document.getElementById('umkm-login-email')?.value || '').trim().toLowerCase();
    const password = document.getElementById('umkm-login-password')?.value || '';

    if (errEl) errEl.classList.add('hidden');
    if (btn) { btn.disabled = true; btn.innerText = 'Masuk...'; }

    try {
      const signIn = await firebasePost(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${FIREBASE_API_KEY}`,
        { email, password, returnSecureToken: true }
      );
      const lookup = await firebasePost(
        `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_API_KEY}`,
        { idToken: signIn.idToken }
      );
      const user = lookup?.users?.[0];
      if (!user?.emailVerified) {
        if (typeof store !== 'undefined') {
          store.pendingEmail = email;
          store.pendingIdToken = signIn.idToken;
        }
        const emailTujuan = document.getElementById('verif-email-tujuan');
        if (emailTujuan) emailTujuan.innerText = email;
        setTab('verifikasi');
        if (errEl) {
          errEl.innerText = 'Email belum diverifikasi. Klik link verifikasi di Inbox/Spam lalu login lagi.';
          errEl.classList.remove('hidden');
        }
        return;
      }

      if (typeof store !== 'undefined' && typeof buatUsahaKosong === 'function') {
        const wsId = user.localId || ('usaha_' + Date.now());
        const prev = store.workspaces[wsId] || store.workspaces[store.activeId] || buatUsahaKosong('', email, wsId, true);
        store.workspaces[wsId] = {
          ...prev,
          uid: wsId,
          email,
          namaUsaha: prev.namaUsaha || store.pendingNama || 'NERUNA',
          terverifikasi: true
        };
        store.activeId = wsId;
        sessionStorage.setItem(AUTH_SESSION_KEY, wsId);
        if (typeof saveData === 'function') saveData(true);
      }

      document.getElementById('umkm-auth-gate')?.classList.add('hidden');
      document.getElementById('umkm-protected-content')?.classList.remove('hidden');
      if (typeof renderAll === 'function') renderAll();
    } catch (err) {
      const raw = String(err?.message || 'Login gagal.');
      const msg = (raw.includes('INVALID_LOGIN_CREDENTIALS') || raw.includes('EMAIL_NOT_FOUND') || raw.includes('INVALID_PASSWORD'))
        ? 'Email atau password salah.'
        : raw;
      if (errEl) { errEl.innerText = msg; errEl.classList.remove('hidden'); }
    } finally {
      if (btn) { btn.disabled = false; btn.innerText = 'Masuk ke Portal'; }
    }
  }

  window.setModeGerbang = setTab;
  window.daftarAkunUmkm = handleDaftar;
  window.loginPortalUmkm = handleLogin;

  document.addEventListener('DOMContentLoaded', () => {
    const gate = document.getElementById('umkm-auth-gate');
    if (gate) {
      gate.style.position = 'relative';
      gate.style.zIndex = '50';
      gate.style.pointerEvents = 'auto';
    }

    document.getElementById('tab-auth-login')?.addEventListener('click', () => setTab('login'));
    document.getElementById('tab-auth-daftar')?.addEventListener('click', () => setTab('daftar'));
    document.getElementById('tab-auth-verifikasi')?.addEventListener('click', () => setTab('verifikasi'));

    const formDaftar = document.getElementById('panel-auth-daftar');
    if (formDaftar) {
      formDaftar.noValidate = true;
      formDaftar.addEventListener('submit', handleDaftar);
      formDaftar.querySelector('button[type="submit"]')?.addEventListener('click', (ev) => {
        ev.preventDefault();
        handleDaftar(ev);
      });
    }

    const formLogin = document.getElementById('panel-auth-login');
    if (formLogin) {
      formLogin.noValidate = true;
      formLogin.addEventListener('submit', handleLogin);
    }
  });
})();
