# NERUNA — Pencatatan UMKM & Laporan Keuangan

Aplikasi web statis untuk katalog penjual, pemesanan pembeli, manajemen bahan baku/BOM, aset & penyusutan, serta laporan keuangan UMKM.

## Struktur Folder
```text
├── index.html
├── katalog.html
├── order.html
├── .gitignore
├── README.md
└── js/
    ├── store.js
    ├── bom.js
    └── laporan.js
```

## Cara Menjalankan di GitHub Pages
1. Upload seluruh file dan folder `js/` ke repository GitHub.
2. Buka **Settings → Pages**.
3. Pilih **Deploy from a branch** → branch **main** → folder **`/ (root)`** → **Save**.

## Catatan
- Penyimpanan data saat ini menggunakan `localStorage` di browser masing-masing perangkat.
- File `firebase-sync.js` yang sebelumnya berisi HTML nyasar sudah dihapus agar tidak menimbulkan error/loop saat dimuat.
- Pastikan domain GitHub Pages terdaftar pada pengaturan EmailJS bila ingin mengirim kode verifikasi email.
