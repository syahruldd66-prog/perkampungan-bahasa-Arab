# Perkampungan Bahasa Arab — SMKN 1 Wajo

Starter website full-stack dengan:
- Login peserta dan admin (akun peserta hanya dibuat admin).
- Dashboard monitoring admin, filter kelompok, status akun, detail aktivitas peserta.
- Dashboard peserta dan catatan progres.
- Materi dasar, kamus mufradat, dan AI guru pribadi.
- Database SQLite dan password yang di-hash.

## Kebutuhan
Node.js 20 atau lebih baru dan npm.

## Menjalankan di komputer
1. Ekstrak ZIP ini.
2. Buka terminal pada folder proyek.
3. Jalankan `npm install`.
4. Salin `.env.example` menjadi `.env`.
5. Isi `SESSION_SECRET` dengan string acak yang panjang.
6. Buat admin pertama:
   - Linux/macOS: `ADMIN_USERNAME=admin ADMIN_PASSWORD='password-kuat-minimal-12' npm run create-admin`
   - Windows PowerShell: `$env:ADMIN_USERNAME='admin'; $env:ADMIN_PASSWORD='password-kuat-minimal-12'; npm run create-admin`
7. Jalankan `npm start`.
8. Buka `http://localhost:3000`.

## Mengaktifkan AI
Buat API key pada akun penyedia AI, lalu masukkan `OPENAI_API_KEY` ke `.env` di server. Jangan pernah menaruh API key di file HTML atau membagikannya ke peserta. Model dapat diubah melalui `OPENAI_MODEL`. Restart server setelah mengubah `.env`.

## Deploy online
Deploy ke hosting yang mendukung Node.js dan penyimpanan disk persisten. Pastikan:
- HTTPS aktif.
- `SESSION_SECRET` dan `OPENAI_API_KEY` diatur sebagai environment variables di hosting.
- Folder `data/` berada di persistent volume dan dicadangkan berkala.
- Jangan mengunggah file `.env`, database, atau kredensial ke repositori publik.
- Ganti kredensial admin sementara dan bagikan akun peserta secara pribadi.

## Catatan penting sebelum dipakai resmi
Ini adalah starter yang dapat dijalankan dan dikembangkan, bukan layanan yang sudah online. Perlu uji coba, kebijakan privasi sekolah, backup, pengaturan hosting, dan pemeriksaan keamanan sebelum digunakan dengan data peserta sungguhan. Fitur nilai/kuis dapat diperluas dengan bank soal dan mekanisme penilaian yang disepakati pembina.
