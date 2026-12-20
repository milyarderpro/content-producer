# Design

## Context

Pada source d0d2aad, edge.ts memeriksa JWT dan foundation.ts mengirimnya ke PostgREST. SQL membaca auth.uid(), role dan client_id melalui internal.assert_request_context_v1(). Schema api juga dapat dijangkau melalui Data API. Mengganti header di Edge saja akan merusak identitas transaksi dan menyisakan akses lama. Lihat [proposal](proposal.md) dan [peta file](../../../docs/mcp-api-key-plan.md).

## Goals / Non-Goals

**Goals**

Satu endpoint dengan identitas terpisah per key. Pertahankan semantik RPC, hasil profil, perlindungan data dan bukti audit. Batasi perubahan di handler pada autentikasi, metadata dan adapter.

**Non-Goals**

Tidak mengubah akun Supabase pemilik, riwayat, isi konten, workflow kreatif atau paket plugin. Tidak menjalankan reset. Tidak menganggap setiap client MCP bisa memasang header kustom.

## Decisions

### 1. Key terpisah per koneksi

Admin lokal menggunakan scripts/mcp-keys.ts melalui koneksi khusus admin. Buat 24 byte acak kriptografis, enkode base64url dengan awalan cp_, tampilkan hanya ke terminal interaktif sekali. Simpan digest SHA-256 unik di internal.mcp_api_keys dengan ID publik, label, owner, profil izin, waktu dibuat, kedaluwarsa opsional dan pencabutan. Hitung status dari tanggal. Key bersama menyulitkan pencabutan selektif. Penyimpanan rahasia yang dapat dibaca ulang memperbesar dampak kebocoran.

Usulan profil awal mengikuti rencana repo. Admin memilih read atau owner secara eksplisit. Read mengizinkan hanya 12 operasi baca. Owner mencakup 33 operasi dengan pemeriksaan bisnis yang sama. Terapkan daftar izin tertutup per nama, terpisah dari annotation. Key owner memberi kemampuan luas sehingga hanya diterbitkan bagi client tepercaya. Flag dari agent tidak membuktikan keputusan manusia. Jangan memberikan key owner untuk penulisan otonom tanpa mekanisme persetujuan yang disahkan. Gunakan key read untuk Hermes dan pemeriksaan HTTPS independen. Keduanya harus membuktikan inisialisasi, katalog 33 tool, profil dan workspace tanpa browser. Atas keputusan pemilik, uji aplikasi Muse dilewati (SKIPPED). Hasil ini tidak membuktikan kompatibilitas Muse.

### 2. HTTP dan katalog

Pertahankan Streamable HTTP dan batas ukuran request. Validasi Origin bila ada dan satu header Bearer sebelum katalog, notifikasi atau tool. Batasi laju per sumber tepercaya tanpa menyimpan rahasia. Gunakan 401, 403, 429 dengan Retry-After, dan 503 sesuai [spesifikasi akses](specs/mcp-api-key-access/spec.md). Hilangkan respons login 200 dan metadata OpenAI. Bandingkan schema SDK dengan katalog acuan sebelum melepas pemadatan. Pertahankan transformasi portabel hanya bila ada regresi terukur. Jangan mengubah kontrak input untuk mengecilkan katalog.

### 3. Penghubung database dengan izin minimum

Gunakan koneksi TLS dari Edge dengan role khusus yang hanya dapat menjalankan fungsi privat pemeriksa dan pemanggil. Kredensial DB disimpan di secret server. API Key tidak diteruskan ke PostgREST. Hindari penandatangan JWT umum dan koneksi admin pilot karena keduanya memberi Edge kemampuan lebih luas dari kebutuhan MCP.

Edge menghitung digest dan memverifikasinya juga untuk discovery. Pada panggilan bisnis, fungsi privat memeriksa ulang digest, waktu, status owner, workspace dan izin operasi dalam transaksi yang sama dengan RPC. Jangan menerima ID key sebagai pengganti bukti. Kunci baris secara kompatibel dengan pencabutan selama transaksi. Pencabutan yang selesai berlaku untuk setiap request berikutnya. Hindari cache otorisasi lintas request.

