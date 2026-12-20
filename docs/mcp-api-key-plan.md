# Rencana migrasi Content Producer MCP ke API Key

**Status transisi** · [Rilis dan bukti LIVE](live-test/results.md) mencatat
Hermes dan client HTTPS independen PASS. Pemilik melewati pengujian aplikasi
Muse (SKIPPED). Acuan awal di bawah menjelaskan kondisi sebelum rilis.
Untuk operasi hari ini tetap ikuti
[operations](operations.md). Dokumen ini tidak memberi izin deploy, mencabut
akses, mematikan layanan, atau mengubah data production.

## 1. Hasil akhir yang diinginkan

Pemilik memasukkan URL HTTPS dan satu API Key per agent ke penyimpanan rahasia
client. Client mengirim `Authorization: Bearer <API_KEY>` pada setiap request MCP.
Tidak ada login email, password, browser, atau refresh OAuth bagi agent.
Client harus mendukung remote MCP melalui Streamable HTTP dan header Bearer kustom.
Dukungan MCP saja belum menjamin fitur tersebut tersedia.

- Satu endpoint yang sama, satu owner dan workspace yang sama. Pertahankan
  33 tool (12 Baca, 21 Tulis), nama, versi input/output, error bisnis dan transaksi.
- API Key menjadi satu-satunya jalur setelah perpindahan terverifikasi.
  Tidak ada akses bisnis anonim atau mode cadangan otomatis ketika key gagal.
- Pertahankan identitas pemilik di Supabase, RLS, batas workspace, aturan
  persetujuan, dedup, operation key, revision/hash, claim dan audit.
- Tidak menambah tool panduan, profil agent, skill, fitur editorial, atau
  pengelolaan key melalui MCP. Paket `plugin/` dan proyek `external/**`
  tetap di luar pekerjaan ini.

## 2. Mengapa perubahan harus sampai ke database

[edge.ts](../supabase/functions/mcp/edge.ts) dan
[http.ts](../supabase/functions/mcp/http.ts) mengizinkan penemuan katalog tanpa
token. Panggilan tool tanpa login dapat menghasilkan HTTP 200 berisi permintaan
login khusus host. [foundation.ts](../supabase/functions/mcp/foundation.ts)
meneruskan JWT pengguna ke PostgREST. [Pemeriksaan identitas SQL](../supabase/migrations/20261011071839_harden_phase_5_3_snapshot_context.sql)
membaca identitas dari `auth.uid()`, role dan `client_id`. API Key mentah
tidak dapat menggantikan JWT di PostgREST.

Risiko kedua ada di luar endpoint. Schema `api` diekspos melalui Data API
dan sejumlah RPC memberikan EXECUTE ke `authenticated`. Mematikan halaman
login saja belum membuktikan token lama tidak bisa memanggil RPC langsung.
Inventaris semua caller dan tutup jalur lama saat perpindahan final.

## 3. Usulan desain yang harus disahkan lewat change record

### Pengelolaan key

- Buat key acak kriptografis dengan prefix `cp_` dan 32 karakter acak base64url
  (24 byte acak). Tampilkan sekali secara lokal, tanpa menyimpannya di log,
  riwayat perintah, laporan CI, URL atau file repo. Simpan hanya digest SHA-256
  untuk verifikasi dan ID publik terpisah untuk audit.
- Tabel privat `internal.mcp_api_keys` menyimpan ID unik, digest unik, nama agent,
  owner, profil izin, waktu dibuat, kedaluwarsa opsional dan waktu dicabut.
  Default tanpa kedaluwarsa sesuai kebutuhan pribadi. Gunakan satu sumber status
  dari waktu pencabutan dan kedaluwarsa. Jangan mencatat key atau digest di audit.
- Usulkan perintah admin lokal `create`, `list`, `rotate`, `revoke` lewat
  `scripts/mcp-keys.ts`. Akses admin terpisah dari key agent. Tampilkan metadata
  aman saja. Key hilang diganti, bukan dipulihkan. Rotasi membuat key baru,
  menguji akses baca, lalu mencabut key lama. Jika bocor, cabut segera.
