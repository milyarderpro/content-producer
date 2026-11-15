# Proyek mandiri

Folder ini menyimpan plugin, master prompt, dan sumber lain yang dikelola secara
mandiri. File tetap dilacak Git untuk penyimpanan dan riwayat perubahan.

Perubahan khusus `external/**` tidak memerlukan test, lint, format, build,
packaging, atau CI Content Producer. Push/PR yang hanya mengubah folder ini
dilewati oleh filter path CI otomatis. ESLint dan Prettier root mengabaikannya;
TypeScript, Vitest dan packaging sistem memakai cakupan direktori tersendiri.

Pada perubahan campuran, pemeriksaan berjalan untuk source sistem yang berubah.
Jangan mengimpor file di sini sebagai dependency, fixture, input test, atau isi
paket Content Producer. Validasi/rilis proyek mandiri dilakukan terpisah jika
diminta pemilik, bukan melalui gate sistem ini.

Aturan implementasi dan batas filter GitHub dijelaskan dalam
[CR-063](../docs/decisions/2026-11-15-cr-063-external-independent-scope.md) dan
[panduan testing](../docs/testing.md#5-workflow-ci-yang-masih-tersedia).
