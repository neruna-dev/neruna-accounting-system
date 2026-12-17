<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NERUNA - Portal UMKM & Pembukuan</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js"></script>
  <script src="https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore-compat.js"></script>
  <script src="js/firebase-sync.js"></script>
  <script src="js/store.js"></script>
  <script src="js/bom.js"></script>
</head>
<body class="bg-[#FFF8F8] text-[#3d171c] min-h-screen">
  <header class="bg-[#640a0a] text-white px-4 py-3 flex items-center justify-between">
    <h1 id="page-title" class="font-bold text-lg">Dashboard Ringkas</h1>
    <a href="order.html" class="text-xs bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded">Buka Halaman Pembeli</a>
  </header>

  <main class="max-w-5xl mx-auto p-4 space-y-6">
    <section class="bg-white rounded-xl p-4 shadow-sm border border-[#640a0a]/10">
      <h2 class="font-bold mb-3">Pesanan Masuk (Real-Time)</h2>
      <div id="umkm-pesanan-list" class="space-y-2 text-sm text-[#6a3742]">Belum ada pesanan masuk.</div>
    </section>

    <section class="bg-white rounded-xl p-4 shadow-sm border border-[#640a0a]/10">
      <h2 class="font-bold mb-3">Ringkasan Jurnal & Kas</h2>
      <div id="umkm-jurnal-list" class="space-y-2 text-sm text-[#6a3742]">Belum ada transaksi tercatat.</div>
    </section>
  </main>

  <script>
    function konfirmasiBayarPesanan(orderId) {
      const data = getData();
      const ps = (data.pesanan || []).find(item => String(item.id) === String(orderId));
      if (!ps) return;
      selesaikanPesananDanCatatJurnal(data, ps, "UMKM");
    }

    function renderAll() {
      const data = getData();
      const psEl = document.getElementById("umkm-pesanan-list");
      if (psEl) {
        psEl.innerHTML = (data.pesanan || []).length
          ? data.pesanan.map(p => `
              <div class="border rounded-lg p-3 flex items-center justify-between gap-2">
                <div>
                  <div class="font-semibold text-[#3d171c]">${p.nomorNota || p.id} — ${p.namaPembeli || "Pelanggan"}</div>
                  <div class="text-xs">${p.metodeBayar || "-"} • ${formatRupiah(p.totalBayar)} • Status: <b>${p.status}</b></div>
                </div>
                ${p.status !== "Lunas"
                  ? `<button type="button" onclick="konfirmasiBayarPesanan('${p.id}')" class="bg-[#640a0a] text-white text-xs px-3 py-1.5 rounded">Konfirmasi Lunas</button>`
                  : `<span class="text-xs font-semibold text-emerald-700">Lunas</span>`}
              </div>
            `).join("")
          : "Belum ada pesanan masuk.";
      }

      const jrEl = document.getElementById("umkm-jurnal-list");
      if (jrEl) {
        jrEl.innerHTML = (data.transaksi || []).length
          ? data.transaksi.map(t => `
              <div class="border-b last:border-b-0 py-1.5 flex items-center justify-between">
                <span>${t.tanggal} • ${t.keterangan || t.akun} (${t.metode || "-"})</span>
                <span class="font-semibold text-[#3d171c]">${formatRupiah(t.nominal)}</span>
              </div>
            `).join("")
          : "Belum ada transaksi tercatat.";
      }
    }
    renderAll();
  </script>
</body>
</html>