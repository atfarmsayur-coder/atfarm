AT FARM SAYUR — PEMBARUAN APLIKASI ADMIN (REPOSITORY atfarm)

PAKET INI KHUSUS UNTUK REPOSITORY ADMIN: https://github.com/atfarmsayur-coder/atfarm
GitHub Pages: https://atfarmsayur-coder.github.io/atfarm/

PENTING: index.html sekarang membuka admin.html. Tidak lagi membuka halaman Kasir. Repository Kasir at-farm-sayur-kasir tidak disentuh.

PERUBAHAN UTAMA
- Beranda/root GitHub Pages diarahkan ke Aplikasi Admin.
- PWA dan Service Worker menggunakan nama cache atfarm-admin-* agar tidak menghapus cache aplikasi lain.
- Menu Pemasok/Pembelian dinonaktifkan dari alur Admin.
- Semua uang kulak/belanja dicatat melalui Pengeluaran Uang Kulak / Belanja.
- Form pengeluaran, tabel riwayat, edit, dan batalkan menggunakan API pengeluaran yang sudah ada pada backend.
- Fitur stok, produk, harga modal, kasir terpisah, dan fitur Admin lainnya dipertahankan.

CARA MEMASANG
1. Buka repository atfarm (bukan at-farm-sayur-kasir).
2. Unggah dan timpa file yang ada sesuai isi ZIP ini ke root repository. Jangan mengunggah ke repository Kasir.
3. Commit perubahan ke branch main.
4. Tunggu GitHub Pages selesai deploy, lalu buka https://atfarmsayur-coder.github.io/atfarm/
5. Jika HP masih membuka tampilan lama, tutup PWA Admin dan buka URL di Chrome; hapus data situs/cache AT FARM ADMIN lama lalu tambahkan kembali ke layar utama.

BACKEND
Code.gs pada paket ini adalah salinan sumber yang pengguna kirim. Perubahan frontend memanggil endpoint pengeluaran yang sudah ada (uiAdminAddExpense, uiAdminListExpenses, uiAdminUpdateExpense, uiAdminDeleteExpense). Jika versi Apps Script aktif belum memuat endpoint tersebut, deploy Code.gs yang sesuai melalui proyek Apps Script Admin yang memang dipakai. Jangan membuat proyek/Git baru.
