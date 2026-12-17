function hitungPenyusutanBulanan(aset) {
    const umur = Math.max(1, Number(aset.umurBulan) || 12);
    return Math.round((Number(aset.nilai) || 0) / umur);
}

function hitungAkumulasiPenyusutan(aset) {
    const susutBulan = hitungPenyusutanBulanan(aset);
    const bulanEfektif = Math.min(Math.max(0, Number(aset.bulanJalan) || 0), Math.max(1, Number(aset.umurBulan) || 12));
    return Math.min(Number(aset.nilai) || 0, susutBulan * bulanEfektif);
}

function renderPanelNota(containerId, ps, namaUsaha) {
    const wrap = document.getElementById(containerId);
    if (!wrap) return;

    if (!ps || !ps.lunas) {
        wrap.classList.add('hidden');
        wrap.innerHTML = '';
        return;
    }

    const subtotalItem = (ps.items || []).reduce((acc, it) => acc + ((Number(it.hargaJual) || 0) * (Number(it.qty) || 0)), 0);
    const ongkir = Number(ps.ongkir) || 0;
    const total = Number(ps.total) || (subtotalItem + ongkir);

    wrap.classList.remove('hidden');
    wrap.innerHTML = `
        <div class="soft-card rounded-2xl p-5 border-2 border-[#640a0a]/25 space-y-3 text-xs">
            <div class="flex flex-wrap justify-between items-start gap-2 border-b border-dashed border-[#640a0a]/25 pb-3">
                <div>
                    <span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px]">LUNAS • NOTA RESMI</span>
                    <h3 class="font-editorial text-2xl font-bold text-[#640a0a] mt-1">${namaUsaha || 'NERUNA'}</h3>
                    <p class="text-[#6a3742]">No. Nota: <strong>${ps.kodeOrder || ps.id}</strong> • Tanggal: ${ps.tanggal || '-'} ${ps.waktu || ''}</p>
                    <p class="text-[#6a3742]">Pelanggan: <strong>${ps.pelanggan || 'Pelanggan'}</strong> • Layanan: ${ps.layanan || 'Ambil Sendiri'}</p>
                </div>
                <div class="flex gap-2 no-print">
                    <button type="button" onclick="window.print()" class="px-3 py-1.5 rounded-full bg-[#640a0a] text-white font-bold">Cetak Nota</button>
                    <button type="button" onclick="tutupNotaPesanan()" class="px-3 py-1.5 rounded-full bg-[#F7E8EA] text-[#640a0a] font-bold">Tutup</button>
                </div>
            </div>

            <div class="space-y-1.5">
                ${(ps.items || []).map(it => `
                    <div class="flex justify-between gap-2">
                        <div>
                            <span class="font-bold">${it.nama}</span> × ${it.qty}
                            ${it.note ? `<div class="text-[11px] text-[#6a3742] italic">Catatan: ${it.note}</div>` : ''}
                        </div>
                        <span class="font-semibold tabular-nums">${formatRupiah((Number(it.hargaJual) || 0) * (Number(it.qty) || 0))}</span>
                    </div>
                `).join('')}
            </div>

            <div class="border-t border-dashed border-[#640a0a]/25 pt-2.5 space-y-1">
                <div class="flex justify-between text-[#6a3742]">
                    <span>Subtotal</span>
                    <span class="tabular-nums">${formatRupiah(subtotalItem)}</span>
                </div>
                <div class="flex justify-between text-[#6a3742]">
                    <span>Ongkir</span>
                    <span class="tabular-nums">${formatRupiah(ongkir)}</span>
                </div>
                <div class="flex justify-between text-sm font-extrabold text-[#640a0a] pt-1 border-t border-[#640a0a]/15">
                    <span>Total Dibayar (${ps.metode || 'Cash'})</span>
                    <span class="tabular-nums">${formatRupiah(total)}</span>
                </div>
                ${ps.refBayar ? `<p class="text-[11px] text-[#6a3742]">Ref / Catatan Bayar: ${ps.refBayar}</p>` : ''}
                ${ps.catatanUmum ? `<p class="text-[11px] text-[#6a3742]">Catatan Pesanan: ${ps.catatanUmum}</p>` : ''}
                ${ps.waktuLunas ? `<p class="text-[11px] text-emerald-800 font-semibold">Dikonfirmasi lunas pukul ${ps.waktuLunas} (${ps.sumberKonfirmasi || 'Sistem'})</p>` : ''}
            </div>
        </div>
    `;
}

