# Proposal

## Why

Pemilik ingin menghubungkan Hermes dan Muse cukup dengan URL dan satu API Key per agent. Saat ini login OAuth, respons khusus ChatGPT dan identitas JWT yang diteruskan ke database membuat koneksi bergantung pada dukungan host.

## What Changes

- Sediakan API Key yang diterbitkan, dirotasi dan dicabut secara terpisah oleh pemilik. Pertahankan owner dan workspace yang ada.
- **BREAKING** Setelah satu agent eksternal (Hermes) dan satu client HTTPS independen lulus uji baca online, semua operasi MCP memerlukan Bearer API Key. Hentikan OAuth untuk MCP, katalog anonim, login lewat respons HTTP 200, metadata khusus OpenAI, akses pilot dan jalur RPC langsung yang bisa melewati pemeriksaan key.
- Pertahankan kontrak bisnis 33 tool, kontrol penulisan, audit, RLS dan penolakan lima nama v1. Gunakan bukti koneksi langsung untuk rilis MCP.
- Pensiunkan hanya komponen login dan probe yang terbukti tidak lagi dipakai. Tidak mengembangkan plugin, skill, profil agent, konten atau tool baru.

## Capabilities

### New Capabilities

- `mcp-api-key-access` — koneksi HTTP, pengelolaan key, otorisasi per request dan isolasi akses database.

### Modified Capabilities

- `trivia-draft-workflow` — TDW-03 mengikat izin draft ke owner melalui key tanpa memberikan persetujuan editorial otomatis.
- `content-data-reset` — pertahankan status key dan identitas owner jika kelak ada reset yang diizinkan.
- `trivia-v2-only-runtime` — verifikasi rilis MCP melalui client independen tanpa mewajibkan instalasi plugin.

## Impact

Mencakup Edge Function MCP, migration tambahan, hak akses RPC, konfigurasi Supabase, utilitas admin, Inspector, CI, dokumentasi serta penghentian frontend khusus OAuth secara bersyarat. Client lama yang hanya mendukung OAuth akan kehilangan akses sesudah peralihan. Peta file ada di [rencana repo](../../../docs/mcp-api-key-plan.md). Proposal ini tidak mengizinkan reset, perubahan produksi atau deployment.