- Tetapkan izin eksplisit saat penerbitan. Usulan awal `read` dan `owner`.
  Semua tool baru ditolak sampai diklasifikasikan. Key owner bisa menjalankan
  tindakan sensitif. Nilai `explicit_approval: true` dari agent sendiri tidak
  membuktikan persetujuan manusia. Sebelum memberi akses tulis otomatis,
  sepakati pembatasan tindakan sensitif dan uji penolakan di server.

### Jalur request dan identitas

1. Edge membatasi ukuran request, memeriksa Origin bila ada, menerima satu header
   Bearer yang valid, membatasi percobaan gagal dan menyamarkan rahasia di log.
   Hanya health minimal dan OPTIONS yang boleh publik. Lindungi initialize,
   notifikasi, daftar tool dan panggilan tool. Untuk key hilang, rusak, dicabut
   atau kedaluwarsa gunakan 401 generik dengan tantangan Bearer. Izin kurang
   menghasilkan 403, gangguan verifikasi 503, pembatasan laju 429.
2. Usulan utama berupa koneksi DB khusus berizin minimum dari Edge ke fungsi
   privat pemeriksa key dan pemanggil RPC. Role koneksi hanya boleh menjalankan
   fungsi tersebut. Jangan gunakan role admin, service role atau koneksi pilot
   sebagai jalur bisnis. Buktikan dukungan koneksi, pool dan latensi di fixture.
3. Fungsi privat memeriksa digest, status, owner aktif, workspace dan izin tool
   dalam transaksi pemanggilan. Ambil owner dan ID key dari hasil verifikasi.
   Tolak identitas dari body, header tambahan atau argumen agent. Cocokkan
   workspace yang diminta dengan milik owner. Jangan mempercayai ID key saja.
4. Bangun konteks transaksi lokal yang kompatibel dengan pemeriksaan SQL dan
   `auth.uid()`. Gunakan ID publik key sebagai identitas client audit. Uji
   pembacaan kolom historis `oauth_client_id` tanpa menulis ulang riwayat.
   Panggil hanya RPC dan parameter yang dipetakan eksplisit, dengan tipe tepat
   termasuk JSONB dan timestamp enam digit mikrodetik. Jangan menyusun SQL
   bebas dari nama tool. Konteks harus hilang setelah commit maupun rollback.
5. Bila memakai fungsi `SECURITY DEFINER`, batasi pemilik fungsi, kunci
   search_path, cabut EXECUTE publik, gunakan nama schema lengkap dan pastikan
   role tidak dapat melewati RLS. Uji akses langsung melalui Data API, termasuk
   JWT lama, role anonim, key salah dan workspace lain. Hentikan migrasi bila
   kesetaraan kontrol belum terbukti. Jangan mengaktifkan `fixed-pilot`.

## 4. Urutan implementasi dan daftar file

Nama file baru di bawah adalah usulan. Setiap tahap harus menyertakan tes dan
pembaruan dokumentasi yang relevan dalam PR yang sama.

### Tahap A — Bekukan acuan dan kontrak

- [ ] Buat Issue dan change record di `docs/decisions/` serta proposal, desain,
  delta spesifikasi dan tasks di `openspec/changes/decouple-mcp-from-chatgpt/`.
  Catat penggantian kewajiban owner OAuth, mixed discovery, pilot dan bukti
  gate frontend. Tinjau CR-021, CR-031, CR-032, CR-042, CR-052, CR-059 dan CR-062.
- [ ] Sesuaikan lewat delta `openspec/specs/trivia-draft-workflow/spec.md` dan
  `content-data-reset/spec.md` terkait OAuth. Tinjau `tool-diagnostics` dan
  `trivia-fact-library` hanya untuk batas kontrak MCP. Jangan ubah instruksi
  editorial atau menulis ulang keputusan historis.
- [ ] Rekam katalog, schema, annotation, error dan hasil akses owner/non-owner
  pada fixture. Verifikasi dukungan header Bearer pada kedua jalur wajib. Periksa
  konfigurasi hosted, pemakai OAuth lain, role, grants, hook dan rencana pulih
  dengan izin yang sesuai. Jangan menganggap source sebagai bukti deployment.

### Tahap B — Tambah jalur key tanpa memutus koneksi lama

