# PJLaundry Mobile

Aplikasi pelanggan PJLaundry untuk katalog layanan, pemesanan, pelacakan, outlet, dan profil. Dibangun dengan Expo, React Native, TypeScript, dan Expo Router.

## Persiapan

Gunakan Node.js 24 dan npm.

```bash
npm ci
cp .env.example .env
```

Isi URL API dan konfigurasi Supabase pada `.env`. Aplikasi memerlukan backend PJLaundry yang sesuai dengan kontrak checkout dan promo.

```bash
npm start
```

Gunakan development build untuk fitur native seperti push notification. Jalankan `npm run android` atau `npm run ios` untuk simulator yang telah disiapkan.

## Struktur

- `src/app` berisi rute Expo Router.
- `src/components` berisi komponen antarmuka bersama.
- `src/features` berisi autentikasi, checkout, profil, dan fitur perangkat.
- `src/services` berisi integrasi API outlet dan ulasan.
- `src/lib` berisi inisialisasi Supabase.
- `src/theme` dan `src/types` berisi token desain dan tipe data.
- `assets` berisi gambar aplikasi.
- `app.json`, `app.config.js`, dan `eas.json` mengatur konfigurasi aplikasi dan build.

## Pengembangan

```bash
npm run typecheck
npm run lint
```

Lihat [panduan kontribusi](CONTRIBUTING.md) dan [arah desain](DESIGN.md).

## Build

Konfigurasi EAS menyediakan profil development, preview, dan production.

```bash
npx eas-cli build --profile preview --platform all
npx eas-cli build --profile production --platform all
```

Pastikan konfigurasi environment pada EAS mengarah ke backend dan Supabase yang sesuai dengan lingkungan rilis. Perbarui konfigurasi proyek EAS dan identitas aplikasi jika menggunakan proyek baru.
