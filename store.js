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
    if (pass.length < 6 || pass !== konf) {
        if (errEl) { errEl.innerText = 'Password minimal 6 karakter dan harus sama.'; errEl.classList.remove('hidden'); }
        return;
    }

    if (errEl) errEl.classList.add('hidden');
    if (btnEl) { btnEl.disabled = true; btnEl.innerText = 'Mengirim kode...'; }

    try {
        const pwHash = await hashPassword(pass);
        const kodeBaru = buatKodeVerifikasi();

        await kirimEmailVerifikasiAsli({ email, namaUsaha: nama, kodeVerifikasi: kodeBaru });

        const existingEntry = Object.entries(store.workspaces).find(([, ws]) => ws.email === email);
        if (existingEntry) {
            const [existId, existWs] = existingEntry;
            if (existWs.terverifikasi) {
                if (errEl) { errEl.innerText = 'Email sudah terdaftar. Silakan login.'; errEl.classList.remove('hidden'); }
                return;
            }
            Object.assign(existWs, { namaUsaha: nama, passwordHash: pwHash, kodeVerifikasi: kodeBaru, terverifikasi: false });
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
        alert(`Kode verifikasi dikirim ke ${email}.`);
    } catch (err) {
        console.error('Detail error EmailJS:', err);
        const detail = err?.text || err?.message || JSON.stringify(err);
        if (errEl) {
            errEl.innerText = `Gagal kirim email (${err?.status || 'err'}): ${detail}`;
            errEl.classList.remove('hidden');
        }
    } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.innerText = 'Daftar & Kirim Kode Verifikasi'; }
    }
}
