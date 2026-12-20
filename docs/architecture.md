# Arsitektur Content Producer

Panduan ini menjelaskan susunan project dan tempat mencari implementasinya.
Baca berikutnya: [domain dan aturan bisnis](domain.md), lalu
[kontrak tool](tool-contracts.md).

**Acuan peninjauan:** baseline `d6e7fe83ea006931f85624c4d60486f92ab3438c`
(25 Oktober 2026) dan perubahan source CR-059 (3 November 2026). Dokumen ini menjelaskan kode yang tersedia, bukan pemeriksaan
deployment langsung. Versi terpasang dan batas bukti dicatat di
[audit cleanup](cleanup-audit.md#2-baseline-yang-dapat-direproduksi).
Kontrak frozen dan keputusan yang diterima tetap berlaku; panduan ini membantu
membacanya, bukan mengganti kontrak secara diam-diam.

**Kandidat CR-062, 13 November 2026:** katalog editorial dan resolver config2
menambah dua tabel berscope workspace serta dua facade owner OAuth, menjadi
33 tool. Schema/config/context/snapshot3 memakai
[`editorial_schemas.ts`](../supabase/functions/mcp/editorial_schemas.ts), sedangkan
aturan serta transaksi tetap SQL. [Kontrak MCP editorial](contracts/trivia-editorial-mcp.md)
menjelaskan perubahan; angka baseline/cutover berikut tetap historis, bukan versi live.

## 1. Produk ini membantu pekerjaan apa?

Content Producer membantu pemilik menyiapkan konten trivia Facebook melalui
percakapan dengan agen AI. Hasilnya berupa draft yang tersimpan, copy untuk Canva,
caption, hashtag, bukti sumber, serta catatan pemeriksaan dan persetujuan.
Pemilik juga dapat menyimpan rencana beberapa konten dan mencatat performa
post yang sudah benar-benar dipublikasikan.

Pembagian pekerjaannya:

- **Agen AI** memahami permintaan, meneliti sumber melalui kemampuan host,
  menilai kesamaan makna fakta, menulis copy, dan memberikan penilaian editorial.
- **Backend** menjaga identitas, kepemilikan data, kontrak, transaksi,
  aturan penggunaan ulang fakta, revision, serta bukti pemeriksaan.
- **Pemilik** memilih sasaran dan menyetujui tindakan yang memerlukannya,
  termasuk persetujuan atas konten tertentu.

Project belum menyediakan penerbitan otomatis ke Facebook, pembuatan video Canva,
pengambilan analitik Facebook, atau proses generasi yang terus berjalan di latar
belakang. Jadwal yang disimpan adalah jadwal internal, bukan antrean publikasi
Facebook. Backend tidak memanggil OpenAI API untuk membuat konten.

## 2. Gambaran hubungan komponen

Pemilik memilih agen dan profil key. Agen mengirim permintaan MCP melalui
HTTPS. Edge memverifikasi key, lalu dispatcher privat menjalankan RPC
sesuai izin dan workspace. Instruksi editorial berada di sisi agen.

## 3. Peta direktori dan tanggung jawab

| Lokasi                                           | Peran saat ini                                                                         | Mulai membaca dari                                                                                                                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plugin/`                                        | Paket ChatGPT historis, terpisah dari server  | [SKILL.md](../plugin/skills/content-producer/SKILL.md) dan [plugin.json](../plugin/plugin.json)                                                                                    |
| `supabase/functions/mcp/`                        | HTTP, API key/owner, transport MCP, schema input/output, dan adapter ke RPC              | [index.ts](../supabase/functions/mcp/index.ts), lalu `edge.ts`, `http.ts`, `registry.ts`                                                                                           |
| `supabase/migrations/`                           | Riwayat pembentukan tabel, validator, RPC, izin, dan aturan transaksi                  | Nama fungsi `api.<nama_tool>` dan helper yang dipanggilnya; periksa juga migration lanjutan                                                                                        |
| `supabase/tests/database/`                       | Regresi database melalui jalur RPC, concurrency, izin, serta aturan bisnis             | Test dengan nama domain yang sedang diubah                                                                                                                                         |
| `auth-frontend/`                                 | Halaman login, consent/deny, logout, dan pesan kesalahan aman                          | [src/app.js](../auth-frontend/src/app.js), `auth.js`, `routes.js`, `vercel.json`                                                                                                   |
| `scripts/`                                       | Pemeriksaan project, packaging, lingkungan lokal, dan harness pengujian                | [check.ts](../scripts/check.ts), [test-all.ts](../scripts/test-all.ts), [plugin-package.ts](../scripts/plugin-package.ts)                                                          |
| `tests/`                                         | Pemeriksaan lintas komponen, paket plugin, instruksi editorial, dan inventaris kontrak | [vitest.config.ts](../vitest.config.ts) dan file `tests/*.test.ts`                                                                                                                 |
| `supabase/tests/fixtures/`, `dataset-reference/` | Data acuan pengujian dedup dan asal-usul contoh                                        | [manifest dedup](../supabase/tests/fixtures/trivia/dedup-v1/manifest.json)                                                                                                         |
| `plans/`                                         | Kontrak frozen dan pengarah ke sejarah; sebagian masih menjadi input test              | [Indeks kontrak](../plans/README.md), [tool inventory](../plans/tool-inventory.md), [database design](../plans/database-design.md), [module contract](../plans/module-contract.md) |
| `docs/decisions/`                                | Alasan perubahan kontrak dan penjelasan keputusan yang melengkapi baseline             | Peta keputusan pada bagian 8                                                                                                                                                       |

**Bentuk kode sekarang berbeda dari rancangan folder awal.** Scaffold kosong
`supabase/functions/_shared/` telah dibersihkan. Aturan domain yang sudah berjalan
terutama berada di SQL dan handler dalam `mcp/`, bukan pada sebuah framework modul
dinamis di `_shared/modules/`.

## 4. Perjalanan satu pemanggilan tool

1. Edge memerlukan Bearer key sejak initialize, termasuk untuk daftar tool.
2. Server memeriksa owner dan workspace aktif. Profil read dapat melihat 33
   descriptor dan menjalankan 12 tool baca. Profil owner juga dapat menulis.
3. Handler memeriksa input. Dispatcher memeriksa kembali key sebelum
   menjalankan operasi di database. RLS dan aturan domain tetap berlaku.

## 5. Susunan data dan batas keamanan

| Schema     | Isi dan batasnya                                                                                                              |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `public`   | Tabel bisnis, seperti workspace, Page, plan, post, dan fakta. Nama `public` bukan berarti caller boleh membaca tabel langsung |
| `api`      | RPC bisnis yang diizinkan. Inilah schema bisnis pada konfigurasi Data API project                                             |
| `internal` | Validator, ledger, rate limit, reservasi, serta riwayat operasi. Tidak menjadi schema RPC publik                              |
| `auth`     | Identitas dan mekanisme autentikasi yang dikelola Supabase                                                                    |

Migration membangun privilege dan RLS yang membatasi caller ke jalur yang
ditentukan. Role `content_producer_api_owner` memiliki kewenangan terbatas; detail
privilege fungsi dan helper tetap harus dilihat pada migration dan audit katalog.
Keberadaan RLS tidak menjadi alasan membuka grant langsung ke tabel atau helper.

Gateway memakai `verify_jwt=false` agar Edge menangani API key.
Migration 20261220120000 menutup akses langsung ke 33 RPC bisnis bagi
caller Data API, termasuk pengguna dengan JWT yang valid.

## 6. Layanan autentikasi terpisah

Frontend OAuth dan fungsi hook dipertahankan untuk kemungkinan pemakai
bersama. Keduanya tidak diperlukan agen. Lihat [inventaris CR-064](decisions/2026-12-19-cr-064-inventory.md).

## 7. Menemukan tempat perubahan fitur

| Perubahan yang diinginkan                                    | Bagian yang ditelusuri                                                                                                                                                  |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cara AI memilih tool, meninjau sumber, atau menyajikan hasil | `plugin/skills/content-producer/` dan test plugin; periksa apakah perubahan menyentuh kontrak                                                                           |
| Field input/output atau respons MCP                          | Handler kelompok tool, `schemas.ts`, `foundation.ts`, dan test MCP; cocokkan dengan RPC                                                                                 |
| Aturan status, reservasi, reuse, jadwal, atau transaksi      | Fungsi `api.*` dan helper `internal.*` dalam migration, lalu test database domain terkait                                                                               |
| Login/consent/redirect                                       | Source frontend dan test Node; kode middleware jika dampaknya sampai identitas MCP                                                                                      |
| Niche baru                                                   | Kontrak modul, registry niche, schema config/payload, renderer, quality checks, persistence, dan fixture baru; jangan menganggap seluruh niche menggunakan trivia facts |
| Keamanan atau izin owner                                     | Seluruh rantai token → workspace → RPC → privilege/RLS, termasuk test penolakan lintas owner                                                                            |

Cari semua definisi dan perubahan lanjutan suatu fungsi di migration, bukan hanya
file pertama yang membuatnya. Pertahankan migration yang sudah diterapkan.
Langkah berikutnya dijelaskan pada [development](development.md),
[testing](testing.md), dan [operations](operations.md).

### Titik masuk SQL dan regresi per domain

Tabel ini memberikan titik awal penelusuran, bukan pernyataan bahwa definisi awal
tidak pernah diperbarui oleh migration berikutnya.

| Area                               | Titik masuk implementasi                                                                                                                                                                       | Contoh regresi yang relevan                                                                                                                                                                                                                                                   |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identitas, ledger, rate limit      | [Security kernel](../supabase/migrations/20261010132708_phase_5_security_kernel.sql) dan perbaikan setelahnya                                                                                  | [api-security-kernel.test.ts](../supabase/tests/database/api-security-kernel.test.ts)                                                                                                                                                                                         |
| Page dan pembuatan plan            | [Page/plan writes](../supabase/migrations/20261011052125_phase_5_3_page_and_content_plan_writes.sql)                                                                                           | [api-page-plan-writes.test.ts](../supabase/tests/database/api-page-plan-writes.test.ts)                                                                                                                                                                                       |
| Claim dan pemulihan plan           | [Plan lifecycle RPCs](../supabase/migrations/20261011101753_phase_5_4_plan_lifecycle_rpcs.sql)                                                                                                 | [api-plan-lifecycle.test.ts](../supabase/tests/database/api-plan-lifecycle.test.ts), [api-plan-concurrency.test.ts](../supabase/tests/database/api-plan-concurrency.test.ts)                                                                                                  |
| Registrasi/reservasi fakta         | [Trivia registration/reservation RPCs](../supabase/migrations/20261011131505_phase_5_5_trivia_registration_reservation_rpcs.sql)                                                               | [api-trivia-v2-read.test.ts](../supabase/tests/database/api-trivia-v2-read.test.ts)                                                                                                                                                                                               |
| Reverify/correction                | [Trivia correction RPCs](../supabase/migrations/20261011131507_phase_5_5_trivia_reverification_correction_rpcs.sql)                                                                            | [api-trivia-v2-maintenance.test.ts](../supabase/tests/database/api-trivia-v2-maintenance.test.ts)                                                                                                                                                                                     |
| Renderer, save, revise, reschedule | [Renderer dan quality](../supabase/migrations/20261011164409_phase_5_6_renderer_and_quality.sql), [post write RPCs](../supabase/migrations/20261011164415_phase_5_6_post_write_rpcs.sql)       | [core-primitives-and-validators.test.ts](../supabase/tests/database/core-primitives-and-validators.test.ts), [api-trivia-v2-save.test.ts](../supabase/tests/database/api-trivia-v2-save.test.ts), [api-trivia-v2-lifecycle.test.ts](../supabase/tests/database/api-trivia-v2-lifecycle.test.ts) |
| Approval sampai arsip              | [Lifecycle RPCs](../supabase/migrations/20261012045018_phase_5_7_lifecycle_rpcs.sql)                                                                                                           | [api-trivia-v2-lifecycle.test.ts](../supabase/tests/database/api-trivia-v2-lifecycle.test.ts), [api-trivia-v2-lifecycle.test.ts](../supabase/tests/database/api-trivia-v2-lifecycle.test.ts)                                                                                        |
| Metrik dan insights                | [Pencatatan metrik](../supabase/migrations/20261012072242_phase_5_8_record_post_performance.sql), [metrics reads](../supabase/migrations/20261012072243_phase_5_8_metrics_read_completion.sql) | [api-metrics.test.ts](../supabase/tests/database/api-metrics.test.ts), [api-metrics-insights.test.ts](../supabase/tests/database/api-metrics-insights.test.ts)                                                                                                                |

## 8. Peta keputusan penting

| Topik                                                 | Acuan                                                                                                                                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope produk dan pemisahan core/niche                 | [PRD](../plans/PRD.md), [kontrak modul](../plans/module-contract.md)                                                                                                                                          |
| Identitas fakta dan arah perbandingan                 | [CR-005](decisions/2026-10-09-comparison-direction-candidate-contract.md), [FIX-37](decisions/2026-10-21-fix-37-sql-ontology-mcp-reconciliation.md)                                                           |
| Claim dan pemulihan plan                              | [CR-011](decisions/2026-10-11-phase-5-4-plan-lifecycle-reconciliation.md)                                                                                                                                     |
| Reservasi dan koreksi fakta                           | [CR-012](decisions/2026-10-11-phase-5-5-trivia-rpc-reconciliation.md)                                                                                                                                         |
| Revisi, hash, snapshot, dan reschedule                | [CR-013](decisions/2026-10-11-phase-5-6-post-write-reconciliation.md)                                                                                                                                         |
| Approval, warning, publikasi, dan arsip               | [CR-014](decisions/2026-10-12-phase-5-7-lifecycle-reconciliation.md)                                                                                                                                          |
| Metrik dan batas penarikan kesimpulan                 | [CR-015](decisions/2026-10-12-phase-5-8-metrics-reconciliation.md)                                                                                                                                            |
| Gate perubahan backend dan penggunaan ulang bukti SHA | [CR-020](decisions/2026-10-15-phase-9-10-risk-based-mvp-acceptance.md), [CR-044](decisions/2026-10-20-phase-10-gate-order-and-backend-sha-reuse.md), serta aturan estimasi CI dalam [AGENTS.md](../AGENTS.md) |
| Config ID dan presisi timestamp                       | [CR-046](decisions/2026-10-20-phase-10-4-generation-context-config-id.md)                                                                                                                                     |
| Pelestarian `null` saat membaca bukti sumber          | [CR-049](decisions/2026-10-22-cr-049-get-post-source-evidence-null-preservation.md)                                                                                                                           |

Dokumen keputusan menyimpan keadaan pada saat ditulis. Bagian berstatus pending
tidak boleh dianggap sebagai keadaan live sekarang tanpa membaca bukti lanjutan.
Jika kontrak dan implementasi tidak cocok, catat konflik dan rujuk keputusan yang
relevan; jangan menyelesaikannya hanya dengan mengubah panduan ini.

## Gate rilis backend yang berlaku

Setelah merge [PR #105](https://github.com/milyarderpro/content-producer/pull/105)
pada `ca5c43597af97c95ea9eaa87876237fd2d45e10c`,
[CR-052](decisions/2026-10-29-cr-052-full-backend-gate-equivalence.md)
menetapkan `.github/workflows/backend-gate-candidate.yml` sebagai gate rilis
**manual exact final SHA `main`**: source, dua shard database terisolasi
17+18 (35 file/242 kasus untuk kandidat CR-064) dan aggregate PASS;
46 file/221 kasus merupakan inventaris historis. CR-020/044 tetap mengikat
kontrol keamanan. Gate tidak otomatis diwajibkan branch protection;
`backend-technical-gate.yml`/`pnpm run test-all` adalah legacy/rollback.
Lihat [testing](testing.md) dan [operations](operations.md).

## Jalur key CR-064 (kandidat akhir)

```text
Header Bearer cp_... -> Edge -> digest SHA-256 + owner dari konfigurasi
  -> SET LOCAL ROLE cp_mcp_edge -> internal.mcp_verify_v1
  -> profil izin + workspace aktif + ID publik key
  -> handler MCP -> internal.mcp_dispatch_v1 -> verifikasi ulang + FOR SHARE
  -> panggilan statis api.* -> RLS + operation_ledger.mcp_key_id
```

Fungsi verifikasi mengambil owner dari key, mencocokkannya dengan owner
server, mengabaikan sub bawaan dan membangun klaim hanya untuk transaksi
tersebut. Helper privat mcp_account_active_v1 hanya mengembalikan boolean
dari auth.uid(), status blokir dan penghapusan akun. Workspace wajib aktif.
Role guard tidak bisa membaca auth.users langsung. Lock key berlaku sampai
transaksi selesai sehingga pencabutan berlaku untuk request berikutnya.
Setiap pemanggilan bisnis memeriksa key lagi, tanpa cache identitas.
Lihat [izin DB](../supabase/README.md).
