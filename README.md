# FIM Property CRM

CRM internal berbasis Next.js dengan PostgreSQL lokal murni. Backend runtime memakai `pg`, autentikasi lokal berbasis session cookie, dan dokumen privat disimpan di filesystem di luar `public/`.

## Menjalankan lokal

1. Siapkan PostgreSQL dan jalankan [`database/bootstrap-local.sql`](database/bootstrap-local.sql) melalui pgAdmin4 sebagai user `postgres`.
2. Salin `.env.example` menjadi `.env.local`, lalu sesuaikan password koneksi PostgreSQL dan `CRON_SECRET`.
3. Install dependency: `npm install`.
4. Jalankan migrasi: `npm run db:migrate`.
5. Jalankan data demo: `npm run db:seed:local`.
6. Jalankan aplikasi: `npm run dev`.

Panduan lengkap pgAdmin4, hak role, troubleshooting, dan pengujian ada di [`docs/local-postgresql-pgadmin4.md`](docs/local-postgresql-pgadmin4.md).

## Verifikasi

```text
npm test
npm run typecheck
npm run lint
npm run build
```

Seeder lokal aman dijalankan ulang; password demo diambil dari `SEED_DEMO_PASSWORD`.
