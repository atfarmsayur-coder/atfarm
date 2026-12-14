AT FARM SAYUR — PWA GITHUB PAGES

Folder ini adalah isi repository GitHub Pages. Unggah ISI folder ini (bukan folder induknya)
ke repository https://github.com/atfarmsayur-coder/atfarm pada branch dan root yang
saat ini digunakan.

File:
- index.html
- manifest.webmanifest
- sw.js
- icons/icon-192.png
- icons/icon-512.png

Panel awal menggunakan dua tautan menuju Apps Script yang ditetapkan pada konstanta
GAS_URL di index.html. Jangan mengganti URL kecuali deployment Apps Script memang berubah.

Catatan:
- Halaman pembuka PWA berada di GitHub Pages.
- Ketika Admin/Kasir dibuka, versi ini masih membuka halaman Apps Script. Karena itu
  banner browser Google Apps Script masih akan terlihat di dalam modul Admin/Kasir.
- Untuk menghilangkan banner sepenuhnya, tampilan Admin/Kasir harus dimigrasikan menjadi
  frontend GitHub Pages yang berkomunikasi dengan backend melalui API. Paket ini belum
  melakukan migrasi tersebut karena kontrak API penuh dan seluruh frontend source yang
  cocok belum tersedia untuk konversi aman.
