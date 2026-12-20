# Panduan operasi production

> Snapshot publik disanitasi: identifier QA/release dan tautan ChatGPT privat memakai alias. Isi naskah, skor, revision, content hash dan verdict dipertahankan. Hash fixture yang tercantum adalah hash bukti asli lokal; hash snapshot publik ada pada [indeks redaksi](editorial/reference-dna-public-evidence.md).

Panduan ini menjelaskan cara memastikan identitas runtime, merilis perubahan,
memulihkan layanan, dan menelusuri masalah. Untuk pekerjaan lokal baca
[development](development.md); untuk pemilihan gate dan batas durasi baca
[testing](testing.md). Izin deployment dan perubahan data tetap mengikuti
[AGENTS.md](../AGENTS.md) serta keputusan pemilik untuk tindakan yang tepat.

**Tanggal peninjauan:** baseline 27 Oktober, cutover CR-059 3 November, readback rilis
CR-062 14 November 2026. Tabel versi memuat bukti deployment aktual task 10; command
prosedur di bawah tetap bersyarat dan tidak memberi otorisasi baru.

## 1. Satu ringkasan versi, dengan sumber bukti yang jelas

CR-064 sudah terpasang dalam versi transisi v42. Penutupan akses lama perlu G4 dan deploy tersendiri. Lihat [hasil pengujian](live-test/results.md) dan urutan penutupan di bagian akhir. Tabel berikut menyimpan riwayat rilis sebelumnya.

Pemilik menyatakan project sudah digunakan di production. Source dan bukti lokal
yang tersedia perlu dibedakan dari pemeriksaan live terbaru. Pembaruan runtime
4 November 2026 dirangkum dalam [laporan cutover](../openspec/changes/archive/2026-11-05-cutover-trivia-v2-only/final-report.md)
dan [bukti host/cleanup QA](../openspec/changes/archive/2026-11-05-cutover-trivia-v2-only/task-5.4-host-qa-results.md):

