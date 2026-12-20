# CR-064 — Akses MCP pribadi dengan API Key

## Issue lokal MCP-KEY-01

**Status terbuka · 19 Desember 2026 · acuan 2a7878a.** Pemilik memilih
pelacakan lokal tanpa menerbitkan Issue GitHub. [Tugas dan bukti](../../openspec/changes/decouple-mcp-from-chatgpt/tasks.md)
menjadi acuan selama implementasi. Keputusan ini mengatur kandidat transisi.
Aturan produksi tetap berlaku sampai setiap peralihan terverifikasi dan diizinkan.

Agent perlu memakai URL dan key masing-masing tanpa login browser.
Saat ini discovery anonim dapat berhasil walau operasi bisnis belum terautentikasi.
Edge meneruskan JWT ke PostgREST dan pemeriksaan SQL memerlukan identitas pemilik.
Mengganti header saja tidak memenuhi kebutuhan ini.

## Keputusan dan syarat penggantian

| Kontrak lama | Selama transisi | Setelah verifikasi dan rilis akhir |
| --- | --- | --- |
| CR-021/042, JWT owner OAuth | JWT tetap diverifikasi dengan issuer, audience, scope dan owner. Pisahkan prefix cp_ sebelum middleware JWT. Kegagalan jalur key bersifat final. | Wajib satu Bearer key per request. Tolak JWT dan akses langsung ke RPC dari role lama. Pertahankan akun owner. |
| CR-031, discovery publik dan tantangan login 200 | Pertahankan discovery lama untuk kompatibilitas OAuth. Client key mengirim header sejak initialize. Header key salah selalu 401 kecuali pembatasan laju. | Hanya health minimal dan OPTIONS publik. Tanpa key berlaku 401 termasuk daftar tool dan notifikasi. Tidak ada redirect atau negosiasi OAuth. |
| CR-032, fixed-pilot dan izin MAN | Tetap nonaktif. Jangan gunakan pilot sebagai fallback, jangan memasang grant MAN. | Pensiunkan kode pilot setelah uji pemulihan versi DB dan Edge berpasangan. Simpan bukti MAN historis. |
| CR-009/043, identitas dan workspace | Fungsi privat memeriksa key, owner aktif dan workspace sebelum RPC. Pertahankan jembatan auth.uid(), RLS, CAS dan idempotensi. | Gunakan ID publik key untuk audit, tanpa menyimpan rahasia dalam log. Uji pool, rollback, pencabutan dan penolakan akses silang. |
| TDW-03/13, izin dan persetujuan | Admin terpisah memilih read atau owner. Read hanya untuk 12 operasi baca. Owner mencakup 33 operasi dengan pembatasan bisnis. Tolak nama tanpa pemetaan. | Key tidak membuktikan persetujuan pemilik. Tetap butuh instruksi spesifik, revision/hash yang ditinjau dan pemeriksaan terbaru. Jangan menerbitkan akses tulis otonom hanya berdasarkan flag dari agent. |
| CR-059/062, katalog | Pertahankan 12 baca, 21 tulis, config1/2, pembacaan v1 historis dan penolakan lima nama lama. Uji schema tanpa metadata host pada jalur key. | Pertahankan kontrak bisnis. Hapus adapter khusus host hanya setelah bukti kompatibilitas. Reset konten tidak mengubah key atau mengaktifkan key dicabut. |
| CR-052, gate frontend | Typecheck, build dan tes frontend tetap wajib selama frontend ada. Pertahankan G4 exact-SHA, dua shard, Inspector dan gate legacy. | Hanya jika frontend khusus MCP dipensiunkan, ganti pemeriksaan komponen itu dengan tes CLI admin, HTTP key, penolakan jalur lama dan regresi classifier. Sahkan kesetaraan dan periksa required checks sebelum mengubah workflow. |

## Penutupan Issue

- Uji jalur positif tulis hanya pada fixture. Buktikan rotasi key independen,
  sanitasi, 33 input valid dan invalid, lima penolakan v1 serta owner denial.
- Tiap rilis backend membutuhkan G4 manual pada SHA main yang tepat dan izin
  tersendiri. CI tidak membuktikan akses LIVE.
