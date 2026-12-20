# Spec Delta

## MODIFIED Requirements

### Requirement: Identitas dan pengaturan tetap utuh
Reset MUST mempertahankan akun pemilik, seluruh API Key beserta izin, waktu kedaluwarsa dan status pencabutannya, workspace, Page, niche, serta konfigurasi Page dengan ID dan nilai yang sama.

#### Scenario: Koneksi pemilik sesudah reset
- **WHEN** pemilik memakai koneksi dengan key yang masih aktif sesudah reset
- **THEN** workspace dan Page yang sama tetap tersedia tanpa setup ulang

#### Scenario: Perbandingan pengaturan Page
- **WHEN** identitas dan konfigurasi Page dibandingkan sebelum dan sesudah reset
- **THEN** ID, status, locale, niche, aturan, dan waktu pembaruan yang tidak diminta berubah tetap sama

#### Scenario: Key yang sudah tidak berlaku
- **WHEN** agent mencoba key yang sudah dicabut atau kedaluwarsa sebelum reset
- **THEN** key tetap ditolak dan reset tidak menerbitkan kredensial pengganti
