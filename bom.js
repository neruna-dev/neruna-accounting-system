let draftResep = [];
let draftFotoProduk = '';
let modalEditProdId = null;
let modalEditFotoData = '';

function kompresGambarDataUrl(file, maxW, quality, callback) {
    const reader = new FileReader();
    reader.onload = () => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const scale = Math.min(1, maxW / img.width);
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            callback(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = reader.result;
    };
    reader.readAsDataURL(file);
}

function prosesFotoProduk(e) {
    const file = e.target.files[0];
    if (!file) {
        draftFotoProduk = '';
        return;
    }
    kompresGambarDataUrl(file, 420, 0.78, (dataUrl) => {
        draftFotoProduk = dataUrl;
    });
}

function prosesFotoEditProduk(e) {
    const file = e.target.files[0];
    if (!file) return;
    kompresGambarDataUrl(file, 420, 0.78, (dataUrl) => {
        modalEditFotoData = dataUrl;
        const prev = document.getElementById('edit-prod-foto-preview');
        if (prev) {
            prev.src = dataUrl;
            prev.classList.remove('hidden');
        }
    });
}

function tambahBahanBaku(e) {
    e.preventDefault();
    const data = getData();
    const nama = document.getElementById('bahan-nama').value.trim();
    const satuan = document.getElementById('bahan-satuan').value.trim() || 'unit';
    const stok = Number(document.getElementById('bahan-stok').value) || 0;
    const harga = Number(document.getElementById('bahan-harga').value) || 0;

    const existing = data.bahan.find(b => b.nama.toLowerCase() === nama.toLowerCase());
    if (existing) {
        const nilaiLama = existing.stok * existing.hargaSatuan;
        const stokBaru = existing.stok + stok;
        existing.hargaSatuan = stokBaru > 0 ? Math.round((nilaiLama + (stok * harga)) / stokBaru) : harga;
        existing.stok = stokBaru;
        existing.satuan = satuan;
    } else {
        data.bahan.push({ id: Date.now(), nama, satuan, stok, hargaSatuan: harga });
    }

    if (stok > 0 && harga > 0) {
        data.transaksi.unshift({
            id: Date.now() + 1,
            tanggal: new Date().toISOString().split('T')[0],
            jenis: 'pembelian_bahan',
            metode: 'Kas (Tunai)',
            akun: 'Persediaan Bahan Baku',
            keterangan: `Stok/Pembelian bahan: ${nama} (${stok} ${satuan})`,
            nominal: Math.round(stok * harga),
            hppTotal: 0
        });
    }

    e.target.reset();
    document.getElementById('bahan-satuan').value = 'gram';
    saveData();
}

function editBahanBaku(bahanId) {
    const data = getData();
    const b = data.bahan.find(x => x.id === bahanId);
    if (!b) return;

    const namaBaru = prompt('Nama bahan/kemasan:', b.nama);
    if (namaBaru === null || !namaBaru.trim()) return;

    const satuanBaru = prompt('Satuan (misal: gram, ml, pcs):', b.satuan || 'unit');
    if (satuanBaru === null || !satuanBaru.trim()) return;

    const stokInput = prompt('Jumlah stok:', b.stok);
    if (stokInput === null) return;
    const stokBaru = Number(stokInput);
    if (Number.isNaN(stokBaru) || stokBaru < 0) return;

    const hargaInput = prompt('Harga per satuan (Rp):', b.hargaSatuan);
    if (hargaInput === null) return;
    const hargaBaru = Number(hargaInput);
    if (Number.isNaN(hargaBaru) || hargaBaru < 0) return;

    b.nama = namaBaru.trim();
    b.satuan = satuanBaru.trim();
    b.stok = stokBaru;
    b.hargaSatuan = hargaBaru;
    saveData();
}

function hapusBahanBaku(bahanId) {
    const data = getData();
    const b = data.bahan.find(x => x.id === bahanId);
    if (!b) return;
    if (!confirm(`Hapus bahan "${b.nama}"?`)) return;
    data.bahan = data.bahan.filter(x => x.id !== bahanId);
    saveData();
}

function tambahBarisResep() {
    const data = getData();
    const bahanId = Number(document.getElementById('bom-pilih-bahan').value);
    const qty = Number(document.getElementById('bom-qty-bahan').value) || 0;
    const b = data.bahan.find(x => x.id === bahanId);
    if (!b || qty <= 0) return;

    draftResep.push({ bahanId: b.id, nama: b.nama, satuan: b.satuan, qty });
    renderDraftResep();
}