| Komponen             | Yang dapat dirujuk sekarang                                                                                                                                      | Batas bukti                                                                                        |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Source backend rilis 14 November | Exact G4 `90a16e1abb76defb5c55e0f3c4f9b1880cc8e71f`; [run43571709067](https://github.com/milyarderpro/content-producer/actions/runs/43571709067) aggregate PASS12m29s | DB 33 file/238 kasus tanpa skip; [hasil/rilis task 10](editorial/configurable-profiles/task-10-results.md). SHA dokumentasi sesudahnya dipisahkan |
| Paket plugin, readback 14 November | PRIVATE Content Producer **0.5.8**,15/15 file runtime dan compatibility overlay cocok melalui Plugin Creator; identity/audience/app binding tetap | Koneksi existing di-refresh; sesi/discovery 33tool tersedia. QA minimal LIVE config2 publish/Page/save/revise/readback PASS sesudah fix148. Identity/app binding tetap |
| Paket plugin historis 6 November | PRIVATE Content Producer **0.5.7**, release `QA-RELEASE-10c52114aae7`; source kandidat `8069bb1bfd03316700e0dca9cfb4c6c8e880229a`, readback 15 source files + overlay sesuai | LIVE retest 6 November 2026: **10/10 D6 PASS sesudah repair terarah**, lima format dan output batch lulus; plan tetap completed 5/5. [Laporan/batas bukti](editorial/reference-dna-d6-retest-0.5.7-2026-11-06.md). PR #137 OPEN/CI PASS; Issue #134–#136 closed. FAIL lama tetap historis; tidak mengklaim first-pass atau factual certification baru |
| Edge `mcp`, 14 November | **v40 ACTIVE**, verify_jwt=false;26/26 file provider identik source G4; hanya mcp dideploy | [Readback final](editorial/configurable-profiles/task-10-final-live.json); config2 draft revision2/checks PASS; fix145 config1 tetap historis; frontend tidak dideploy |
| Database, 14 November | **94 migration**, latest `20261112142435`; hosted catalog pin source/ACL PASS; 7 tabel existing count/hash utuh pada cutoff awal (16 tabel terverifikasi pada rilis awal) | Lima Page existing tetapconfig1; ditambah1Page QA config2/1draft/2fact. Total6Page/54post/330fact. Backup privat CLI terverifikasi, restore belum diuji, PITR/physical backup tidak tersedia. Batas cakupan pada [hasil task 10](editorial/configurable-profiles/task-10-results.md) |
| Gate historis CR-049 | Kandidat `1a4e755a48f3c77eb557b931fd6bd99d5e1b24fd`, [run 39768822314](https://github.com/milyarderpro/content-producer/actions/runs/39768822314)                | Record pada CR-049; jangan menempelkan exact-SHA PASS tersebut ke HEAD yang berbeda                |
| Gate CR-050          | Backend SHA `be7ce5455863d3c51f4cfdd9ec6c9263e837ede3`, [run 40364895835](https://github.com/milyarderpro/content-producer/actions/runs/40364895835) **SUCCESS** | Gate lokal terisolasi; bukan bukti deployment atau retest live                                     |
| Frontend             | Tracker merekam hosting production; source memakai `auth-frontend/`, build `dist/`, Git auto-deployment dimatikan                                                | Deployment aktif, environment, dan flag hosted sekarang belum diperiksa                            |
| Kampanye live | CUT-V2-HOST-01 PASS LIVE: satu draft v2 melalui ChatGPT + get_post, cleanup terarah dan readback nol | Hasil v1/Issue #26 tetap historis; belum semua 31 tool LIVE |

Sumber: [log live](live-test/results.md),
[CR-049](decisions/2026-10-22-cr-049-get-post-source-evidence-null-preservation.md),
[CR-050](decisions/2026-10-26-cr-050-trivia-source-error-diagnostics.md),
[tracker historis](../archive/plans/implementation-plan.md#16-phase-tracker), dan
[audit cleanup](cleanup-audit.md). Perbarui tabel ini hanya dengan bukti yang dapat
ditelusuri; cantumkan kapan diperiksa, bukan sekadar menaikkan nomor versi.

### Format catatan runtime/rilis

Pembaruan plugin-only 5 November 2026 untuk evaluasi CR-061 tercatat pada
[readback release 0.5.0–0.5.6](editorial/reference-dna-plugin-release-2026-11-05.md).
Baseline 0.4.0 dan QA host 4 November dipertahankan di laporan cutover. Source
0.5.6 memakai base lokal `413121c` + diff plugin; tidak mengubah backend SHA atau bukti G4. [Review 6 November](editorial/reference-dna-review-2026-11-06.md) membedakan first-pass, repair terarah, reuse output historis dan saved-copy.

Catat di Issue/PR operasional yang sesuai, tanpa credential:

```text
Waktu pemeriksaan dan operator:
Target Supabase/project ref serta frontend yang dikonfirmasi:
Backend source SHA dan bundle/deployment yang terbukti:
Migration source vs applied history, drift, dan hasil audit:
Plugin source SHA/version, archive hash, release ID dan app binding:
Frontend source SHA/deployment ID dan konfigurasi publik yang ditinjau:
Gate/check: SHA, URL run, status selesai, dan scope:
Backup/recovery point serta versi rollback yang tersedia:
Izin tindakan dan scope perubahan:
Verifikasi setelah perubahan dan batas bukti:
```

## 2. Verifikasi runtime sebelum mengambil tindakan

1. Pastikan akses owner, identitas project production yang sudah ada, domain
   frontend, serta lingkungan yang dituju. Jangan memilih project dari nama
   folder lokal; project `triviaku` yang dikecualikan bukan target pengganti.
2. Baca metadata deployment provider, bundle/source yang tersedia, versi plugin,
   dan history migration melalui akses yang berhak. Jika hanya sebagian data
   terlihat, tulis bagian yang belum dapat dibuktikan.
3. Cocokkan resource URL MCP, issuer Auth, owner, app binding, dan configuration
   security. Jangan menyalin token/key atau nilai secret ke hasil pemeriksaan.
4. Jika pemeriksaan hosted diizinkan, bedakan health/metadata/discovery dari
   bisnis Read. `get_account_profile({})`, `get_workspace_context({})`, dan
   `list_pages` dipakai untuk memeriksa owner/workspace sesuai workflow live.
5. Jika source dan runtime berbeda atau history tidak dikenal, hentikan rencana
   perubahan itu dan telusuri perbedaannya. Jangan memakai reset, `migration repair`,
   atau SQL ad-hoc untuk membuat history tampak cocok.

Health tidak membuktikan login atau write berhasil. Schema yang dilihat ChatGPT
bisa merupakan snapshot lama; periksa metadata pada chat baru setelah refresh
koneksi yang sama bila diperlukan. Referensi LT-016 merekam masalah ini tanpa
perlu membuat plugin atau koneksi kedua.

## 3. Menyiapkan rilis sesuai risiko

- Mulai dari Issue dan PR fokus. Tentukan komponen mana yang dirilis: migration,
  Edge, frontend, atau paket plugin; jangan merilis komponen lain karena kebetulan
  berada dalam repository yang sama.
- Tetapkan candidate SHA dan scope, periksa Git diff, serta estimasikan seluruh
  CI sebelum push/PR/dispatch. Untuk gate yang diizinkan dan diperkirakan
  lebih dari 10 menit, mulai/dispatch, catat SHA/URL/status sementara, lalu
  hentikan pemantauan chat; run berjalan bukan PASS.
- Perubahan migration/RLS/grant/identity/owner/write permission/business RPC
  memerlukan **satu full gate PASS pada exact SHA kandidat final** sebelum
  deployment yang diotorisasi. **Sebelum PR #105 merge**, gate yang berlaku
  adalah legacy CR-020/044 (termasuk urutan focused OAuth/owner dan Inspector).
  **Setelah merge**, gunakan **CR-052 G4 release gate manual exact-SHA** dari
  `main` dengan committed exact config: source/frontend, dua stack terisolasi
  (**satu reset per shard**), MCP **20 file/138 kasus**, Inspector **33 valid/33 invalid**
  serta lima nama v1 absen/ditolak dan owner denial di shard 1, DB **35 file/242 kasus**
  untuk kandidat CR-064 (angka cutover CR-059 sebelumnya historis),
  audit, migration history/DB lint, **advisors terpisah**, cleanup, dan
  **aggregate PASS** pada SHA final; cek URL serta report aman secara manual
  sesuai [prosedur §9](#9-release-gate-g4-manual-dan-rollback-issue-104).
  Workflow legacy dan `pnpm run test-all` tetap **rollback**, bukan gate rilis
  utama setelah merge. Tidak ada required status context otomatis; PASS CI
  atau dokumen ini **tidak memberi izin deployment**.
- Dokumentasi dan paket-only memakai light/focused checks. Reuse gate backend
  hanya jika source terpasang, migration, konfigurasi security, dan dependency
  runtime yang relevan tetap identik; catat backend SHA dan SHA paket/dokumen
  secara terpisah.
- Periksa kompatibilitas antara schema database dan versi Edge/frontend/plugin
  yang masih aktif. Tetapkan urutan rilis dan target rollback yang benar-benar
  kompatibel, bukan sekadar versi yang lebih lama.

CI passing, merge PR, dan izin deployment adalah hal berbeda. Deployment juga
tidak memberi izin menjalankan operasi bisnis production sebagai smoke test.

## 4. Migration dan Edge Function

Bagian ini dijalankan hanya sesudah target, gate, backup yang diperlukan, serta
otorisasi operator/pemilik terpenuhi. Baca `--help` versi yang dipin sebelum
command yang belum dikenal. Login/link/secret dilakukan melalui mekanisme aman;
password, token, dan connection string tidak dimasukkan ke command contoh.

### Migration pada project terkonfirmasi

`SUPABASE_PROJECT_REF` pada contoh adalah ref publik target yang **sudah
dikonfirmasi**, diberikan sebagai environment proses. `--linked` bukan bukti
bahwa checkout terhubung ke target yang benar.

```sh
pnpm exec supabase migration list --help
pnpm exec supabase db push --help
```

Setelah memastikan ref tidak kosong dan target benar:

```sh
pnpm exec supabase migration list --linked --project-ref "$SUPABASE_PROJECT_REF"
pnpm exec supabase db push --linked --project-ref "$SUPABASE_PROJECT_REF" --skip-vault --dry-run
```

Tinjau daftar migration yang akan diterapkan, urutan, serta kesesuaiannya dengan
source/gate. `--skip-vault` membatasi alur ini agar tidak menyinkronkan Vault dari
config; perubahan Vault, roles, atau seed bukan bagian implisit rilis migration.
Dry-run bukan bukti backup, keamanan, maupun keberhasilan apply.

Hanya setelah hasil tersebut sesuai dan izin apply tersedia:

```sh
pnpm exec supabase db push --linked --project-ref "$SUPABASE_PROJECT_REF" --skip-vault
```

Baca ulang history dan audit hosted yang relevan setelah apply. Pertahankan file
migration lama dan jalankan perubahan dari source yang sudah diuji. Fixture/seed
test tidak diikutkan ke production. Jika ada history asing atau apply parsial,
telusuri dahulu dan gunakan perbaikan yang direview, bukan reset production.

### Edge dari source kandidat yang sudah lolos

```sh
pnpm exec supabase functions deploy --help
```

Sesudah izin deployment function dan kompatibilitas database dikonfirmasi:

```sh
pnpm exec supabase functions deploy mcp --project-ref "$SUPABASE_PROJECT_REF" --no-verify-jwt --use-api --import-map supabase/functions/deno.json
```

Nama `mcp` ditulis eksplisit agar deployment tidak mencakup semua function.
Flag gateway tersebut mempertahankan discovery/challenge aplikasi; middleware
tetap memvalidasi API key dan owner. Jangan menambahkan `--prune`, mengganti mode auth,
atau mengaktifkan grant pilot sebagai bagian tak tercatat dari deploy.

Verifikasi versi/source bundle provider dan configuration, health/discovery,
penolakan akses tanpa izin, serta owner Read yang diotorisasi. Catat hasilnya
terpisah. Migration-only tidak otomatis membutuhkan redeploy Edge bila dependency
dan kontrak yang berlaku memang tidak berubah, seperti rollout CR-049.

## 5. Frontend dan paket plugin

### Frontend autentikasi

Konfigurasi source hosting memakai root `auth-frontend/`, build `pnpm run build`,
dan output `dist/`. `git.deploymentEnabled=false` pada `vercel.json` berarti push
Git tidak boleh dianggap otomatis memperbarui frontend. Verifikasi setting
provider aktual dan deploy hanya dengan otorisasi yang sesuai.

Build memasukkan dua variabel publik: `VITE_SUPABASE_URL` dan
`VITE_SUPABASE_PUBLISHABLE_KEY`. Verifikasi rewrite/header, direct refresh route,
login, consent approve/deny, logout, redirect yang dibatasi, dan pesan error aman
pada browser. Izin menguji login tidak mencakup business Write.

Route `/phase-9-5` dan callback/pilot memiliki flag server-side tersendiri.
Status OFF dalam catatan lama bukan bukti setting sekarang. Jangan mengaktifkan
`PHASE95_ENABLED`/`PHASE95_WRITE_ENABLED` sebagai jalan pintas pengujian biasa.

### Plugin PRIVATE (historis, tidak diperlukan untuk MCP)

Periksa kandidat/filelist/hash terhadap source, lalu ZIP yang benar-benar akan
diunggah, manifest version, dan daftar 15 file kandidat CR-061 0.5.0 yang diizinkan
(baseline 0.4.0 memiliki 13 file). CI mengambil nama
ZIP/artefak dari versi manifest. Nama file saja tetap bukan bukti versi terpasang
atau kesamaan byte; gunakan manifest dan hash nyata dari kandidat yang diperiksa.
Build source/kandidat saja tidak memperbarui bukti release terpasang pada tabel bagian 1;
hasil editorial preview dan saved-copy tetap memerlukan evaluasi task 5–6.

Update plugin PRIVATE yang sudah ada, dengan satu app owner OAuth `mcpku2`.
Pertahankan `.app.json`; paket sekarang tidak menyertakan `mcp.json`/`.mcp.json`
atau credential OAuth. Generator No-auth lama hanya referensi/regresi, bukan
koneksi kedua atau jalur operasi production normal.

Catat archive hash/release ID, baca ulang versi/binding yang terpasang, refresh
metadata koneksi jika schema berubah, lalu verifikasi pada chat baru dengan plugin
yang benar. Instalasi sukses belum membuktikan setiap tool atau business Write
berhasil; pilih retest yang benar-benar terdampak.

## 6. Backup dan pemulihan

Catat kemampuan backup/PITR yang benar-benar tersedia, recovery point terbaru,
operator berwenang, target pemulihan, dan batas kehilangan data/waktu yang diterima
pemilik. Jika backup terkelola tidak mencukupi, tentukan ekspor konsisten yang
aman di luar repository dan buktikan dapat dipulihkan pada lingkungan terisolasi
sesuai risiko sebelum perubahan data berisiko.

Backup database tidak otomatis mencakup seluruh Auth configuration, file Storage,
Edge deployment, secret, frontend, atau paket plugin. Catat cakupan, checksum,
retention, serta prosedur pengembaliannya. Jangan mencatat restore rehearsal
sebagai PASS jika hanya memiliki file dump.

| Komponen             | Pendekatan pemulihan                                                                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Edge/frontend        | Kembalikan deployment/source yang sudah diverifikasi dan kompatibel dengan schema sekarang; periksa ulang akses dan fungsi terdampak           |
| Database             | Utamakan forward-fix yang direview; restore hanya berdasarkan backup/recovery point yang sah dan keputusan pemilik atas dampak kehilangan data |
| Plugin               | Kembalikan release/paket yang dikenal dan cocok dengan backend, lalu periksa binding/schema pada host                                          |
| Auth/security config | Pulihkan nilai melalui pengelola konfigurasi yang berhak, dengan bukti setting dan penolakan akses yang sesuai                                 |

Jangan membatalkan migration dengan SQL destruktif atau `db reset --linked` sebagai
rollback rutin. Mengembalikan source saja belum membuktikan state pulih. Catat
verifikasi setelah recovery dan hal yang masih belum berfungsi.

## 7. Menelusuri masalah tanpa menebak akar sebab

| Gejala                          | Bukti awal yang diperiksa                                                                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Host tidak melihat schema baru  | Versi/binding plugin, katalog backend, refresh koneksi yang sama, dan signature pada chat baru                                  |
| HTTP 200 tetapi tool gagal      | `isError`, `structuredContent.error`, urutan pemanggilan, serta lapisan MCP/RPC                                                 |
| `DATABASE_UNAVAILABLE`          | Respons terlalu besar/tidak cocok schema, jaringan/RPC, dan reproduksi fixture; bukan otomatis database mati                    |
| `OWNER_ACCESS_REQUIRED`         | Owner tervalidasi, workspace aktif, resource/audience, dan context tool call; jangan membuka akses untuk menghilangkan error    |
| Draft dikatakan gagal tersimpan | Tool terakhir yang sungguh terpanggil, payload/error yang disanitasi, dan state readback; dedup Read bisa berhenti sebelum save |
| CAS atau operation key conflict | State terkini dan maksud operasi asli; jangan membuat key/versi pengganti diam-diam                                             |
| Metrik kosong atau ditolak      | Status publikasi, periode, sumber/definisi, dan data yang memang tersedia                                                       |

Log aplikasi sengaja dibatasi; jangan menyalakan pencatatan raw token, request body,
SQL, atau sumber privat untuk diagnosis cepat. Gunakan bukti yang disanitasi dan
reproduksi terisolasi. Jika memakai log/provider API untuk diagnosis Supabase,
periksa dokumentasi resminya dan akses yang sesuai sebelum menggunakannya.

## 8. Status dan batas bukti historis

Phase 10 tetap `Complete — Pilot-ready`; Phase 11 diparkir dan final AC-001..014
tetap PENDING menurut record historis. Status pemakaian production sekarang tidak
mengubahnya menjadi PASS. MAN-01..09 dan `procedure-v1` tetap dipertahankan;
MAN-10..11 adalah validasi opsional pasca-MVP menurut CR-027.

CR-048 menerima trace owner OAuth langsung MAN-03/04 bersama bukti binding/read
plugin yang sudah ada. Trace baru ChatGPT dengan parent-plugin terpilih untuk
write spesifik itu tidak direkam. MAN-05/06 membuktikan plan tiga slot, bukan
ambang tujuh post/tujuh hari AC-007/008. Rincian ada di
[acceptance evidence](../archive/docs/phase-10/acceptance-evidence.md) dan
[manual results](../archive/docs/phase-10/manual-results.md).

Percobaan lama Issue #26 terhenti pada `trivia_find_similar_facts`; reserve/save
tidak dipanggil menurut trace ringkas yang tersedia. Payload asli belum lengkap,
jadi kesamaan akar sebab dengan LT-016 tidak dianggap terbukti. Retest LT-016
sudah PASS menurut log lokal; E2E draft baru masih BLOCKED pada record tersebut.
Jangan mengulang write lama untuk mengisi celah bukti tanpa scope baru yang tepat.

Pengujian/remediasi baru mengikuti [Live Test & Fix](live-test/README.md),
[matriks](live-test/test-matrix.md), dan [log](live-test/results.md), bukan memulai
ulang checkpoint. Source/CLI telah ditinjau pada task dokumentasi. Task 6 juga
memeriksa akses/proteksi GitHub dan riwayat CI; runtime live, backup capability,
serta setting hosted tetap belum dibaca ulang pada cleanup ini dan perlu
diperiksa dalam pekerjaan operasional yang benar-benar diotorisasi.

## 9. Release gate G4 manual dan rollback (Issue #104)

**Efektif sejak merge [PR #105](https://github.com/milyarderpro/content-producer/pull/105)**
ke `main` pada `ca5c43597af97c95ea9eaa87876237fd2d45e10c` (31 Oktober 2026).
[CR-052](decisions/2026-10-29-cr-052-full-backend-gate-equivalence.md)
menjadikan workflow G4 manual exact-SHA jalur rilis backend normal;
CR-020/044 legacy tetap tersedia untuk rollback. Tidak ada izin
deployment, hosted OAuth atau production business Write.

Bukti formal Actions pada `a64a55ebb1e3c76112cd211724c2eb6bc256699a`:
[#41072354433](https://github.com/milyarderpro/content-producer/actions/runs/41072354433)
**PASS 9m41s**,
[#41074001136](https://github.com/milyarderpro/content-producer/actions/runs/41074001136)
**PASS 9m43s**, dan
[#41157962349](https://github.com/milyarderpro/content-producer/actions/runs/41157962349)
**PASS 9m50s**. Run ketiga mengesahkan source 12/91, DB shard 1
19/97 dan shard 2 22/85, aggregate PASS: total 41 file/182 kasus DB,
MCP 15 file/82, authenticated Inspector 33 valid/33 invalid +
owner denial, migration/history, DB lint, advisors lokal terpisah,
RLS/grant/ACL/fixture audit dan cleanup PASS.
Lokal pada SHA sama **PASS 18m50s** seluruh tahap tetapi label
**`DIAGNOSTIC_CONFIG_OVERLAY`**, **bukan** formal exact-config.

**Prosedur pemeriksaan rilis yang berlaku sekarang:**

1. Tetapkan exact SHA final `main`, diff, tool pin, config,
   manifest/lock/input/partisi, lalu pilih runner Actions ephemeral
   unlinked. Tidak boleh memakai production credential/stack.
2. Dispatch **manual**
   [`backend-gate-candidate.yml`](../.github/workflows/backend-gate-candidate.yml)
   dari `main` dengan `candidate_sha` 40 hex sama dengan
   `github.sha` dan `git rev-parse HEAD`. Actions harus memakai
   **committed exact config**, tanpa overlay.
3. Terima release evidence hanya jika source/frontend, kedua
   database shard 17+18 dan **aggregate PASS** di SHA tepat, report
   lengkap dan hash cocok; untuk kandidat CR-064 total DB **35 file/242 kasus**
   (17+18 file, 162+80 kasus) tanpa skipped, MCP **20 file/138 kasus**,
   Inspector **33 valid/33 invalid** + lima nama v1 absen/ditolak + owner denial.
   Angka cutover CR-059 33/132, 17/114 dan 31/31 tetap historis. Migration/history,
   DB lint **dan local security advisors terpisah**, audit katalog
   RLS/grant/default ACL/fixture before/after/final serta cleanup
   semuanya PASS. Simpan hanya laporan teredaksi/artifact aman.
4. Lokal memakai overlay PC hanya untuk `project_id` dan port;
   label `DIAGNOSTIC_CONFIG_OVERLAY` **diagnostik saja**, meskipun
   PASS. Jika security config, migration, fixture, suite atau SHA
   berbeda, **fail-closed** dan blok rilis; jangan menggantikan
   formal Actions dengan PASS lokal.
5. **Tidak ada required status context atau branch protection**
   yang mengotomatiskan gate manual ini. Operator memeriksa URL,
   SHA, job source, dua shard, aggregate dan artifact sendiri.
   Perubahan required checks memerlukan keputusan/izin terpisah.
   Bukti fixture tidak menyatakan deployment, hosted owner OAuth,
   atau live business Write PASS.

**Rollback:** workflow
[`backend-technical-gate.yml`](../.github/workflows/backend-technical-gate.yml)
dan `pnpm run test-all` tetap utuh. Bila kandidat gagal, salah
SHA, stage/advisors/aggregate hilang atau beda security input,
**blok deployment**, minta keputusan rollback, jalankan full gate
legacy pada SHA final yang disetujui di stack ephemeral dan simpan
bukti aman. Pulihkan entrypoint/required checks melalui prosedur
terpisah bila nanti telah dikonfigurasi; jangan reset/migrasi
database production untuk rollback workflow.

### Remediasi resolusi runtime G4 — CR-060

Run [41839544747](https://github.com/milyarderpro/content-producer/actions/runs/41839544747)
pada `916f3cd76c43a85a2f350357ce900abcc885a081` **FAIL aggregate** karena
Node source/shard memakai 24.22.2/24.22.1/24.22.0. Komponen PASS tidak memberi
izin rilis. [CR-060](decisions/2026-11-04-cr-060-g4-single-runtime-resolution.md)
menetapkan satu resolver bounded per run dan output exact untuk seluruh job;
actual-version equality, hash, dua shard, advisors serta seluruh kontrol
tetap wajib. G4 pengganti [41854239512](https://github.com/milyarderpro/content-producer/actions/runs/41854239512)
pada final main `37fbbbeb0a0c628d9c5e628b21b5f804a4df9501` **aggregate PASS 8m51s**.
Rilis/reset dan QA host berikutnya dibuktikan terpisah pada [laporan akhir
cutover](../openspec/changes/archive/2026-11-05-cutover-trivia-v2-only/final-report.md); run gagal lama
tetap FAIL.

## Administrasi API Key CR-064

Acuan [MCP-KEY-01](decisions/2026-12-19-cr-064-mcp-api-key-access.md).
Perintah ini memerlukan migration CR-064 dan otorisasi admin pada target.
Jangan gunakan di production sebelum rilis dan persetujuan. Key yang terbit
di database tidak membuktikan bahwa Edge atau agent sudah bisa terhubung.

Dari terminal privat tanpa rekaman, muat MCP_KEY_ADMIN_URL dan
MCP_OWNER_USER_ID dari penyimpanan rahasia. Gunakan URL PostgreSQL tanpa
parameter query, login khusus yang dapat SET ROLE cp_key_admin dan UUID owner
yang diverifikasi. Akses admin lintas owner hanya untuk operator tepercaya.
Jangan berikan akses admin kepada Edge atau agent. Koneksi non-loopback
memerlukan TLS dengan sertifikat tepercaya. Jangan memasukkan secret ke
perintah, repo, chat atau tangkapan layar.

```sh
pnpm exec tsx scripts/mcp-keys.ts list
pnpm exec tsx scripts/mcp-keys.ts create hermes read
pnpm exec tsx scripts/mcp-keys.ts create muse read
pnpm exec tsx scripts/mcp-keys.ts rotate <ID_PUBLIK_LAMA>
pnpm exec tsx scripts/mcp-keys.ts revoke <ID_PUBLIK_LAMA>
```

Ganti placeholder dengan public_id dari list. Jalankan satu langkah setiap
kali. create memerlukan label dan izin eksplisit. Gunakan read untuk uji.
owner mencakup operasi sensitif dan memerlukan keputusan terpisah. Tanpa
tanggal key tetap berlaku sampai dicabut. Tanggal opsional sesudah profil
berformat YYYY-MM-DDTHH:mm:ssZ (UTC, masa depan).

create dan rotate hanya menampilkan rahasia satu kali. Simpan langsung ke
penyimpanan secret client. rotate mempertahankan profil serta tanggal kedaluwarsa
dan membiarkan key lama aktif. Uji baca dengan pengganti dahulu, lalu revoke ID
lama. Pastikan list menunjukkan revoked dan coba kembali akses baca setiap
client. Bila key bocor, cabut segera sebelum mengganti, tinjau riwayat
berdasarkan ID publik dan pastikan sesi lama ditolak. Jika keluaran hilang
atau koneksi terputus, periksa list dan cabut key yang tidak bisa dipulihkan
sebelum menerbitkan ulang. Jangan memulihkan nilai key dari database.

## CR-064 · Urutan penutupan akses lama

Kandidat akhir memerlukan G4 baru pada SHA main yang tepat.
Verifikasi backup dan pemulihan, lalu jadwalkan jendela pemeliharaan.
Pasang Edge yang hanya menerima key. Segera terapkan migration penutupan
33 RPC dengan `--skip-vault`. Verifikasi penolakan JWT di Edge dan akses
langsung melalui Data API, serta uji ulang akses baca. Jika akses lama
masih berhasil, hentikan rilis dan amankan jalur tersebut.

Konfigurasi lokal mematikan OAuth server, registrasi dinamis dan hook.
Jangan menjalankan config push menyeluruh pada proyek hosted. Inventaris
20 Desember menemukan enam client OAuth dengan callback ChatGPT, lokal
dan proyek. Periksa pemakai bersama dan kebutuhan sesi sebelum perubahan
hosted. Hentikan pendaftaran khusus MCP dahulu, lepaskan referensi hook
dari konfigurasi Auth, lalu verifikasi token dan refresh layanan lain.
Pertahankan fungsi SQL selama masih dirujuk atau pemakainya belum jelas.
Jangan hapus akun, sesi atau callback bersama. Simpan hasil per layanan
terpisah dari deployment Edge.
