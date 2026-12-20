# Spec Delta

## Purpose

Pemilik dapat menghubungkan beberapa agent ke MCP pribadi dengan key terpisah dan mengendalikan akses masing-masing tanpa login browser.

## ADDED Requirements

### Requirement: Koneksi langsung melalui HTTP
Sesudah peralihan, MCP MUST memeriksa satu API Key di header Authorization Bearer pada setiap request Streamable HTTP melalui HTTPS, termasuk initialize, notifikasi, daftar dan panggilan tool. Hanya pemeriksaan kesehatan minimal dan preflight OPTIONS yang boleh publik.

#### Scenario: Agent terhubung
- **WHEN** client mengirim key aktif milik owner yang sah
- **THEN** client dapat memulai sesi, melihat 33 tool dan membaca profil sesuai izin tanpa redirect, cookie, email atau password

#### Scenario: Kredensial ditolak
- **WHEN** header hilang, ganda, salah, hanya ada key di URL, key sudah dicabut atau kedaluwarsa, atau client mengirim JWT lama sesudah peralihan
- **THEN** server mengembalikan HTTP 401 dengan tantangan Bearer generik tanpa katalog, login OAuth atau eksekusi bisnis

#### Scenario: Verifikasi tidak tersedia
- **WHEN** layanan verifikasi gagal
- **THEN** server memberi HTTP 503 tanpa mencoba mode pilot atau kredensial lain

#### Scenario: Percobaan berlebihan
- **WHEN** jumlah percobaan gagal melewati batas yang ditetapkan
- **THEN** server memberi HTTP 429 dan waktu tunggu tanpa membedakan keberadaan key

### Requirement: Kendali key per agent
Pemilik MUST dapat menerbitkan, mendaftar, merotasi dan mencabut key lewat akses admin terpisah. Key tanpa tanggal kedaluwarsa berlaku sampai dicabut. Rahasia hanya ditampilkan sekali saat terbit dan sistem MUST menyimpan hanya bentuk verifikasi satu arah beserta metadata.

#### Scenario: Penerbitan dan pemeriksaan
- **WHEN** admin membuat key untuk agent dan meminta daftar key
- **THEN** daftar hanya menampilkan ID publik, label, izin dan status waktu yang aman tanpa rahasia atau digest

#### Scenario: Rotasi saat koneksi terbuka
- **WHEN** pemilik memverifikasi key pengganti lalu mencabut key A
- **THEN** request berikutnya dengan A gagal termasuk di sesi lama, sedangkan key pengganti dan key B yang aktif tetap berfungsi

#### Scenario: Agent meminta kemampuan admin
- **WHEN** agent mencoba menerbitkan key atau menaikkan izin dengan key MCP
- **THEN** akses ditolak dan tidak ada tool admin dalam katalog

### Requirement: Batas akses dan audit
Sistem MUST mengikat key ke owner aktif, workspace dan izin eksplisit, menolak operasi yang belum dipetakan, mempertahankan RLS serta merekam ID publik key pada audit mutasi tanpa membocorkan key, digest atau koneksi privat.

#### Scenario: Key baca mencoba menulis
- **WHEN** key baca memanggil salah satu dari 21 tool tulis
- **THEN** server menolak dengan HTTP 403 sebelum mutasi walaupun argumen menyatakan persetujuan

#### Scenario: Pemalsuan identitas atau akses langsung
- **WHEN** caller memberikan identitas owner lain, mencoba workspace lain atau mengakses RPC bisnis langsung dengan token lama setelah peralihan
- **THEN** akses ditolak tanpa data lintas workspace dan tanpa efek bisnis

#### Scenario: Dua agent berbagi infrastruktur
- **WHEN** dua key aktif memanggil tool bersamaan dan satu transaksi gagal
- **THEN** identitas tetap terisolasi setelah rollback, audit operasi berhasil menunjuk key yang benar dan log serta respons bebas kredensial

### Requirement: Kompatibilitas katalog
MCP MUST mempertahankan 12 tool baca dan 21 tool tulis dengan kontrak bisnis dan versi aktif tanpa metadata login yang bergantung pada OpenAI.

#### Scenario: Client umum memeriksa katalog
- **WHEN** client dengan key owner membaca katalog dan menguji kontrak di fixture
- **THEN** semua input valid dan invalid ditangani sesuai kontrak, lima nama v1 absen dan ditolak, dan tidak diperlukan pengenal profil OpenAI
