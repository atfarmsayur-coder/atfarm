AT FARM SAYUR — PWA STARTER V1

ISI PAKET
- index.html: launcher Admin Pusat dan Kasir Toko
- manifest.webmanifest: identitas PWA dan mode standalone
- sw.js: cache shell aplikasi agar ikon/halaman pembuka dapat dibuka saat offline
- icons/: ikon PWA 192 dan 512

PENTING
Paket ini adalah PWA launcher yang menghubungkan ke web app Google Apps Script yang sudah ada. Admin dan Kasir tetap berjalan di URL Apps Script dan membutuhkan internet. Cache offline hanya untuk halaman pembuka PWA, bukan transaksi/offline database.

URL backend saat paket dibuat:
https://script.google.com/macros/s/AKfycbwv1wEyy2zThghLS2Wqoycr19XVw1tkAg3Vh8xaXRkXdhLTWbNGpjli6bI1jMr_LFQIpA/exec
Jika deployment berubah, ubah konstanta GAS_URL di index.html.

CARA PUBLIKASI
PWA wajib dihosting melalui HTTPS. Google Apps Script HtmlService tidak menyediakan file service-worker.js dengan header dan scope yang diperlukan untuk instalasi PWA penuh. Cara sederhana: unggah seluruh isi folder ini ke GitHub Pages atau hosting HTTPS statis.

GITHUB PAGES (RINGKAS)
1. Buat repository GitHub baru, misalnya at-farm-sayur-pwa.
2. Upload semua isi folder ini (index.html harus di root repository).
3. Settings > Pages > Deploy from a branch > pilih main dan /(root).
4. Buka URL HTTPS GitHub Pages dari Android Chrome.
5. Menu Chrome (⋮) > Install app / Tambahkan ke layar utama.

PENGUJIAN
- Buka PWA dan pastikan dua tautan Admin/Kasir mengarah ke deployment Apps Script yang benar.
- Login Admin dan Kasir tetap memakai akun yang sudah dibuat di backend.
- Jangan jalankan setupDatabase() lagi.
