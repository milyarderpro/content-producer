# CR-063 — External sebagai proyek mandiri di luar pemeriksaan sistem

**Tanggal:** 15 November 2026

**Status:** Diterima melalui instruksi pemilik untuk menerapkan pengecualian
`external/**` dari test/CI Content Producer. Implementasi dan bukti lokal tidak
berarti perubahan telah di-push atau aktif pada GitHub Actions.

## Keputusan

`external/` tetap dilacak Git sebagai penyimpanan proyek mandiri. Isinya bukan
source, dependency, fixture, input test, atau paket Content Producer. Perubahan
khusus folder ini tidak mewajibkan test, lint, format, build, packaging, ataupun
CI sistem. Validasi/rilis proyek mandiri memerlukan tugasnya sendiri.

- CI otomatis push/PR ke `main` memakai `paths-ignore: ['external/**']`.
- Classifier melewati `external/*` sebelum memetakan ekstensi/dependency.
- Whitespace light CI mengecualikan external dengan pathspec Git; pelanggaran
  whitespace pada file sistem tetap menggagalkan pemeriksaan.
- ESLint global ignore dan `.prettierignore` mengabaikan external. Include
  TypeScript/Vitest, suite frontend/MCP/database, dan allowlist packaging tetap
  memakai direktori sistem; tidak perlu memperluas cakupan atau menambah test
  untuk isi external.
- Perubahan campuran tetap memeriksa source sistem. Rename tetap dipecah menjadi
  deletion/addition agar pemindahan melintasi batas external tidak menyembunyikan
  perubahan source sistem.

## Batas dan verifikasi

Pengecualian ini mempersempit whitespace light CI dalam CR-055 untuk folder
mandiri saja. Semua pemeriksaan sistem dan fail-closed selection tetap berlaku;
dispatch manual atau event tanpa base valid tetap memilih seluruh check sistem.
Workflow manual G4/legacy, kontrol exact-SHA, required checks, izin deployment,
dan business Write tidak diubah.

Pada pemeriksaan GitHub 15 November 2026, branch `main` tidak protected,
required status checks/contexts kosong, dan ruleset termasuk inherited kosong.
Periksa ulang sebelum menambahkan required check: workflow yang di-skip oleh
filter path dapat membuat check wajib Pending. Filter path juga tunduk pada
[batas diff GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#git-diff-comparisons),
sehingga bukan janji tidak ada run untuk semua ukuran/event Git.

Verifikasi perubahan batas meliputi regresi shell classifier pada tree Git
terisolasi (external-only, campuran, whitespace, dan pemindahan dua arah), filter
push/PR, ignore lint/format, serta `pnpm run check`. Regresi tersebut tidak membaca
atau menguji isi proyek di external. Bukti lokal tidak menggantikan run Actions
pada SHA yang nanti di-push.
