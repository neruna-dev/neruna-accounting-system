function hitungPenyusutanAset(asetItem) {
    const harga = Number(asetItem.nilai) || 0;
    const umur = Math.max(1, Number(asetItem.umurBulan) || 12);
    const jalan = Math.max(1, Number(asetItem.bulanJalan) || 1);
    const susutBulan = harga / umur;
    const akumulasiSusut = Math.min(harga, susutBulan * Math.min(jalan, umur));
    const nilaiBuku = Math.max(0, harga - akumulasiSusut);
    return { susutBulan, akumulasiSusut, nilaiBuku };
}

function renderHtmlNota(data, ps) {
    const namaUsaha = data.namaUsaha || 'NERUNA';
    const itemsHtml = (ps.items || []).map(i => `
        <div class="flex justify-between text-xs py-1 border-b border-dashed border-[#640a0a]/15">
            <span>${i.nama} x${i.qty}${i.note ? ` (${i.note})` : ''}</span>
            <span class="font-semibold tabular-nums">${formatRupiah(i.hargaJual * i.qty)}</span>
        </div>
    `).join('');

    return `
        <div class="soft-card rounded-2xl p-5 space-y-3 bg-white">
            <div class="flex justify-between items-start border-b border-[#640a0a]/15 pb-3">
                <div>
                    <p class="text-[10px] font-bold uppercase tracking-wider text-[#6a3742]">Nota Digital • ${namaUsaha}</p>
                    <h4 class="font-editorial text-2xl font-bold text-[#640a0a]">${ps.kodeOrder || ps.id}</h4>
                    <p class="text-xs text-[#6a3742]">Pelanggan: <b>${ps.pelanggan || 'Pelanggan'}</b> • ${ps.tanggal} ${ps.waktu || ''}</p>
                </div>
                <button type="button" onclick="tutupNotaPesanan()" class="text-xs font-bold text-[#640a0a] px-2.5 py-1 rounded-full bg-[#F7E8EA]">Tutup</button>
            </div>
            <div class="space-y-1">${itemsHtml}</div>
            <div class="space-y-1 text-xs pt-1">
                <div class="flex justify-between text-[#6a3742]"><span>Layanan</span><span>${ps.layanan || '-'}</span></div>
                <div class="flex justify-between text-[#6a3742]"><span>Ongkir</span><span>${formatRupiah(ps.ongkir || 0)}</span></div>
                <div class="flex justify-between text-[#6a3742]"><span>Metode Bayar</span><span>${ps.metode || '-'}</span></div>
                <div class="flex justify-between font-extrabold text-sm text-[#640a0a] pt-1 border-t border-[#640a0a]/15">
                    <span>Total Bayar</span>
                    <span>${formatRupiah(ps.total)}</span>
                </div>
            </div>
            <div class="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 font-semibold">
                Status: ${ps.status || 'Lunas'}${ps.waktuLunas ? ` (${ps.waktuLunas})` : ''}
            </div>
        </div>
    `;
}