function renderDraftResep() {
    const data = getData();
    const wrap = document.getElementById('bom-draft-list');
    if (!wrap) return;
    wrap.innerHTML = '';

    let biayaBahanUnit = 0;
    draftResep.forEach((item, idx) => {
        const b = data.bahan.find(x => x.id === item.bahanId);
        const biayaItem = b ? Math.round(b.hargaSatuan * item.qty) : 0;
        biayaBahanUnit += biayaItem;
        wrap.innerHTML += `
            <div class="flex justify-between items-center bg-white px-3 py-1 rounded-lg border border-[#640a0a]/15">
                <span>${item.nama} — ${item.qty} ${item.satuan} (${formatRupiah(biayaItem)})</span>
                <button type="button" onclick="hapusBarisResep(${idx})" class="text-rose-700 font-bold">Hapus</button>
            </div>
        `;
    });

    const extra = Number(document.getElementById('bom-prod-extra')?.value) || 0;
    const estEl = document.getElementById('bom-estimasi-hpp');
    if (estEl) estEl.innerText = formatRupiah(biayaBahanUnit + extra);
}

function hapusBarisResep(idx) {
    draftResep.splice(idx, 1);
    renderDraftResep();
}

function simpanProdukBOM() {
    const data = getData();
    const nama = document.getElementById('bom-prod-nama').value.trim();
    const hargaJual = Number(document.getElementById('bom-prod-jual').value) || 0;
    const badge = document.getElementById('bom-prod-badge')?.value || '';
    const extra = Number(document.getElementById('bom-prod-extra')?.value) || 0;
    const deskripsi = document.getElementById('bom-prod-desc')?.value.trim() || '';
    if (!nama) return alert('Isi nama menu / produk terlebih dahulu.');

    let biayaBahan = 0;
    draftResep.forEach(item => {
        const b = data.bahan.find(x => x.id === item.bahanId);
        if (b) biayaBahan += b.hargaSatuan * item.qty;
    });

    const hppUnit = Math.round(biayaBahan + extra);
    data.produk.push({
        id: Date.now(),
        nama,
        badge,
        deskripsi,
        foto: draftFotoProduk,
        hppUnit,
        hargaJual,
        stok: 0,
        resep: structuredClone(draftResep)
    });

    draftResep = [];
    draftFotoProduk = '';
    document.getElementById('bom-prod-nama').value = '';
    document.getElementById('bom-prod-jual').value = 0;
    if (document.getElementById('bom-prod-extra')) document.getElementById('bom-prod-extra').value = 0;
    if (document.getElementById('bom-prod-desc')) document.getElementById('bom-prod-desc').value = '';
    if (document.getElementById('bom-prod-foto')) document.getElementById('bom-prod-foto').value = '';
    renderDraftResep();
    saveData();
}

function editProdukKatalog(prodId) {
    const data = getData();
    const prod = data.produk.find(p => p.id === prodId);
    if (!prod) return;

    modalEditProdId = prodId;
    modalEditFotoData = prod.foto || '';

    const modal = document.getElementById('modal-edit-produk');
    if (!modal) {
        const namaBaru = prompt('Nama menu:', prod.nama);
        if (namaBaru === null || !namaBaru.trim()) return;
        const hargaBaru = Number(prompt('Harga jual per unit (Rp):', prod.hargaJual) ?? prod.hargaJual);
        const hppBaru = Number(prompt('HPP / biaya modal per unit (Rp):', prod.hppUnit || 0) ?? (prod.hppUnit || 0));
        const stokBaru = Number(prompt('Jumlah stok menu:', prod.stok || 0) ?? (prod.stok || 0));
        const badgeBaru = prompt('Badge:', prod.badge || '') ?? prod.badge;
        const descBaru = prompt('Deskripsi:', prod.deskripsi || '') ?? prod.deskripsi;

        prod.nama = namaBaru.trim();
        prod.hargaJual = Math.max(0, hargaBaru);
        prod.hppUnit = Math.max(0, hppBaru);
        prod.stok = Math.max(0, stokBaru);
        prod.badge = (badgeBaru || '').trim();
        prod.deskripsi = (descBaru || '').trim();
        saveData();
        return;
    }

    document.getElementById('edit-prod-nama').value = prod.nama || '';
    document.getElementById('edit-prod-harga').value = prod.hargaJual || 0;
    document.getElementById('edit-prod-hpp').value = prod.hppUnit || 0;
    document.getElementById('edit-prod-stok').value = prod.stok ?? 0;
    document.getElementById('edit-prod-badge').value = prod.badge || '';
    document.getElementById('edit-prod-desc').value = prod.deskripsi || '';
    const fileInput = document.getElementById('edit-prod-foto');
    if (fileInput) fileInput.value = '';

    const prev = document.getElementById('edit-prod-foto-preview');
    if (prev) {
        if (modalEditFotoData) {
            prev.src = modalEditFotoData;
            prev.classList.remove('hidden');
        } else {
            prev.src = '';
            prev.classList.add('hidden');
        }
    }

    modal.classList.remove('hidden');
}

