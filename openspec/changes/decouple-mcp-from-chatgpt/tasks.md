# Tasks

Ikuti [desain](design.md) dan [daftar file](../../../docs/mcp-api-key-plan.md).
Setiap tindakan eksternal, rilis, perubahan akses dan data memerlukan izin yang sesuai.
Sebelum CI catat scope, SHA dan estimasi dari riwayat. Ikuti batas pemantauan
10 menit di AGENTS.md. Setiap perubahan TypeScript atau konfigurasi harus
lulus pnpm run check dan tes fokus terkait.

## 1. Kontrak dan acuan

- [x] 1.1 Catat Issue dan keputusan di docs/decisions untuk perubahan owner OAuth, pilot, discovery, izin key, persetujuan tulis dan gate frontend. Verifikasi tiap aturan lama punya pengganti atau alasan dipertahankan sebelum mengubah kontrak.
- [x] 1.2 Inventaris caller Data API, grant, role, hook, frontend dan probe. Catat bukti pemakai bersama, required checks dan daftar komponen khusus MCP yang boleh dipensiunkan.
- [x] 1.3 Rekam katalog dan kasus Inspector fixture sebelum perubahan. Pastikan terdata 33 nama, versi, schema, annotation, lima penolakan v1 dan penolakan non-owner.

## 2. Penyimpanan dan pengelolaan key

- [x] 2.1 Tambah migration privat untuk internal.mcp_api_keys, batas role dan ACL. Uji instalasi bersih, upgrade serta penolakan akses tabel oleh caller umum di mcp-api-keys.test.ts.
- [x] 2.2 Buat scripts/mcp-keys.ts untuk create, list, rotate dan revoke dengan izin eksplisit. Uji di tests/mcp-keys.test.ts bahwa rahasia hanya tampil sekali, key tanpa expiry tetap aktif dan daftar serta log tersanitasi.
- [x] 2.3 Uji reset konten fixture dengan key aktif, dicabut dan kedaluwarsa. Bandingkan ID, izin, tanggal, workspace dan Page sebelum serta sesudah tanpa reset production.
- [x] 2.4 Dokumentasikan administrasi dan penanganan key bocor di docs/operations.md. Jalankan prosedur rotasi di fixture dan buktikan key kedua tetap aktif.

## 3. Identitas transaksi dan RPC

- [x] 3.1 Buat fungsi verifikasi privat dan role koneksi terbatas. Uji owner tidak aktif, identitas palsu, akses tabel langsung, search_path dan RLS dalam mcp-rpc-access.test.ts.
- [x] 3.2 Tambah pemetaan signature terbatas dan adapter rpc.ts. Cocokkan semua 33 operasi dengan registry, tolak nama asing dan uji JSONB, null, array serta mikrodetik dalam rpc_test.ts.
- [x] 3.3 Hubungkan foundation.ts dan pemeriksaan workspace ke adapter key. Uji ulang status key saat eksekusi, read terhadap 21 operasi tulis, akses lintas owner, dua transaksi paralel, rollback dan audit ID publik.
- [x] 3.4 Perbarui docs/architecture.md dan supabase/README.md. Cocokkan diagram identitas dan tabel hak akses dengan audit role serta grants aktual.

## 4. Jalur MCP transisi

- [x] 4.1 Ubah auth.ts, edge.ts, http.ts dan index.ts. Tambahkan tes Bearer, header ganda, Origin, batas ukuran, 401/403/429/503 dan kegagalan key tanpa fallback. Pastikan OAuth transisi masih diuji.
- [x] 4.2 Ubah transport.ts, server.ts, registry.ts dan metadata handler sesuai peta file. Bandingkan katalog key dengan acuan, profil, dua tool editorial, schema dan annotation tanpa openai/profile.
- [x] 4.3 Sanitasi diagnostics.ts, foundation.ts dan keluaran Inspector. Suntikkan rahasia sintetis dalam kegagalan fixture dan pastikan respons, log dan artefak tidak memuatnya.
- [x] 4.4 Perbarui docs/tool-contracts.md, docs/development.md dan .env.example. Verifikasi contoh koneksi melalui client independen tanpa menaruh key di file terlacak.

## 5. Bukti transisi

- [x] 5.1 Adaptasi batch_a_server.ts, phase-6-1-http-smoke.ts dan phase-6-13.ts. Buktikan Inspector 33 valid, 33 invalid, lima nama v1 ditolak dan owner denial. Uji simpan, baca ulang, revisi, CAS, replay, claim dan config1/2 hanya pada fixture.
- [x] 5.2 Tinjau perubahan katalog SQL, ACL dan hash sebelum memperbarui pin, manifest, pembagian shard dan package.json. Uji bahwa drift, skip dan file tes yang hilang menyebabkan gate gagal.
- [x] 5.3 Sesuaikan workflow, tes klasifikasi perubahan dan docs/testing.md. Uji rename/delete, kedua shard, Inspector tepat sekali, audit serta cleanup. Pertahankan workflow legacy dan test-all.
- [x] 5.4 Setelah izin rilis, verifikasi backup privat dan simulasi pemulihan. Catat PR, SHA main dan aggregate PASS G4 exact-config sebelum deployment transisi. Cocokkan migration dan Edge terpasang dengan kandidat.
- [x] 5.5 Catat hasil LIVE terpisah di docs/live-test untuk Hermes dan client HTTPS independen dengan key baca. Wajib lulus initialize, katalog 33 tool, profil dan workspace tanpa browser. Hentikan tahap berikut bila salah satu belum PASS. Catat Muse SKIPPED sesuai keputusan pemilik.

## 6. Peralihan akhir dan pembersihan

- [x] 6.1 Tambah migration penutupan grant lama serta urutan pelepasan hook di supabase/config.toml dan panduan operasi. Uji JWT lama, anon, authenticated langsung dan role Edge tanpa key ditolak sementara jalur key sah tetap bekerja.
- [x] 6.2 Hapus cabang OAuth, pilot, discovery anonim dan metadata lama. Ganti cakupan oauth_production_test.ts serta pilot_db_test.ts sebelum melepas file pilot. Pastikan tes sesi terbuka setelah pencabutan gagal pada request berikutnya.
- [x] 6.3 Pindahkan import pilot dari trivia_v2_cutover_check.ts. Lepas trivia_fact.ts dan catalog_schema.ts hanya bila tidak ada pemakai dan komparasi schema lulus. Verifikasi lima nama v1 tetap ditolak dan evidence historis terbaca.
- [x] 6.4 Pensiunkan auth-frontend, mcp-probe dan hosted-oauth-probe.yml hanya sesuai inventaris dan keputusan gate. Bersihkan script, environment, lint, CI, dependency dan lockfile. Uji instalasi bersih, seluruh gate pengganti dan audit referensi tersisa.
- [x] 6.5 Selaraskan README, AGENTS.md, docs/domain.md, docs/operations.md dan indeks terkait. Tandai bukti lama sebagai historis, periksa tautan dan git diff --check, pastikan plugin dan external tidak berubah.
- [ ] 6.6 Verifikasi kandidat final dengan tes fokus, light CI dan G4 manual exact-SHA tersendiri. Catat URL, hash, dua shard, lint, advisors, audit dan aggregate PASS sebelum rilis berizin.
- [ ] 6.7 Sesudah rilis berizin, uji kembali akses baca Hermes dan client HTTPS independen dan penolakan jalur lama pada runtime terverifikasi. Catat layanan hosted yang dinonaktifkan terpisah, batas bukti dan hasil pemulihan bila diperlukan di docs/live-test/results.md.