function renderAll() {
    perbaruiStatusGerbangUmkm();

    const data = getData();
    const namaUsaha = data.namaUsaha || 'NERUNA';
    const currentDeviceId = typeof getBuyerDeviceId === 'function' ? getBuyerDeviceId() : '';

    const selectWs = document.getElementById('select-workspace');
    if (selectWs) {
        selectWs.innerHTML = Object.entries(store.workspaces)
            .filter(([, ws]) => ws.namaUsaha || ws.email)
            .map(([id, ws]) => `<option value="${id}" ${id === store.activeId ? 'selected' : ''}>${ws.namaUsaha || id}</option>`)
            .join('');
    }

    const inputNama = document.getElementById('nama-usaha');
    if (inputNama && document.activeElement !== inputNama) inputNama.value = data.namaUsaha || '';

    const katNamaInput = document.getElementById('katalog-nama-input');
    if (katNamaInput && document.activeElement !== katNamaInput) katNamaInput.value = data.namaUsaha || '';

    const katNamaHeader = document.getElementById('katalog-nama-usaha');
    if (katNamaHeader) katNamaHeader.innerText = namaUsaha;

    const orderNamaHeader = document.getElementById('order-nama-usaha');
    if (orderNamaHeader) orderNamaHeader.innerText = namaUsaha;

    const wsInfo = document.getElementById('workspace-info');
    if (wsInfo) {
        wsInfo.innerText = `${namaUsaha} • ${data.email ? 'Akun: ' + data.email : 'Belum terdaftar'}`;
    }

    const bNama = document.getElementById('bayar-bank-nama');
    const bRek = document.getElementById('bayar-bank-rek');
    const bAn = document.getElementById('bayar-bank-an');
    const qLbl = document.getElementById('bayar-qris-label');
    if (bNama && document.activeElement !== bNama) bNama.value = data.infoBayar.bankNama || '';
    if (bRek && document.activeElement !== bRek) bRek.value = data.infoBayar.bankNoRek || '';
    if (bAn && document.activeElement !== bAn) bAn.value = data.infoBayar.bankAtasNama || '';
    if (qLbl && document.activeElement !== qLbl) qLbl.value = data.infoBayar.qrisLabel || '';

    const qrisLabelOrder = document.getElementById('info-qris-label');
    if (qrisLabelOrder) qrisLabelOrder.innerText = data.infoBayar.qrisLabel || 'QRIS NERUNA';

    const qrisImgWrap = document.getElementById('info-qris-img-wrap');
    if (qrisImgWrap) {
        qrisImgWrap.innerHTML = data.infoBayar.qrisGambar
            ? `<img src="${data.infoBayar.qrisGambar}" alt="QRIS Pembayaran" class="w-40 h-40 object-contain mx-auto rounded-xl border border-[#640a0a]/15 bg-white p-1.5">`
            : `<p class="text-[11px] text-[#6a3742]">Gambar QRIS belum diunggah penjual.</p>`;
    }

    const tfDetail = document.getElementById('info-tf-detail');
    if (tfDetail) {
        tfDetail.innerHTML = `
            <div>Bank: <strong>${data.infoBayar.bankNama || '-'}</strong></div>
            <div>No. Rekening: <strong>${data.infoBayar.bankNoRek || '-'}</strong></div>
            <div>Atas Nama: <strong>${data.infoBayar.bankAtasNama || '-'}</strong></div>
        `;
    }

    let kasTunai = 0;
    let kasBank = 0;
    let totalPenjualan = 0;
    let totalHppTerjual = 0;
    let totalModalDisetor = 0;
    let totalPrive = 0;
    const bebanPerAkun = {};

    data.transaksi.forEach(t => {
        const nom = Number(t.nominal) || 0;
        const isBank = (t.metode || '').toLowerCase().includes('bank') || (t.metode || '').toLowerCase().includes('qris');
        const masuk = (t.jenis === 'penjualan' || t.jenis === 'modal');

        if (isBank) kasBank += masuk ? nom : -nom;
        else kasTunai += masuk ? nom : -nom;

        if (t.jenis === 'penjualan') {
            totalPenjualan += nom;
            totalHppTerjual += Number(t.hppTotal) || 0;
        } else if (t.jenis === 'modal') {
            totalModalDisetor += nom;
        } else if (t.jenis === 'prive') {
            totalPrive += nom;
        } else if (t.jenis === 'beban') {
            const namaAkun = t.akun || 'Beban Operasional';
            bebanPerAkun[namaAkun] = (bebanPerAkun[namaAkun] || 0) + nom;
        }
    });

    const kasTotal = kasTunai + kasBank;
    const totalBebanOperasional = Object.values(bebanPerAkun).reduce((a, b) => a + b, 0);

    const nilaiBahan = data.bahan.reduce((acc, b) => acc + ((Number(b.stok) || 0) * (Number(b.hargaSatuan) || 0)), 0);
    const nilaiProdukJadi = data.produk.reduce((acc, p) => acc + ((Number(p.stok) || 0) * (Number(p.hppUnit) || 0)), 0);
    const totalPersediaan = nilaiBahan + nilaiProdukJadi;

    const totalHargaAset = data.aset.reduce((acc, a) => acc + (Number(a.nilai) || 0), 0);
    const totalAkumSusut = data.aset.reduce((acc, a) => acc + hitungAkumulasiPenyusutan(a), 0);
    const totalNilaiBukuAset = Math.max(0, totalHargaAset - totalAkumSusut);

    const labaKotor = totalPenjualan - totalHppTerjual;
    const labaBersih = labaKotor - totalBebanOperasional - totalAkumSusut;
    const modalAwal = totalModalDisetor + totalPersediaan + totalHargaAset;
    const modalAkhir = modalAwal + labaBersih - totalPrive;

    const setText = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.innerText = val;
    };

    setText('dash-kas-total', formatRupiah(kasTotal));
    setText('dash-kas-rinci', `Tunai: ${formatRupiah(kasTunai)} • Bank/QRIS: ${formatRupiah(kasBank)}`);
    setText('dash-persediaan', formatRupiah(totalPersediaan));
    setText('dash-persediaan-rinci', `Bahan: ${formatRupiah(nilaiBahan)} • Menu: ${formatRupiah(nilaiProdukJadi)}`);
    setText('dash-pendapatan', formatRupiah(totalPenjualan));
    setText('dash-hpp', `HPP Terjual: ${formatRupiah(totalHppTerjual)}`);
    setText('dash-laba', formatRupiah(labaBersih));
    setText('dash-aset', `Nilai Buku Aset: ${formatRupiah(totalNilaiBukuAset)}`);

    const tbodyAkun = document.getElementById('tabel-akun-utama');
    if (tbodyAkun) {
        const daftarAkun = [
            { kode: '101', nama: 'Kas (Tunai)', kelompok: 'Aset Lancar', saldo: kasTunai },
            { kode: '102', nama: 'Bank / Transfer / QRIS', kelompok: 'Aset Lancar', saldo: kasBank },
            { kode: '103', nama: 'Persediaan Bahan Baku & Menu', kelompok: 'Aset Lancar', saldo: totalPersediaan },
            { kode: '121', nama: 'Aset Tetap (Nilai Buku)', kelompok: 'Aset Tetap', saldo: totalNilaiBukuAset },
            { kode: '301', nama: 'Modal Pemilik', kelompok: 'Ekuitas', saldo: modalAkhir },
            { kode: '401', nama: 'Pendapatan Penjualan', kelompok: 'Pendapatan', saldo: totalPenjualan },
            { kode: '501', nama: 'Beban Pokok Penjualan (HPP)', kelompok: 'Beban', saldo: totalHppTerjual },
            { kode: '502', nama: 'Beban Operasional & Penyusutan', kelompok: 'Beban', saldo: totalBebanOperasional + totalAkumSusut }
        ];
        tbodyAkun.innerHTML = daftarAkun.map(ak => `
            <tr class="hover:bg-[#FDF8F5]">
                <td class="px-5 py-3 font-mono text-[#6a3742]">${ak.kode}</td>
                <td class="px-5 py-3 font-bold text-[#2A1619]">${ak.nama}</td>
                <td class="px-5 py-3 text-[#6a3742]">${ak.kelompok}</td>
                <td class="px-5 py-3 text-right font-bold tabular-nums text-[#640a0a]">${formatRupiah(ak.saldo)}</td>
            </tr>
        `).join('');
    }

    const totalPesanan = data.pesanan.length;
    const jumlahLunas = data.pesanan.filter(p => p.lunas).length;
    const jumlahMenunggu = totalPesanan - jumlahLunas;
    const omzetLunas = data.pesanan.filter(p => p.lunas).reduce((acc, p) => acc + (Number(p.total) || 0), 0);

    setText('katalog-stat-total', String(totalPesanan));
    setText('katalog-stat-menunggu', String(jumlahMenunggu));
    setText('katalog-stat-lunas', String(jumlahLunas));
    setText('katalog-stat-omzet', formatRupiah(omzetLunas));

    const tbodyPesanan = document.getElementById('tabel-pesanan-masuk');
    if (tbodyPesanan) {
        tbodyPesanan.innerHTML = data.pesanan.length ? data.pesanan.map(ps => {
            const rincian = (ps.items || []).map(i => `${i.nama} ×${i.qty}${i.note ? ` (${i.note})` : ''}`).join(', ');
            return `
                <tr class="hover:bg-[#FDF8F5]">
                    <td class="px-4 py-3 whitespace-nowrap">
                        <div class="font-bold">${ps.kodeOrder || '-'}</div>
                        <div class="text-[11px] text-[#6a3742]">${ps.tanggal || ''} ${ps.waktu || ''}</div>
                    </td>
                    <td class="px-4 py-3">
                        <div class="font-bold">${ps.pelanggan || 'Pelanggan'}</div>
                        <div class="text-[11px] text-[#6a3742]">${ps.layanan || 'Ambil Sendiri'}${ps.catatanUmum ? ` • ${ps.catatanUmum}` : ''}</div>
                    </td>
                    <td class="px-4 py-3 text-[#6a3742]">${rincian}</td>
                    <td class="px-4 py-3">
                        <div class="font-semibold">${ps.metode || 'Cash'}</div>
                        ${ps.refBayar ? `<div class="text-[11px] text-[#6a3742]">Ref: ${ps.refBayar}</div>` : ''}
                    </td>
                    <td class="px-4 py-3 text-right font-bold tabular-nums text-[#640a0a]">${formatRupiah(ps.total)}</td>
                    <td class="px-4 py-3 text-center whitespace-nowrap space-x-1">
                        ${ps.lunas
                            ? `<button type="button" onclick="bukaNotaPesanan(${ps.id})" class="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">Lihat Nota</button>`
                            : `<button type="button" onclick="prosesPembayaranPesanan(${ps.id})" class="px-2.5 py-1 rounded-full bg-[#640a0a] text-white font-bold text-[11px]">Konfirmasi Lunas</button>`
                        }
                    </td>
                </tr>
            `;
        }).join('') : `<tr><td colspan="6" class="px-4 py-6 text-center text-[#6a3742]">Belum ada pesanan masuk.</td></tr>`;
    }

    const tbodyPesananKat = document.getElementById('tabel-pesanan-katalog');
    if (tbodyPesananKat) {
        tbodyPesananKat.innerHTML = data.pesanan.length ? data.pesanan.slice(0, 8).map(ps => {
            const rincian = (ps.items || []).map(i => `${i.nama} ×${i.qty}`).join(', ');
            return `
                <tr class="hover:bg-[#FDF8F5]">
                    <td class="px-4 py-2.5 font-mono font-bold whitespace-nowrap">${ps.kodeOrder || '-'}</td>
                    <td class="px-4 py-2.5">
                        <div class="font-bold">${ps.pelanggan || 'Pelanggan'} <span class="font-normal text-[#6a3742]">(${ps.metode || 'Cash'})</span></div>
                        <div class="text-[11px] text-[#6a3742]">${rincian}</div>
                    </td>
                    <td class="px-4 py-2.5 text-right font-bold tabular-nums text-[#640a0a]">${formatRupiah(ps.total)}</td>
                    <td class="px-4 py-2.5 text-center whitespace-nowrap">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${ps.lunas ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
                            ${ps.lunas ? 'Lunas' : 'Menunggu'}
                        </span>
                    </td>
                    <td class="px-4 py-2.5 text-center whitespace-nowrap">
                        ${ps.lunas
                            ? `<span class="text-[11px] text-emerald-800 font-semibold">Tercatat</span>`
                            : `<button type="button" onclick="prosesPembayaranPesanan(${ps.id})" class="px-2.5 py-1 rounded-full bg-[#640a0a] text-white font-bold text-[11px]">Lunas</button>`
                        }
                    </td>
                </tr>
            `;
        }).join('') : `<tr><td colspan="5" class="px-4 py-6 text-center text-[#6a3742]">Belum ada pesanan.</td></tr>`;
    }

    const pesananAktifNota = notaAktifId ? data.pesanan.find(p => p.id === notaAktifId && p.lunas) : null;
    renderPanelNota('index-nota-panel', pesananAktifNota, namaUsaha);
    renderPanelNota('order-nota-panel', pesananAktifNota, namaUsaha);

    const tbodyJurnal = document.getElementById('tabel-jurnal');
    if (tbodyJurnal) {
        tbodyJurnal.innerHTML = data.transaksi.length ? data.transaksi.map(t => {
            const nom = Number(t.nominal) || 0;
            const debit = (t.jenis === 'beban' || t.jenis === 'pembelian_bahan' || t.jenis === 'prive') ? nom : 0;
            const kredit = (t.jenis === 'penjualan' || t.jenis === 'modal') ? nom : 0;
            return `
                <tr class="hover:bg-[#FDF8F5]">
                    <td class="px-4 py-2.5 whitespace-nowrap text-[#6a3742]">${t.tanggal || '-'}</td>
                    <td class="px-4 py-2.5">
                        <div class="font-bold text-[#2A1619]">${t.akun || '-'} <span class="font-normal text-[11px] text-[#6a3742]">• ${t.metode || ''}</span></div>
                        <div class="text-[11px] text-[#6a3742]">${t.keterangan || ''}</div>
                    </td>
                    <td class="px-4 py-2.5 text-right tabular-nums font-semibold">${debit ? formatRupiah(debit) : '-'}</td>
                    <td class="px-4 py-2.5 text-right tabular-nums font-semibold text-emerald-800">${kredit ? formatRupiah(kredit) : '-'}</td>
                    <td class="px-4 py-2.5 text-center whitespace-nowrap space-x-1">
                        <button type="button" onclick="editTransaksiJurnal(${t.id})" class="px-2 py-0.5 rounded bg-[#F7E8EA] text-[#640a0a] font-bold text-[11px]">Edit</button>
                        <button type="button" onclick="hapusTransaksiJurnal(${t.id})" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold text-[11px]">Hapus</button>
                    </td>
                </tr>
            `;
        }).join('') : `<tr><td colspan="5" class="px-4 py-6 text-center text-[#6a3742]">Belum ada catatan transaksi.</td></tr>`;
    }

    const selectBahan = document.getElementById('bom-pilih-bahan');
    if (selectBahan) {
        selectBahan.innerHTML = data.bahan.length
            ? data.bahan.map(b => `<option value="${b.id}">${b.nama} (${b.stok} ${b.satuan})</option>`).join('')
            : `<option value="">Belum ada bahan baku</option>`;
    }

    const tbodyBahan = document.getElementById('tabel-bahan');
    if (tbodyBahan) {
        tbodyBahan.innerHTML = data.bahan.length ? data.bahan.map(b => {
            const nilai = (Number(b.stok) || 0) * (Number(b.hargaSatuan) || 0);
            return `
                <tr class="hover:bg-[#FDF8F5]">
                    <td class="px-4 py-2.5 font-bold">${b.nama}</td>
                    <td class="px-4 py-2.5 text-right tabular-nums">${b.stok} ${b.satuan}</td>
                    <td class="px-4 py-2.5 text-right tabular-nums">${formatRupiah(b.hargaSatuan)}</td>
                    <td class="px-4 py-2.5 text-right tabular-nums font-bold text-[#640a0a]">${formatRupiah(nilai)}</td>
                    <td class="px-4 py-2.5 text-center whitespace-nowrap space-x-1">
                        <button type="button" onclick="editBahanBaku(${b.id})" class="px-2 py-0.5 rounded bg-[#F7E8EA] text-[#640a0a] font-bold text-[11px]">Edit</button>
                        <button type="button" onclick="hapusBahanBaku(${b.id})" class="px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-bold text-[11px]">Hapus</button>
                    </td>
                </tr>
            `;
        }).join('') : `<tr><td colspan="5" class="px-4 py-6 text-center text-[#6a3742]">Belum ada bahan baku.</td></tr>`;
    }

    const tbodyProdukBom = document.getElementById('tabel-produk-bom');
    if (tbodyProdukBom) {
        tbodyProdukBom.innerHTML = data.produk.length ? data.produk.map(p => `
            <tr class="hover:bg-[#FDF8F5]">
                <td class="px-4 py-2.5">
                    <div class="font-bold">${p.nama}</div>
                    ${p.badge ? `<span class="inline-block mt-0.5 px-2 py-0.5 roun