function tutupModalEditProduk() {
    modalEditProdId = null;
    modalEditFotoData = '';
    const modal = document.getElementById('modal-edit-produk');
    if (modal) modal.classList.add('hidden');
}

function simpanEditProdukModal(e) {
    if (e) e.preventDefault();
    if (modalEditProdId === null) return;
    const data = getData();
    const prod = data.produk.find(p => p.id === modalEditProdId);
    if (!prod) return tutupModalEditProduk();

    const namaBaru = (document.getElementById('edit-prod-nama')?.value || '').trim();
    if (!namaBaru) return alert('Nama menu wajib diisi.');

    prod.nama = namaBaru;
    prod.hargaJual = Math.max(0, Number(document.getElementById('edit-prod-harga')?.value) || 0);
    prod.hppUnit = Math.max(0, Number(document.getElementById('edit-prod-hpp')?.value) || 0);
    prod.stok = Math.max(0, Number(document.getElementById('edit-prod-stok')?.value) || 0);
    prod.badge = (document.getElementById('edit-prod-badge')?.value || '').trim();
    prod.deskripsi = (document.getElementById('edit-prod-desc')?.value || '').trim();
    prod.foto = modalEditFotoData || '';

    data.keranjang = (data.keranjang || []).map(k => {
        if (k.prodId === prod.id) {
            return { ...k, nama: prod.nama, hargaJual: prod.hargaJual };
        }
        return k;
    });

    tutupModalEditProduk();
    saveData();
}

function hapusProdukKatalog(prodId) {
    const data = getData();
    const prod = data.produk.find(p => p.id === prodId);
    if (!prod) return;
    if (!confirm(`Hapus menu "${prod.nama}" dari katalog?`)) return;

    data.produk = data.produk.filter(p => p.id !== prodId);
    data.keranjang = data.keranjang.filter(k => k.prodId !== prodId);
    saveData();
}

function produksiDariBahan(prodId) {
    const qtyProduksi = Number(prompt('Jumlah unit menu yang ditambahkan / diproduksi:') || 0);
    if (qtyProduksi <= 0) return;

    const data = getData();
    const prod = data.produk.find(p => p.id === prodId);
    if (!prod) return;

    let totalNilaiBahanTerpakai = 0;
    const resepList = prod.resep || [];
    const bahanCukup = resepList.length > 0 && resepList.every(r => {
        const b = data.bahan.find(x => x.id === r.bahanId);
        return b && b.stok >= (r.qty * qtyProduksi);
    });

    if (bahanCukup) {
        resepList.forEach(r => {
            const b = data.bahan.find(x => x.id === r.bahanId);
            const butuh = r.qty * qtyProduksi;
            totalNilaiBahanTerpakai += Math.round(b.hargaSatuan * butuh);
            b.stok = Number((b.stok - butuh).toFixed(4));
        });
    } else {
        totalNilaiBahanTerpakai = Math.round((prod.hppUnit || 0) * qtyProduksi);
    }

    const stokLama = prod.stok || 0;
    const nilaiLama = stokLama * (prod.hppUnit || 0);
    const stokBaru = stokLama + qtyProduksi;
    if (totalNilaiBahanTerpakai > 0) {
        prod.hppUnit = stokBaru > 0 ? Math.round((nilaiLama + totalNilaiBahanTerpakai) / stokBaru) : prod.hppUnit;
    }
    prod.stok = stokBaru;

    saveData();
}

