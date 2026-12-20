# Spec Delta

## MODIFIED Requirements

### Requirement: TDW-03 Izin draft terbatas dan akses owner tetap terjaga

Sistem MUST mempertahankan identitas owner melalui API Key aktif dengan izin yang sesuai, scope workspace, RLS, grant
default-closed, CAS, dan audit. Setelah penyelarasan izin melalui change record,
instruksi draft SHALL mencakup jumlah draft serta plan/claim/renew/failure yang
relevan, tanpa mengizinkan Setujui, discard, koreksi, atau publikasi otomatis.

#### Scenario: Membuat lima draft dalam scope yang disetujui

- **WHEN** pemilik meminta lima draft pada Page yang jelas dan aturan izin baru telah berlaku
- **THEN** agent yang berizin dapat mengerjakan plan dan lima draft terkait tanpa membuat draft tambahan atau melakukan Setujui

#### Scenario: Akses lintas owner

- **WHEN** caller mencoba mengakses Page, plan, post, atau fakta workspace owner lain
- **THEN** sistem menolak akses tanpa membocorkan resource atau melakukan mutasi bisnis
