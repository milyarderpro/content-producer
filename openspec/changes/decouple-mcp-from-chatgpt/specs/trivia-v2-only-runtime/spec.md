# Spec Delta

## MODIFIED Requirements

### Requirement: Bukti cutover membedakan gate dan runtime live
Rilis MUST diverifikasi dengan gate exact-SHA, penolakan v1, keamanan owner, dan pemeriksaan v2 pada runtime terpasang; hasil yang belum dijalankan MUST tidak diberi status PASS.

#### Scenario: Gate belum lengkap
- **WHEN** aggregate G4 exact-SHA belum PASS
- **THEN** cutover backend dan reset production tidak dijalankan

#### Scenario: Retest sesudah rilis
- **WHEN** versi backend MCP terpasang telah diverifikasi
- **THEN** laporan memisahkan SHA source, versi terpasang, hasil database live, dan hasil host v2 per client termasuk versi plugin bila diuji

#### Scenario: Resolusi runtime berbeda antar runner
- **WHEN** G4 memilih runtime untuk source, dua shard database, dan aggregate
- **THEN** satu resolver memilih dan memvalidasi Node/Deno dalam range yang disetujui, semua job memakai versi exact hasil yang sama, dan output tidak sah atau drift versi aktual menggagalkan gate tanpa deployment atau reset

#### Scenario: Peralihan akses MCP
- **WHEN** operator menilai kesiapan penghentian OAuth MCP
- **THEN** satu agent eksternal (Hermes) dan satu client HTTPS independen masing-masing harus membuktikan initialize, daftar 33 tool, profil dan workspace dengan key baca pada runtime terverifikasi tanpa browser atau plugin ChatGPT
- **AND** hasil BLOCKED, FAIL atau NOT RUN pada salah satu jalur wajib menunda penghentian OAuth
- **AND** uji aplikasi Muse berstatus SKIPPED atas keputusan pemilik dan tidak dihitung sebagai PASS atau syarat rilis
