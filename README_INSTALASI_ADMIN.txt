AT FARM SAYUR — APLIKASI AKUN ADMIN (PAKET INDEPENDEN)

ISI PAKET
- admin.html: frontend Admin (fitur Admin dipertahankan; tautan Kasir dihapus).
- index.html: launcher khusus Admin.
- api.js + config.js: komunikasi dengan Cloudflare Worker AT FARM SAYUR yang sudah digunakan.
- manifest.webmanifest + sw.js + icons/: PWA khusus Admin dengan cache bernama atfarm-admin-*.

PEMISAHAN
Paket ini tidak menyertakan cashier.html dan tidak menyertakan Code.gs agar backend/database bersama tidak tergandakan atau tertimpa.
Backend yang dipakai tetap Cloudflare Worker pada config.js dan layanan backend/database AT FARM SAYUR yang sudah ada. Jangan jalankan setupDatabase() dan jangan deploy backend baru dari paket ini.

DEPLOY
1. Buat repository GitHub Pages tersendiri untuk Admin (misalnya atfarm-admin).
2. Unggah ISI folder ZIP ini ke root repository.
3. Aktifkan GitHub Pages melalui Settings > Pages > Deploy from a branch > main > /(root).
4. Buka URL HTTPS repository tersebut, lalu login menggunakan akun Admin yang sudah ada.
5. Di Android Chrome pilih Install app / Tambahkan ke layar utama.

CATATAN
- Jika URL Cloudflare Worker berubah, ubah config.js.
- Pastikan deployment Worker/backend yang sama masih aktif dan menerima metode API yang dipakai frontend.
- ZIP ini hanya berisi frontend Admin; file Kasir dan backend bersama tidak diubah.
- Service worker dan cache menggunakan awalan atfarm-admin- agar tidak menghapus cache aplikasi lain.