- [ ] Tambah migration berurutan di `supabase/migrations/` untuk tabel privat,
  role dan izin, verifikasi, pemetaan identitas serta pemanggilan RPC terbatas.
  Pisahkan migration pencabutan akses lama ke tahap final. Jangan edit migration lama.
- [ ] Tambah `scripts/mcp-keys.ts`, tes admin di `tests/mcp-keys.test.ts`,
  `supabase/tests/database/mcp-api-keys.test.ts` dan `mcp-rpc-access.test.ts`.
  Uji dari database kosong dan upgrade snapshot tersanitasi.
- [ ] Di `supabase/functions/mcp/`, ubah `auth.ts` untuk verifikasi key dan
  konteks request. Tambah `rpc.ts` untuk adapter DB terbatas. Pindahkan akses
  bisnis dari `foundation.ts` dan pemeriksaan workspace dari `edge.ts` ke
  jalur ini. Handler tetap tipis. Jaga output dan error yang dibaca client.
- [ ] Ubah `index.ts`, `edge.ts`, `http.ts` untuk autentikasi per request.
  Selama transisi bedakan jenis kredensial secara tegas. Key gagal tidak
  boleh dicoba ulang sebagai OAuth atau pilot. Tetap tutup mode pilot.
- [ ] Perbarui `supabase/config.toml`, `.env.example` dan dokumentasi secret.
  Karena `verify_jwt = false`, pastikan autentikasi Edge berjalan sebelum
  seluruh operasi MCP. Jangan menaruh nilai secret di contoh.

### Tahap C — Bersihkan kontrak MCP

Semua nama TypeScript berikut relatif terhadap `supabase/functions/mcp/`.

- [ ] `transport.ts`, `server.ts`, `registry.ts` — gunakan respons SDK,
  hapus penyesuaian profil OpenAI, alur kerja editorial dan reservasi v1.
  Pertahankan instruksi teknis, validasi, diagnosticInput dan annotation standar.
  Bandingkan schema dan ukuran respons sebelum melepas pemadatan.
- [ ] `foundation.ts`, `page_plan.ts`, `plan_claim.ts`, `plan_recovery.ts`,
  `post_base.ts`, `post_edit.ts`, `post_approval.ts`, `post_publication.ts`,
  `post_metrics.ts`, `trivia_v2.ts`, `trivia_correction.ts`, `editorial_catalog.ts`
  — hapus deklarasi OAuth berulang dan cabang pilot setelah perpindahan.
  Pertahankan `get_account_profile` dan kedua tool katalog editorial.
- [ ] `diagnostics.ts` dan penyaring di `foundation.ts` — cegah kebocoran key,
  digest, header, DSN dan identitas internal di hasil tool, error serta log.
  Pertahankan pembacaan evidence v1 `chatgpt` di `post_base.ts`. Jalur v2
  menggunakan kontrak terpisah dan tidak perlu mengganti data historis.
- [ ] Periksa `supabase/functions/deno.json` dan regenerasi `deno.lock` setelah
  import lama hilang. Hapus hanya dependensi yang terbukti tidak dipakai.

### Tahap D — Tes, audit dan CI sebelum setiap rilis

- [ ] Ubah `auth_test.ts`, `transport_test.ts`, `foundation_test.ts` dan fixture
  semua `*_test.ts` yang memakai RequestContext lama. Ganti cakupan
  `oauth_production_test.ts` dan `pilot_db_test.ts` dengan `api_key_test.ts`
  dan `rpc_test.ts` sebelum menghapus tes lama. Pertahankan tes penolakan v1
  di `trivia_fact_test.ts` dan `trivia_v2_cutover_check.ts` tanpa import pilot.
- [ ] Ubah `supabase/functions/batch_a_server.ts`, `scripts/phase-6-1-http-smoke.ts`,
  `scripts/phase-6-13.ts` dan bila perlu `scripts/inspector-input.mjs`. Jalankan
  Inspector terhadap jalur nyata dengan key fixture sementara. Pastikan key
  tidak masuk argumen proses, log atau artefak. Bersihkan fixture saat gagal.
