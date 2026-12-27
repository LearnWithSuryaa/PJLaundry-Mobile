# Kontribusi

Buat branch untuk setiap perubahan. Gunakan nama yang menggambarkan pekerjaan, misalnya `fix/checkout-retry`.

## Alur kerja

1. Jalankan `npm ci` dan siapkan environment sesuai README.
2. Tempatkan rute di `src/app` dan logika fitur di `src/features`.
3. Gunakan token di `src/theme` untuk warna dan jarak.
4. Jalankan `npm run typecheck` dan `npm run lint`.
5. Buat pull request dengan ringkasan perubahan dan langkah verifikasi.

## Perubahan API

Selaraskan perubahan kontrak dengan backend. Perhatikan alur retry checkout dan penggunaan kuota promo ketika mengubah pemesanan.

## Aset

Simpan gambar yang dipakai aplikasi di `assets`. Gunakan nama yang menjelaskan fungsi gambar.