function tambahAset(e) {
    e.preventDefault();
    const data = getData();
    const nama = document.getElementById('aset-nama').value.trim();
    const nilai = Number(document.getElementById('aset-nilai').value) || 0;
    const umurBulan = Math.max(1, Number(document.getElementById('aset-umur').value) || 12);
    const bulanJalan = Math.max(1, Number(document.getElementById('aset-bulan').value) || 1);

    data.aset.push({ id: Date.now(), nama, nilai, umurBulan, bulanJalan });
    e.target.reset();
    document.getElementById('aset-umur').value = 12;
    document.getElementById('aset-bulan').value = 1;
    saveData();
}

function editAset(asetId) {
    const data = getData();
    const a = data.aset.find(x => x.id === asetId);
    if (!a) return;

    const namaBaru = prompt('Nama aset:', a.nama);
    if (namaBaru === null || !namaBaru.trim()) return;

    const nilaiInput = prompt('Harga beli aset (Rp):', a.nilai);
    if (nilaiInput === null) return;
    const nilaiBaru = Number(nilaiInput);
    if (Number.isNaN(nilaiBaru) || nilaiBaru < 0) return;

    const umurInput = prompt('Umur manfaat (bulan):', a.umurBulan);
    if (umurInput === null) return;
    const umurBaru = Math.max(1, Number(umurInput) || 12);

    const jalanInput = prompt('Sudah berjalan berapa bulan:', a.bulanJalan);
    if (jalanInput === null) return;
    const jalanBaru = Math.max(1, Number(jalanInput) || 1);

    a.nama = namaBaru.trim();
    a.nilai = nilaiBaru;
    a.umurBulan = umurBaru;
    a.bulanJalan = jalanBaru;
    saveData();
}

function hapusAset(asetId) {
    const data = getData();
    if (!confirm('Hapus data aset ini?')) return;
    data.aset = data.aset.filter(x => x.id !== asetId);
    saveData();
}

function editTransaksiJurnal(trxId) {
    const data = getData();
    const t = data.transaksi.find(x => x.id === trxId);
    if (!t) return;

    const ketBaru = prompt('Keterangan transaksi:', t.keterangan || '');
    if (ketBaru === null) return;

    const nomInput = prompt('Nominal (Rp):', t.nominal || 0);
    if (nomInput === null) return;
    const nomBaru = Number(nomInput);
    if (Number.isNaN(nomBaru) || nomBaru < 0) return;

    const hppInput = prompt('HPP terkait transaksi (Rp, isi 0 jika bukan penjualan):', t.hppTotal || 0);
    if (hppInput === null) return;
    const hppBaru = Number(hppInput);
    if (Number.isNaN(hppBaru) || hppBaru < 0) return;

    t.keterangan = ketBaru.trim();
    t.nominal = nomBaru;
    t.hppTotal = hppBaru;
    saveData();
}

function hapusTransaksiJurnal(trxId) {
    const data = getData();
    if (!confirm('Hapus catatan transaksi ini?')) return;
    data.transaksi = data.transaksi.filter(x => x.id !== trxId);
    saveData();
}

function toggleOngkirOrder() {
    const layanan = document.getElementById('order-layanan')?.value;
    const wrap = document.getElementById('wrap-ongkir');
    if (wrap) wrap.classList.toggle('hidden', layanan !== 'Pesan Antar');
    if (layanan !== 'Pesan Antar' && document.getElementById('order-ongkir')) {
        document.getElementById('order-ongkir').value = 0;
    }
    if (typeof renderAll === 'function') renderAll();
}

function toggleInfoBayarOrder() {
    const metode = document.getElementById('order-metode')?.value || 'Cash (Tunai)';
    const boxQris = document.getElementById('box-bayar-qris');
    const boxTf = document.getElementById('box-bayar-tf');
    const boxCash = document.getElementById('box-bayar-cash');

    if (boxQris) boxQris.classList.toggle('hidden', metode !== 'QRIS');
    if (boxTf) boxTf.classList.toggle('hidden', metode !== 'Transfer Bank');
    if (boxCash) boxCash.classList.toggle('hidden', metode !== 'Cash (Tunai)');
}