- [ ] Tinjau `supabase/tests/database/` terutama `api-security-kernel.test.ts`,
  `api-read-rpcs.test.ts`, `api-page-plan-writes.test.ts`, tes lifecycle,
  metrics, helper identitas dan `oauth-resource-audience-hook.test.ts`.
  Tambah bukti akses lama ditolak setelah hook pensiun. Audit tabel, role,
  ACL dan RLS baru di `scripts/trivia-v2-catalog.sql`, `trivia-v2-catalog-audit.ts`
  dan `trivia-v2-catalog-controls.ts`. Perbarui `trivia-v2-catalog-pin.json`
  hanya sesudah meninjau setiap perubahan katalog dan hash.
- [ ] Sinkronkan `package.json`, `scripts/check.ts`, `smoke-test.ts`,
  `gate-runner.ts`, `gate-db-shards.json`, `gate-suite-manifest.json` dan
  `mcp-catalog-inventory.ts` bila struktur registry berubah. Hitung ulang
  cakupan dari file aktual. Ubah `pnpm-lock.yaml` hanya bila dependensi berubah.
- [ ] Sesuaikan `tests/{foundation,gate-runner,gate-suite-manifest,workflow-config,workflow-change-classification,trivia-draft-v2-contracts}.test.ts`
  dan tinjau `tests/fixtures/tool-errors-v2.ts`. Uji deteksi rename/delete
  dan dependensi lintas path. Periksa required checks sebelum mengubah
  `.github/workflows/{ci,backend-gate-candidate,backend-technical-gate}.yml`.
  Pertahankan workflow legacy dan `scripts/test-all.ts` untuk pemulihan.
  Jangan menghapus gate frontend sebelum penggantinya disahkan.

### Tahap E — Peralihan dan penghapusan bersyarat

Lakukan hanya sesudah key baru terbukti bisa digunakan dan jalan pemulihan
diuji. Buat kandidat rilis final tersendiri untuk pembersihan.

| Target | Tindakan dan syarat |
| --- | --- |
| `supabase/functions/mcp/{pilot_db,pilot_write,pilot_write_10_4}.ts` | Hapus setelah pengganti dan tes setara tersedia, keputusan rollback baru disahkan serta semua import dipindah. Buang flag pilot dan grant MAN khusus pilot dari runtime tanpa menghapus bukti historis. |
| `supabase/functions/mcp/catalog_schema.ts` | Hapus hanya jika katalog SDK lolos uji kedua jalur wajib dan tidak ada pemakai. Pindahkan helper khusus tes ke fixture jika masih dibutuhkan. |
| `supabase/functions/mcp/trivia_fact.ts` | Kandidat kode v1 di luar registry. Pastikan tidak ada pemakai, lalu hapus beserta pengecualian nama file di tes kontrak. Pertahankan tes penolakan kelima tool lama. |
| `supabase/functions/mcp-probe/` dan `.github/workflows/hosted-oauth-probe.yml` | Pensiunkan setelah memastikan tidak ada pemakai lain. Hapus konfigurasi probe dan job terkait di light CI bersamaan. Inventaris deployment terpisah. |
| `auth-frontend/` | Hapus seluruh paket termasuk callback, route pilot, build dan tes hanya jika tidak ada pemakai OAuth lainnya. Bersihkan referensi di script, CI, `.gitignore`, `eslint.config.mjs` dan contoh environment. |
| `supabase/config.toml` dan migration baru | Lepas OAuth server, registrasi dinamis dan hook khusus MCP setelah memastikan scope proyek. Cabut akses langsung lama, uji penolakan token lama, baru pensiunkan fungsi hook yang tak dipakai. Jangan menghapus akun owner. |
| `edge.ts`, `http.ts`, `auth.ts`, `transport.ts` | Hapus validasi JWT OAuth lama, discovery anonim, metadata OAuth, respons login HTTP 200, mode transisi dan variabel yang sudah tidak dibaca. Pastikan tidak ada fallback ketika konfigurasi hilang. |

Penghapusan file lokal tidak mematikan hosting. Catat secara terpisah penonaktifan
frontend, callback, client OAuth, secret, workflow dan probe hosted yang khusus
untuk MCP. Pastikan setiap tindakan berizin dan tidak mengganggu layanan lain.
Jangan menghapus paket plugin, tes paket, `plans/`, arsip, migration lama,
catatan MAN, hasil QA atau input audit historis demi menghilangkan kata OAuth.