Gunakan fungsi SECURITY DEFINER dengan pemilik khusus NOLOGIN tanpa BYPASSRLS, bukan pemilik tabel bisnis. Batasi search_path, tulis schema lengkap, cabut EXECUTE publik dan batasi hak tiap role. Peta statis hanya ke 33 signature dengan parameter bertipe. Hindari SQL bebas dan perubahan role di fungsi. Bentuk klaim lokal transaksi dari owner terverifikasi, role logis authenticated dan ID publik key sebagai client_id. Pastikan auth.uid() serta kebijakan RLS efektif terbukti di fixture. Kolom historis oauth_client_id tetap dapat dibaca. Uji JSONB, NULL, array, operation key, mikrodetik, CAS dan isolasi pool. Bila role tidak memenuhi kontrak, hentikan rilis tanpa membuka grant tambahan bagi caller umum.

### 4. Penutupan akses lama

Selama transisi, bedakan Bearer cp_ dan JWT secara eksplisit sebelum middleware OAuth. Kegagalan satu jalur bersifat final. Jangan mengaktifkan fixed-pilot. Pertahankan OAuth lama selama verifikasi Hermes dan client HTTPS independen. Setelah itu hilangkan cabang JWT dan discovery anonim, cabut akses langsung RPC bisnis untuk role lama termasuk authenticated setelah audit dependensi, pertahankan penolakan anon. Uji dengan token lama yang belum kedaluwarsa. Menunggu token kedaluwarsa saja menyisakan jendela akses.

## Risks / Trade-offs

- Kebocoran key tanpa batas waktu → tampilkan sekali, sanitasi respons, log, DSN dan artefak, cabut segera jika bocor. Uji rotasi tanpa memutus client lain.
- Pool habis atau identitas tertinggal → batasi koneksi dan waktu tunggu, uji paralel, commit, rollback dan latensi terhadap acuan.
- Client menghapus header atau gagal membaca schema → tandai BLOCKED, pertahankan jalur lama dan periksa kompatibilitas tanpa membuka akses anonim.
- OAuth digunakan layanan lain → inventaris pemakai sebelum mencabut izin. Pisahkan komponen bersama dan hentikan hanya jalur MCP. Jangan menghapus frontend atau hook bersama.
- CI terikat jumlah kasus, pin katalog dan frontend → sahkan kesetaraan cakupan dalam change record sebelum mengganti pemeriksaan. Pertahankan gate lama sampai penggantinya terbukti.

## Migration Plan

1. Sahkan perubahan kontrak dan rollback, simpan acuan terverifikasi, uji pemulihan backup privat serta instalasi bersih dan upgrade di fixture. Pertahankan migration historis.
2. Rilis transisi berizin setelah G4 exact-SHA. Terapkan migration tambahan sebelum Edge. Verifikasi versi terpasang dan akses baca Hermes serta client HTTPS independen. Uji positif tulis hanya di fixture.
3. Setelah dua bukti LIVE lulus, rilis kandidat final melalui G4 tersendiri. Koordinasikan penutupan akses OAuth di Edge dan DB dalam jendela pemeliharaan. Lepas hook hanya setelah konfigurasi tidak lagi menunjuknya. Ulangi uji baca Hermes dan client independen, penolakan JWT dan jalur langsung. Pisahkan penghentian layanan hosted dari penghapusan source.
4. Jika transisi gagal, pertahankan OAuth dan cabut key terdampak. Bila isolasi gagal, tutup akses terdampak segera. Setelah grant lama dicabut, pulihkan hanya pasangan konfigurasi, migration koreksi dan Edge yang telah diuji dan diotorisasi. Jangan menghidupkan kembali key dicabut, menimpa konten baru atau mengaktifkan pilot.
