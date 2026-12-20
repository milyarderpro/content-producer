# Dokumentasi pengembang dan AI

## Mulai memahami project

Panduan berikut ditulis dalam bahasa Indonesia. Nama tool, field, status, dan path
tetap mengikuti kode agar mudah ditelusuri oleh pemilik maupun AI.

1. [Arsitektur](architecture.md) — tujuan produk, hubungan komponen, alur request,
   peta kode, dan titik masuk implementasi serta test.
2. [Domain dan aturan bisnis](domain.md) — arti data, lifecycle, fakta, reservasi,
   kualitas, plan, jadwal, dan metrik.
3. [Kontrak tool](tool-contracts.md) — peta 33 tool, konvensi input/output,
   pengecualian bootstrap, dan pemulihan error.
4. [Development](development.md) — setup lokal, konfigurasi, dan pola pengembangan fitur.
5. [Testing](testing.md) — cakupan command, test fokus, gate CI, dan estimasi durasi.
6. [Operations](operations.md) — identitas runtime, rilis, backup, pemulihan, dan diagnosis.
7. [Rencana migrasi MCP ke API Key](mcp-api-key-plan.md) — rancangan perubahan,
   daftar file dan syarat pensiun OAuth. Lihat [status rilis](live-test/results.md).

Panduan ini merangkum source dan keputusan yang dirujuk; bukan bukti bahwa setiap
perubahan source sudah terpasang di production. Kontrak frozen pada `plans/`
beserta keputusan perubahan yang diterima tetap menjadi acuan teknis.

SHA pada header panduan adalah baseline sebelum cleanup. Panduan juga mencakup
perubahan kandidat lokal yang dicatat pada audit; kondisi itu belum otomatis
menjadi commit, workflow GitHub yang sudah aktif, atau versi terpasang.

Instruksi kerja AI yang berlaku ada di [AGENTS.md](../AGENTS.md). Versi source dan
bukti deployment bertanggal dipusatkan di [operations](operations.md), sehingga
nomor versi pada record lama tidak dianggap otomatis sebagai versi live sekarang.

Untuk mulai merencanakan fitur, lihat
[contoh penelusuran perubahan](development.md#7-contoh-penelusuran-perubahan):
metadata Read, format trivia, niche baru, dan penyajian hasil plugin.

## Kontrak editorial kandidat CR-062

- [MCP config2 dan katalog](contracts/trivia-editorial-mcp.md): 33 tool saat CR-062,
  schema Page/context/plan/post, diagnostics dan inventaris gate.
- [Page/resolver](contracts/trivia-page-editorial-profiles.md),
  [renderer](contracts/trivia-render-config2.md),
  [snapshot](contracts/trivia-post-editorial-snapshots.md), dan
  [batch](contracts/trivia-config2-plan-batch.md) menjelaskan kontrak SQL/core.
- [Bukti task 7](editorial/configurable-profiles/task-7-results.md) memisahkan
  LOCAL/FIXTURE dari formal G4 dan LIVE.
- [Bukti task 8](editorial/configurable-profiles/task-8-results.md): panduan
  config2/paket 0.5.8 dan readback update plugin yang sama, terpisah dari
  refresh host, penerimaan task 9, deployment serta LIVE.

- [Bukti task 9](editorial/configurable-profiles/task-9-results.md): penerimaan
  integrasi teknis lokal per profil, ekstensi data-only dan inventaris runtime238.
  [Addendum pemilik](decisions/2026-11-13-cr-062-task-9-technical-acceptance.md)
  mengeluarkan review naskah/layout ponsel dari gate.

## Operasional dan bukti

- [Live Test & Fix](live-test/README.md) adalah workflow aktif untuk pengujian
  langsung dan remediasi menurut instruksi repository.
- [Evaluasi editorial trivia](live-test/editorial/README.md) menyiapkan audit tiga
  dataset, Page uji internal, dan prompt draft tersimpan; hasil uji belum tersedia.
- [Matriks pengujian](live-test/test-matrix.md) dan [hasil pengujian](live-test/results.md)
  mencatat cakupan serta batas bukti yang tersedia.
- [Audit cleanup](cleanup-audit.md) mencatat baseline lokal 25 Oktober 2026,
  dependensi, keputusan kandidat file, dan urutan Task 1–7.

- [G1 baseline dan inventaris full gate](gate-optimization/baseline-and-inventory.md) — profil Actions, pemanggilan suite, dan durasi historis.
- [Matriks invariant dan kasus gate](gate-optimization/invariant-matrix.md) — pemetaan cakupan 41 file dan bukti pengganti yang dibutuhkan.
- [CR-052 — gate rilis G4 efektif](decisions/2026-10-29-cr-052-full-backend-gate-equivalence.md) — berlaku sejak [merge PR #105](https://github.com/milyarderpro/content-producer/pull/105) pada `ca5c43597af97c95ea9eaa87876237fd2d45e10c`; workflow manual exact-SHA, legacy untuk rollback.

## Referensi kontrak dan sejarah

- [Lifecycle trivia v2 — P5](contracts/trivia-v2-lifecycle.md) dan
  [CR-056 maintenance versi 2](decisions/2026-11-02-cr-056-versioned-trivia-maintenance.md)
  menjelaskan gate menurut versi konten, CAS publik untuk maintenance, serta
  perbedaan URL canonical/draft dan snapshot historis.
- [Kontrak frozen](../plans/README.md) menjelaskan peran dokumen `plans/` yang
  tetap menjadi acuan dan input test/packaging.
- [Runbook pengembangan lokal](runbooks/local-development.md) menjadi pengarah
  ke panduan development/testing dan referensi baseline historisnya.
- Baris `specified` dalam [acceptance traceability](../plans/acceptance-traceability.md)
  adalah pemetaan requirement frozen, bukan hasil verifikasi implementasi terkini.
- [Dokumen keputusan](decisions/) menjelaskan alasan dan batas perubahan. Status
  yang tercatat harus dibaca sesuai tanggal dan keputusan lanjutannya.
- [Arsip pengembangan](../archive/README.md) memuat indeks 51 rencana/laporan/
  artefak historis beserta lokasi sebelumnya, termasuk tracker fase, procedure-v1,
  dan batas acceptance. Bacaan awal untuk pengembangan tetap panduan di atas.
- Empat input audit Phase 5 dan dua file coverage Phase 8 masih berada pada path
  semula. Snapshot performa A kini berada di fixture history; output test baru
  masuk `artifacts/cr016/`. Penjelasan pembacanya ada di indeks arsip.