- Pemilik menyetujui Hermes dan satu client HTTPS independen sebagai dua
  jalur wajib dengan key read. Muse SKIPPED atas keputusan pemilik. Catat versi, initialize, 33 tool, profil dan
  workspace tanpa rahasia. Jika salah satu belum PASS, pertahankan OAuth.
- Sesudah perpindahan akhir, ulangi uji baca keduanya, tolak JWT dan akses
  langsung, audit pemakai bersama dan pastikan pemulihan tidak membuka akses
  anonim. Tidak ada izin deploy, reset, publikasi atau mutasi production
  dari catatan ini.

## Tambahan cakupan reset yang disetujui pemilik

Tugas 2.3 juga melindungi definisi, revisi dan riwayat perubahan katalog
editorial (update_trivia_editorial_catalog). Inventaris lama memuat 17 tabel.
Tambahkan dua tabel CR-062 dan tabel key secara eksplisit. Tetap tolak tabel
asing dan konfigurasi yang merujuk konten. Uji hanya di stack terisolasi.

## Tambahan pemeriksaan akun yang disetujui pemilik

Pemeriksaan workspace tidak mendeteksi akun yang diblokir atau dihapus lunak.
Hanya helper privat tanpa argumen mcp_account_active_v1 milik postgres yang
membaca status auth.users untuk auth.uid() dan mengembalikan boolean. Role
cp_mcp_guard memanggilnya setelah membentuk identitas dari key terkunci.
Role ini juga boleh memanggil jembatan CR-009. Role cp_mcp_edge tidak
mendapat akses tabel, jembatan atau helper status secara langsung.

Audit memakai operation_ledger.mcp_key_id pada INSERT pertama oleh role
cp_mcp_edge. Ambil client_id dari klaim transaksi yang ditetapkan verifikator.
Data lama dan OAuth tetap NULL. Replay tidak mengubah identitas awal.

## Hasil lokal sebelum rilis transisi · 19 Desember 2026

Basis Git `2a7878a` dengan perubahan lokal. Issue tetap terbuka.

- **PASS lokal** untuk pemeriksaan source, tes MCP 138/138, smoke HTTP dan
  client Node memakai key baca. Profil serta workspace sesuai fixture.
- **PASS Inspector** untuk 33 input valid, 33 input salah, lima nama v1
  ditolak, penolakan owner berbeda, claim, config1/2, simpan, baca ulang,
  replay, revisi, konflik revisi, privasi log dan akses OAuth transisi.
- **PASS audit** untuk 98 migration, 20 tabel RLS, 33 RPC dan sembilan
  kontrol negatif dengan rollback. Tidak ada data fixture tersisa saat audit.
- **PASS pemeriksaan pembagian** untuk 162 dan 80 kasus terdaftar, tanpa
  file hilang atau tumpang tindih. Pemeriksaan laporan menolak skip, jumlah
  salah dan Inspector yang hilang atau dijalankan dua kali.
- **NOT RUN** untuk G4 formal, deployment, pemulihan backup privat serta
  pengujian LIVE Hermes dan Muse. OAuth tetap tersedia selama transisi.

## Issue lokal MCP-KEY-02 · Tes OAuth lokal setelah penutupan akses

[G4 50593960252](https://github.com/milyarderpro/content-producer/actions/runs/50593960252)
pada `9274a743f5a110078cc225fe052dfc152034d5c1` gagal di tahap database
shard 1. Source, shard 2, 138 tes MCP dan Inspector lulus. Laporan aman
tidak memuat nama tes gagal. Deployment ditahan.

Reproduksi terisolasi menemukan bahwa baseline.test.ts masih mengharapkan
metadata OAuth dengan HTTP 200 meski CR-064 menonaktifkan server OAuth lokal.
Auth health mengembalikan 200. Metadata, otorisasi, token dan pendaftaran
client masing-masing mengembalikan 404. Tes sekarang wajib memeriksa
keempat penolakan tanpa mengikuti redirect, kesehatan Auth, batas Data API
dan grant. Jumlah kasus tetap. Hook SQL bersama tetap diuji terpisah.
Perubahan ini tidak mengubah Auth hosted. G4 baru wajib lulus sebelum rilis.