function renderAll() {
    if (typeof perbaruiStatusGerbangUmkm === 'function') {
        perbaruiStatusGerbangUmkm();
    }

    const data = getData();
    const namaUsaha = data.namaUsaha || 'NERUNA';

    const selWs = document.getElementById('select-workspace');
    if (selWs) {
        selWs.innerHTML = Object.entries(store.workspaces).map(([id, ws]) => {
            const label = ws.namaUsaha ? `${ws.namaUsaha} (${ws.email || id})` : id;
            return `<option value="${id}" ${id === store.activeId ? 'selected' : ''}>${label}</option>`;
        }).join('');
    }

    const wsInfo = document.getElementById('workspace-info');
    if (wsInfo) {
        wsInfo.innerText = data.namaUsaha ? `Usaha aktif: ${data.namaUsaha}` : 'Lengkapi nama usaha untuk pembukuan & katalog.';
    }

    const inputNama = document.getElementById('nama-usaha');
    if (inputNama && document.activeElement !== inputNama) inputNama.value = data.namaUsaha || '';

    const katNamaInput = document.getElementById('katalog-nama-input');
    if (katNamaInput && document.activeElement !== katNamaInput) katNamaInput.value = data.namaUsaha || '';

    const katHeaderNama = document.getElementById('katalog-nama-usaha');
    if (katHeaderNama) katHeaderNama.innerText = namaUsaha;

    const orderHeaderNama = document.getElementById('order-nama-usaha');
    if (orderHeaderNama) orderHeaderNama.innerText = namaUsaha;

    let kasMasuk = 0, kasKeluar = 0, bankMasuk = 0, bankKeluar = 0;
    let pendapatanJualan = 0, hppTerjual = 0;
    let modalDisetor = 0, prive = 0;
    const bebanPerAkun = {};

    (data.transaksi || []).forEach(t => {
        const nom = Number(t.nominal) || 0;
        const hpp = Number(t.hppTotal) || 0;
        const isBank = (t.metode || '').toLowerCase().includes('bank') || (t.metode || '').toLowerCase().includes('qris');

        if (t.jenis === 'penjualan') {
            pendapatanJualan += nom;
            hppTerjual += hpp;
            if (isBank) bankMasuk += nom; else kasMasuk += nom;
        } else if (t.jenis === 'modal') {
            modalDisetor += nom;
            if (isBank) bankMasuk += nom; else kasMasuk += nom;
        } else if (t.jenis === 'prive') {
            prive += nom;
            if (isBank) bankKeluar += nom; else kasKeluar += nom;
        } else if (t.jenis === 'pembelian_bahan') {
            if (isBank) bankKeluar += nom; else kasKeluar += nom;
        } else {
            const akunBeban = t.akun || 'Beban Operasional';
            bebanPerAkun[akunBeban] = (bebanPerAkun[akunBeban] || 0) + nom;
            if (isBank) bankKeluar += nom; else kasKeluar += nom;
        }
    });

    const saldoKas = kasMasuk - kasKeluar;
    const saldoBank = bankMasuk - bankKeluar;
    const totalKasBank = saldoKas + saldoBank;

    const nilaiBahan = (data.bahan || []).reduce((s, b) => s + ((Number(b.stok) || 0) * (Number(b.hargaSatuan) || 0)), 0);
    const nilaiProduk = (data.produk || []).reduce((s, p) => s + ((Number(p.stok) || 0) * (Number(p.hppUnit) || 0)), 0);
    const totalPersediaan = nilaiBahan + nilaiProduk;

    let totalHargaAset = 0, totalAkumSusut = 0, totalNilaiBukuAset = 0;
    (data.aset || []).forEach(a => {
        const susut = hitungPenyusutanAset(a);
        totalHargaAset += Number(a.nilai) || 0;
        totalAkumSusut += susut.akumulasiSusut;
        totalNilaiBukuAset += susut.nilaiBuku;
    });

    const totalBebanOperasional = Object.values(bebanPerAkun).reduce((a, b) => a + b, 0);
    const labaKotor = pendapatanJualan - hppTerjual;
    const labaBersih = labaKotor - totalBebanOperasional - totalAkumSusut;
    const modalAkhir = modalDisetor + totalPersediaan + totalHargaAset + labaBersih - prive;
    const totalAset = totalKasBank + totalPersediaan + totalNilaiBukuAset;

    const setText = (id, txt) => {
        const el = document.getElementById(id);
        if (el) el.innerText = txt;
    };

    setText('dash-kas-total', formatRupiah(totalKasBank));
    setText('dash-kas-rinci', `Kas: ${formatRupiah(saldoKas)} • Bank/QRIS: ${formatRupiah(saldoBank)}`);
    setText('dash-persediaan', formatRupiah(totalPersediaan));
    setText('dash-persediaan-rinci', `Bahan: ${formatRupiah(nilaiBahan)} • Menu: ${formatRupiah(nilaiProduk)}`);
    setText('dash-pendapatan', formatRupiah(pendapatanJualan));
    setText('dash-hpp', `HPP Terjual: ${formatRupiah(hppTerjual)}`);
    setText('dash-laba', formatRupiah(labaBersih));
    setText('dash-aset', `Total Aset: ${formatRupiah(totalAset)}`);

    const akunUtamaRows = [
        ['101', 'Kas (Tunai)', 'Aset Lancar', saldoKas],
        ['102', 'Bank / Transfer / QRIS', 'Aset Lancar', saldoBank],
        ['103', 'Persediaan Bahan & Menu', 'Aset Lancar', totalPersediaan],
        ['110', 'Aset Tetap (Nilai Buku)', 'Aset Tetap', totalNilaiBukuAset],
        ['301', 'Modal Pemilik (Akhir)', 'Ekuitas', modalAkhir],
        ['401', 'Pendapatan Penjualan', 'Pendapatan', pendapatanJualan],
        ['501', 'Beban Pokok Penjualan (HPP)', 'Beban', hppTerjual],
        ['502', 'Beban Operasional & Penyusutan', 'Beban', totalBebanOperasional + totalAkumSusut]
    ];
    const tbAkun = document.getElementById('tabel-akun-utama');
    if (tbAkun) {
        tbAkun.innerHTML = akunUtamaRows.map(([kode, namaAkun, kel, saldo]) => `
            <tr>
                <td class="px-5 py-2.5 font-mono font-bold text-[#6a3742]">${kode}</td>
                <td class="px-5 py-2.5 font-semibold">${namaAkun}</td>
                <td class="px-5 py-2.5 text-[#6a3742]">${kel}</td>
                <td class="px-5 py-2.5 text-right font-bold tabular-nums">${formatRupiah(saldo)}</td>
            </tr>
        `).join('');
    }

    const tbJurnal = document.getElementById('tabel-jurnal');
    if (tbJurnal) {
        tbJurnal.innerHTML = (data.transaksi || []).length
            ? data.transaksi.map(t => {
                const nom = Number(t.nominal) || 0;
                const isMasuk = t.jenis === 'penjualan' || t.jenis === 'modal';
                return `
                    <tr>
                        <td class="px-4 py-2.5 whitespace-nowrap">${t.tanggal || '-'}</td>
                        <td class="px-4 py-2.5">
                            <div class="font-bold text-[#640a0a]">${t.akun || t.jenis}</div>
                            <div class="text-[#6a3742]">${t.keterangan || ''} <span class="text-[10px]">(${t.metode || '-'})</span></div>
                        </td>
                        <td class="px-4 py-2.5 text-right font-semibold tabular-nums">${isMasuk ? formatRupiah(nom) : '-'}</td>
                        <td class="px-4 py-2.5 text-right font-semibold tabular-nums">${!isMasuk ? formatRupiah(nom) : '-'}</td>
                        <td class="px-4 py-2.5 text-center whitespace-nowrap">
                            <button type="button" onclick="editTransaksiJurnal(${t.id})" class="text-[#640a0a] font-bold hover:underline mr-2">Edit</button>
                            <button type="button" onclick="hapusTransaksiJurnal(${t.id})" class="text-rose-700 font-bold hover:underline">Hapus</button>
                        </td>
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="5" class="px-4 py-5 text-center text-[#6a3742]">Belum ada catatan transaksi.</td></tr>`;
    }

    const selBahan = document.getElementById('bom-pilih-bahan');
    if (selBahan) {
        selBahan.innerHTML = (data.bahan || []).length
            ? data.bahan.map(b => `<option value="${b.id}">${b.nama} (${b.satuan})</option>`).join('')
            : `<option value="">Belum ada bahan baku</option>`;
    }

    const tbBahan = document.getElementById('tabel-bahan');
    if (tbBahan) {
        tbBahan.innerHTML = (data.bahan || []).length
            ? data.bahan.map(b => `
                <tr>
                    <td class="px-4 py-2.5 font-semibold">${b.nama}</td>
                    <td class="px-4 py-2.5 text-right tabular-nums">${b.stok} ${b.satuan}</td>
                    <td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(b.hargaSatuan)}</td>
                    <td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah((b.stok || 0) * (b.hargaSatuan || 0))}</td>
                    <td class="px-4 py-2.5 text-center whitespace-nowrap">
                        <button type="button" onclick="editBahanBaku(${b.id})" class="text-[#640a0a] font-bold hover:underline mr-2">Edit</button>
                        <button type="button" onclick="hapusBahanBaku(${b.id})" class="text-rose-700 font-bold hover:underline">Hapus</button>
                    </td>
                </tr>
            `).join('')
            : `<tr><td colspan="5" class="px-4 py-4 text-center text-[#6a3742]">Belum ada bahan baku.</td></tr>`;
    }

    const tbProdukBom = document.getElementById('tabel-produk-bom');
    if (tbProdukBom) {
        tbProdukBom.innerHTML = (data.produk || []).length
            ? data.produk.map(p => `
                <tr>
                    <td class="px-4 py-2.5 font-semibold">${p.nama}</td>
                    <td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(p.hppUnit)}</td>
                    <td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(p.hargaJual)}</td>
                    <td class="px-4 py-2.5 text-center font-bold tabular-nums">${p.stok ?? 0}</td>
                    <td class="px-4 py-2.5 text-center whitespace-nowrap">
                        <button type="button" onclick="produksiDariBahan(${p.id})" class="text-emerald-800 font-bold hover:underline mr-2">+ Stok</button>
                        <button type="button" onclick="editProdukKatalog(${p.id})" class="text-[#640a0a] font-bold hover:underline mr-2">Edit</button>
                        <button type="button" onclick="hapusProdukKatalog(${p.id})" class="text-rose-700 font-bold hover:underline">Hapus</button>
                    </td>
                </tr>
            `).join('')
            : `<tr><td colspan="5" class="px-4 py-4 text-center text-[#6a3742]">Belum ada menu di katalog.</td></tr>`;
    }

    const tbAset = document.getElementById('tabel-aset');
    if (tbAset) {
        tbAset.innerHTML = (data.aset || []).length
            ? data.aset.map(a => {
                const s = hitungPenyusutanAset(a);
                return `
                    <tr>
                        <td class="px-4 py-2.5 font-semibold">${a.nama} <span class="text-[11px] text-[#6a3742]">(${a.bulanJalan}/${a.umurBulan} bln)</span></td>
                        <td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(a.nilai)}</td>
                        <td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(s.akumulasiSusut)}</td>
                        <td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(s.nilaiBuku)}</td>
                        <td class="px-4 py-2.5 text-center whitespace-nowrap">
                            <button type="button" onclick="editAset(${a.id})" class="text-[#640a0a] font-bold hover:underline mr-2">Edit</button>
                            <button type="button" onclick="hapusAset(${a.id})" class="text-rose-700 font-bold hover:underline">Hapus</button>
                        </td>
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="5" class="px-4 py-4 text-center text-[#6a3742]">Belum ada aset tetap.</td></tr>`;
    }

    const pesananList = data.pesanan || [];
    const tbPesanan = document.getElementById('tabel-pesanan-masuk');
    if (tbPesanan) {
        tbPesanan.innerHTML = pesananList.length
            ? pesananList.map(ps => {
                const itemRingkas = (ps.items || []).map(i => `${i.nama} x${i.qty}${i.note ? ` [${i.note}]` : ''}`).join(', ');
                return `
                    <tr>
                        <td class="px-4 py-2.5 whitespace-nowrap">${ps.tanggal || '-'} <div class="text-[11px] text-[#6a3742]">${ps.kodeOrder || ps.id}</div></td>
                        <td class="px-4 py-2.5 font-semibold">${ps.pelanggan || 'Pelanggan'} <div class="text-[11px] font-normal text-[#6a3742]">${ps.layanan || ''}</div></td>
                        <td class="px-4 py-2.5 text-[#6a3742]">${itemRingkas}${ps.catatanUmum ? `<div class="text-[11px] italic">Note: ${ps.catatanUmum}</div>` : ''}</td>
                        <td class="px-4 py-2.5 whitespace-nowrap">${ps.metode || '-'} <div class="text-[11px] font-bold ${ps.lunas ? 'text-emerald-700' : 'text-amber-700'}">${ps.status || ''}</div></td>
                        <td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(ps.total)}</td>
                        <td class="px-4 py-2.5 text-center whitespace-nowrap">
                            ${!ps.lunas
                                ? `<button type="button" onclick="prosesPembayaranPesanan(${ps.id})" class="px-3 py-1 rounded-full bg-[#640a0a] text-white font-bold hover:bg-[#6a3742]">Konfirmasi Lunas</button>`
                                : `<button type="button" onclick="bukaNotaPesanan(${ps.id})" class="px-3 py-1 rounded-full bg-[#F7E8EA] text-[#640a0a] font-bold">Lihat Nota</button>`}
                        </td>
                    </tr>
                `;
            }).join('')
            : `<tr><td colspan="6" class="px-4 py-5 text-center text-[#6a3742]">Belum ada pesanan masuk.</td></tr>`;
    }

    const idxNotaPanel = document.getElementById('index-nota-panel');
    if (idxNotaPanel) {
        const psAktif = pesananList.find(p => p.id === notaAktifId);
        if (psAktif && psAktif.lunas) {
            idxNotaPanel.classList.remove('hidden');
            idxNotaPanel.innerHTML = renderHtmlNota(data, psAktif);
        } else {
            idxNotaPanel.classList.add('hidden');
            idxNotaPanel.innerHTML = '';
        }
    }

    const totalPesananCount = pesananList.length;
    const menungguCount = pesananList.filter(p => !p.lunas).length;
    const lunasPesanan = pesananList.filter(p => p.lunas);
    const omzetLunas = lunasPesanan.reduce((s, p) => s + (Number(p.total) || 0), 0);

    setText('katalog-stat-total', String(totalPesananCount));
    setText('katalog-stat-menunggu', String(menungguCount));
    setText('katalog-stat-lunas', String(lunasPesanan.length));
    setText('katalog-stat-omzet', formatRupiah(omzetLunas));

    const tbKatPesanan = document.getElementById('tabel-pesanan-katalog');
    if (tbKatPesanan) {
        tbKatPesanan.innerHTML = pesananList.length
            ? pesananList.slice(0, 8).map(ps => `
                <tr>
                    <td class="px-4 py-2.5 font-mono font-bold whitespace-nowrap">${ps.kodeOrder || ps.id}</td>
                    <td class="px-4 py-2.5">
                        <div class="font-semibold">${ps.pelanggan || 'Pelanggan'}</div>
                        <div class="text-[11px] text-[#6a3742]">${(ps.items || []).map(i => `${i.nama} x${i.qty}`).join(', ')}</div>
                    </td>
                    <td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(ps.total)}</td>
                    <td class="px-4 py-2.5 text-center font-bold ${ps.lunas ? 'text-emerald-700' : 'text-amber-700'}">${ps.lunas ? 'Lunas' : 'Menunggu'}</td>
                    <td class="px-4 py-2.5 text-center">
                        ${!ps.lunas
                            ? `<button type="button" onclick="prosesPembayaranPesanan(${ps.id})" class="px-2.5 py-1 rounded-full bg-[#640a0a] text-white font-bold">Setujui</button>`
                            : `<span class="text-[11px] text-[#6a3742]">Selesai</span>`}
                    </td>
                </tr>
            `).join('')
            : `<tr><td colspan="5" class="px-4 py-4 text-center text-[#6a3742]">Belum ada pesanan.</td></tr>`;
    }

    const bNama = document.getElementById('bayar-bank-nama');
    const bRek = document.getElementById('bayar-bank-rek');
    const bAn = document.getElementById('bayar-bank-an');
    const qLbl = document.getElementById('bayar-qris-label');
    if (bNama && document.activeElement !== bNama) bNama.value = data.infoBayar.bankNama || '';
    if (bRek && document.activeElement !== bRek) bRek.value = data.infoBayar.bankNoRek || '';
    if (bAn && document.activeElement !== bAn) bAn.value = data.infoBayar.bankAtasNama || '';
    if (qLbl && document.activeElement !== qLbl) qLbl.value = data.infoBayar.qrisLabel || '';

    const tbKelolaKat = document.getElementById('tabel-kelola-katalog');
    if (tbKelolaKat) {
        tbKelolaKat.innerHTML = (data.produk || []).length
            ? data.produk.map((p, idx) => `
                <tr>
                    <td class="px-4 py-2.5 font-bold">${idx + 1}</td>
                    <td class="px-4 py-2.5">
                        <div class="font-bold text-[#640a0a]">${p.nama} ${p.badge ? `<span class="ml-1 px-2 py-0.5 text-[10px] rounded-full bg-[#F7E8EA] text-[#640a0a]">${p.badge}</span>` : ''}</div>
                        <div class="text-[11px] text-[#6a3742]">${p.deskripsi || '-'}</div>
                    </td>
                    <td class="px-4 py-2.5 text-right font-bold tabular-nums">${formatRupiah(p.hargaJual)}</td>
                    <td class="px-4 py-2.5 text-center font-bold tabular-nums">${p.stok ?? 0}</td>
   