function ubahQtyKeranjang(prodId, delta) {
    const data = getData();
    const prod = getKatalogPublik(data).find(p => p.id === prodId);
    if (!prod) return;

    const idx = data.keranjang.findIndex(k => k.prodId === prodId);
    if (idx === -1 && delta > 0) {
        data.keranjang.push({ prodId: prod.id, nama: prod.nama, hargaJual: prod.hargaJual, qty: 1, note: '' });
    } else if (idx !== -1) {
        data.keranjang[idx].qty += delta;
        if (data.keranjang[idx].qty <= 0) {
            data.keranjang.splice(idx, 1);
        }
    }
    saveData(true, false);
}

function ubahCatatanItem(prodId, teks) {
    const data = getData();
    const item = data.keranjang.find(k => k.prodId === prodId);
    if (item) {
        item.note = teks;
        saveData(true, false);
    }
}

async function checkoutPesanan() {
    const data = getData();
    if (!data.keranjang || data.keranjang.length === 0) return alert('Pilih minimal 1 menu dulu.');

    const pelanggan = document.getElementById('order-pelanggan')?.value.trim() || 'Pelanggan';
    const layanan = document.getElementById('order-layanan')?.value || 'Ambil Sendiri';
    const ongkir = layanan === 'Pesan Antar' ? (Number(document.getElementById('order-ongkir')?.value) || 0) : 0;
    const catatanUmum = document.getElementById('order-catatan-umum')?.value.trim() || '';
    const metode = document.getElementById('order-metode')?.value || 'Cash (Tunai)';
    const refBayar = (document.getElementById('order-ref-bayar')?.value || '').trim();

    const subtotal = data.keranjang.reduce((acc, i) => acc + (i.hargaJual * i.qty), 0);
    const total = subtotal + ongkir;
    const kodeOrder = 'NRN-' + String(Date.now()).slice(-6);

    const pesananBaru = {
        id: Date.now(),
        kodeOrder,
        tanggal: new Date().toISOString().split('T')[0],
        waktu: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        pelanggan,
        layanan,
        ongkir,
        catatanUmum,
        metode,
        refBayar,
        items: structuredClone(data.keranjang),
        total,
        status: 'Menunggu Konfirmasi Pembayaran',
        lunas: false,
        waktuLunas: ''
    };

    simpanBuyerOrderCode(kodeOrder);
    data.pesanan.unshift(pesananBaru);
    data.keranjang = [];
    if (document.getElementById('order-pelanggan')) document.getElementById('order-pelanggan').value = '';
    if (document.getElementById('order-catatan-umum')) document.getElementById('order-catatan-umum').value = '';
    if (document.getElementById('order-ref-bayar')) document.getElementById('order-ref-bayar').value = '';
    saveData(true, false);

    if (typeof kirimPesananKeCloud === 'function') {
        await kirimPesananKeCloud(pesananBaru, store.activeId);
    }

    alert(`Pesanan ${kodeOrder} dibuat! Silakan lakukan pembayaran ${metode} lalu klik Konfirmasi Bayar.`);
}

async function konfirmasiPembayaranPembeli(pesananId) {
    const data = getData();
    const ps = data.pesanan.find(p => p.id === pesananId);
    if (!ps) return;
    if (ps.lunas) {
        notaAktifId = ps.id;
        renderAll();
        return;
    }

    selesaikanPesananDanCatatJurnal(data, ps, 'Dikonfirmasi Pembeli');
    notaAktifId = ps.id;
    saveData(true, true);

    if (typeof kirimPesananKeCloud === 'function') {
        await kirimPesananKeCloud(ps, store.activeId);
    }

    alert(`Pembayaran ${ps.metode} berhasil! Nota pesanan ${ps.kodeOrder} kini sudah terbit.`);
}

async function prosesPembayaranPesanan(pesananId) {
    const data = getData();
    const ps = data.pesanan.find(p => p.id === pesananId);
    if (!ps || ps.lunas) return;

    selesaikanPesananDanCatatJurnal(data, ps, 'Disetujui UMKM');
    notaAktifId = ps.id;
    saveData(true, true);

    if (typeof kirimPesananKeCloud === 'function') {
        await kirimPesananKeCloud(ps, store.activeId);
    }
}

function selesaikanPesananDanCatatJurnal(data, ps, sumberKonfirmasi) {
    let hppPesanan = 0;
    ps.items.forEach(it => {
        const prod = data.produk.find(p => p.id === it.prodId);
        if (prod) {
      
