# Backend Supabase

Direktori ini berisi konfigurasi lokal, migration SQL, RPC bisnis, Edge MCP, dan
test database. Pada baseline peninjauan 25 Oktober 2026 terdapat 70 migration
source dan 33 tool/RPC bisnis. Hitungan source bukan pemeriksaan applied history
production terkini; bukti versi dicatat di [operations](../docs/operations.md).

## Peta implementasi

- `migrations/`: riwayat schema, validator, helper, RPC, RLS, dan grant. Pertahankan
  migration yang sudah diterapkan; perubahan berikutnya memakai file baru.
- `functions/mcp/`: entrypoint aktif, API key dan owner, transport, schema,
  serta handler tipis yang meneruskan operasi ke RPC `api`.
- `functions/deno.json` dan `deno.lock`: dependency/runtime Edge yang dikunci.
- `tests/database/` dan `tests/fixtures/`: regresi serta fixture lokal.
- `seed.sql`: saat ini no-op; registry niche `trivia` dikelola migration.

`functions.mcp` sudah enabled pada `config.toml`. `verify_jwt=false` di gateway
memungkinkan discovery/challenge mencapai middleware aplikasi, yang tetap
memeriksa token, owner, dan workspace. Schema bisnis Data API adalah `api`;
lokasi tabel di `public` bukan izin caller membaca tabel langsung.

Host loopback `functions/batch_a_server.ts` menjalankan Edge untuk tes lokal.
Migration 20261220120000 menutup akses langsung ke 33 RPC bisnis bagi
anon, authenticated, service_role dan cp_mcp_edge. Dispatcher memanggilnya
melalui cp_mcp_guard.

## Panduan kerja

- [Arsitektur dan peta SQL/test](../docs/architecture.md).
- [Aturan domain](../docs/domain.md) dan [kontrak tool](../docs/tool-contracts.md).
- [Setup stack/migration lokal](../docs/development.md).
- [Cakupan suite dan full gate](../docs/testing.md).
- [Verifikasi runtime, deployment, dan pemulihan](../docs/operations.md).

Test database/harness dapat menulis dan membersihkan fixture. Gunakan stack lokal
disposable; pengujian positif irreversible tidak diarahkan ke data owner production.

## Izin CR-064 pada fixture lokal

Pemeriksaan pg_roles, has_function_privilege dan has_any_column_privilege
sesudah migration 20261219122000 mengonfirmasi ketiga role NOLOGIN, tanpa
BYPASSRLS dan tanpa SELECT langsung auth.users.

| Role | Akses | RPC bisnis langsung |
| --- | --- | --- |
| cp_key_admin | Metadata, penerbitan, pencabutan. Digest hanya saat insert. | 0 |
| cp_mcp_edge | Hanya internal.mcp_verify_v1 dan internal.mcp_dispatch_v1. Tanpa akses kolom key atau workspace. | 0 |
| cp_mcp_guard | Pemilik dua fungsi privat, pemanggil current_auth_uid_v1 dan mcp_account_active_v1, kolom key dan workspace terbatas RLS. UPDATE label untuk FOR SHARE ditutup WITH CHECK false. | 33 |

Sediakan login server tersendiri NOINHERIT yang hanya dapat mengambil role
cp_mcp_edge. Jangan berikan keanggotaan guard atau admin ke login ini.
Login admin memakai cp_key_admin secara terpisah. Migration tidak membuat
login ataupun menyimpan password. Bandingkan ACL lagi pada target sebelum rilis.