### Tahap F — Dokumentasi dan audit akhir

- [ ] Perbarui `README.md`, `AGENTS.md`, `supabase/README.md`,
  `docs/{README,architecture,domain,tool-contracts,development,testing,operations}.md`
  dan `docs/live-test/{README,test-matrix,results}.md`. Pisahkan petunjuk
  aktif, hasil baru dan bukti historis. Catat cara menerbitkan, menyimpan,
  menguji, merotasi dan mencabut key serta menangani kehilangan akses.
- [ ] Telusuri import, dependency, environment, job, path dan link tersisa
  untuk `mcpku2`, `openai/profile`, `securitySchemes`, `fixed-pilot`,
  `MCP_AUTH_MODE`, `auth-frontend`, `mcp-probe` dan OAuth. Jelaskan setiap
  referensi yang masih sah. Jangan melakukan penggantian teks massal.
- [ ] Setelah implementasi, ubah status rencana ini dan tautkan keputusan,
  Issue, PR, SHA kandidat, hasil CI serta status LIVE yang disanitasi.

## 5. Kriteria penerimaan dan rilis

| Pemeriksaan | Bukti yang wajib tersedia |
| --- | --- |
| Koneksi | Hermes dan client HTTPS independen diuji terpisah dengan key baca, tanpa browser. Verifikasi initialize, daftar 33 tool, profil dan pembacaan workspace. Catat BLOCKED jika client tidak mendukung header. |
| Izin | Key invalid, dicabut, kedaluwarsa, key baca untuk tulis, owner lain, workspace lain, token lama serta RPC langsung ditolak. Pencabutan berlaku pada request berikutnya, termasuk koneksi yang sudah terbuka. |
| Isolasi | Dua key bersamaan tidak bertukar identitas. Rollback, reuse koneksi pool, konflik revision, replay operation key, claim dan rotasi diuji. Key A dicabut tanpa mengganggu B. |
| Kontrak | Inspector 33 input valid dan 33 invalid, lima nama v1 absen dan ditolak, owner denial. Uji simpan, baca ulang, revisi, config1/2, JSONB, timestamp dan audit pada fixture terisolasi. Tidak ada Write production untuk pembuktian. |
| Kebersihan | Instalasi bersih dan upgrade berhasil. Tidak ada key di log, artefak, snapshot atau Git. Tidak ada import mati, jalur login lama aktif, referensi CI putus, atau perubahan data historis. |

**Urutan rilis.** Ikuti [testing](testing.md) dan [CR-052](decisions/2026-10-29-cr-052-full-backend-gate-equivalence.md).
Sebelum setiap run, catat SHA, scope, riwayat dan estimasi durasi. Jalankan
`pnpm run check`, tes fokus, review diff dan light CI. Source acuan mencatat
18 file/132 kasus MCP dan 33 file/238 kasus DB di manifest. Rekonsiliasi angka
dengan source dan keputusan baru tanpa melemahkan pemeriksaan. Karena menyentuh
identitas, migration dan grant, setiap kandidat backend yang akan dideploy
memerlukan satu G4 Actions manual di main pada SHA persis dengan config committed,
dua shard, reset bersih per shard, audit sebelum/sesudah, lint, security advisors,
cleanup, Inspector, hash laporan cocok dan aggregate PASS tanpa skip.
Jika estimasi melebihi 10 menit, setelah run berizin dimulai laporkan sekali
SHA, URL, estimasi dan status, lalu tunggu `lanjutkan` sesuai panduan repo.

**Pemulihan.** Sebelum perpindahan, simpan baseline rilis terverifikasi, inventaris
izin dan backup privat yang sudah diuji pemulihannya. Bila satu client gagal,
jangan mencabut koneksi lama. Bila terjadi kebocoran, cabut key terdampak.
Bila isolasi owner gagal, tutup akses terdampak dan hentikan rilis. Untuk
kegagalan setelah pencabutan grant, gunakan prosedur pemulihan yang sudah diuji
untuk pasangan versi DB dan Edge, termasuk migration koreksi bila diperlukan.
Jangan membuka akses anonim atau menimpa data baru dari backup lama.
Deployment, pencabutan dan pemulihan masing-masing memerlukan izin tersendiri.
