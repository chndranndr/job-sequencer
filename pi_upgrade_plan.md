# Rencana upgrade Pi

Status: rencana implementasi, belum dieksekusi.
Tanggal baseline: 2026-10-11.
Checklist pelaksanaan: [todo.md](todo.md).

## Keputusan

1. Upgrade `@earendil-works/pi-ai` dan `@earendil-works/pi-coding-agent` dari `0.99.2` ke exact pin `1.1.0`. Pertahankan perilaku aplikasi terlebih dahulu.
2. Pisahkan upgrade SDK dari adopsi `@earendil-works/pi-durable`. Upgrade SDK tidak boleh bergantung pada keberhasilan pilot Durable.
3. Kandidat Durable pertama adalah generation satu job. Implementasikan recovery end-to-end untuk scope ini sebelum memperluasnya. Jangan mengganti seluruh coordinator, adaptive scrape, atau interview pool sekaligus.
4. Tetap local-first, loopback-only, single-user, dan single-process. Approval dan pencatatan applied tetap aksi manual terpisah.
5. Jangan mengaktifkan codemode, MCP, shell tools, virtual models, classifier routing, compaction, atau retry tambahan sebagai bagian upgrade ini.

## Baseline yang sudah diverifikasi

| Area | Kondisi repository |
|---|---|
| Dependency | `package.json:30-31` mem-pin kedua SDK pada `0.99.2`; installed packages dan lockfile cocok. Durable belum terintegrasi. |
| Adapter SDK | `src/server/pi.ts` memakai `ModelRuntime`, `createAgentSession`, event subscription, dan `SessionManager.inMemory`. |
| Batas tools | Generation memakai `noTools: "all"`; scrape/research memakai allowlist custom tools. Extensions dan project-context discovery dinonaktifkan. |
| Structured output | Parsing, schema validation, business validation, dan bounded repair berada di `src/server/structured.ts`, bukan diserahkan ke framework. |
| Lifecycle | `src/server/coordinator.ts` menyimpan executor, queue, dan locks di RAM. Orphan queued/running menjadi failed dengan `server_restart`. |
| Startup database | `src/server/db.ts` memanggil `cleanupStaleRuns()` saat membuka database, sebelum coordinator dapat melakukan recovery. |
| Generation | `src/server/generation.ts` menyimpan artefak revision per run, tetapi belum memulihkan executor dari artefak tersebut. Publish file mendahului update application row. |
| Scrape | `AgentSearchState` menyimpan discovery/cursor/budget/planner di RAM. Search-attempt telemetry bukan checkpoint lengkap. |
| Interview | Completed turns disimpan; session pool dan streaming state volatile. Session baru dibangun dari saved history. |
| Telemetry | `src/server/telemetry.ts` default ke trace dengan redaction; metadata mode menyimpan hash/panjang. Transcript Durable tidak otomatis mengikuti kebijakan ini. |

### Bukti runtime pada investigasi

- SDK terpasang `0.99.2`: restricted faux-provider session mengembalikan tepat `OK`.
- SQLite in-memory aplikasi: startup coordinator menandai orphan queued/running sebagai `failed/server_restart`.
- Durable `1.1.0` pada direktori temporer: checkpoint SQLite bertahan setelah close/reopen, root identity tetap, dan tahap yang selesai tidak diulang. Tidak ada provider call; artefak temporer sudah dibersihkan.

Bukti terakhir hanya membuktikan mekanisme custom task/checkpoint library. Belum membuktikan kompatibilitas SDK baru, auth/model integration, hard-kill recovery, atau recovery generation Greenfield.

## Tahap A: upgrade SDK tanpa perubahan workflow

### Manfaat yang ditargetkan

Perbaikan provider/OAuth, context-limit handling, perhitungan biaya long prompt, dan kompatibilitas katalog model. `durationMs` native dapat dievaluasi untuk menggantikan sumber timing yang setara, bukan menambah telemetry duplikat.

Sebagian fitur pengumuman 1.0 sudah hadir sebelum baseline `0.99.2`. Jangan mengklaim seluruh daftar fitur 1.0 sebagai delta upgrade project ini.

### Area migrasi

- `package.json` dan `package-lock.json`: pin kedua SDK bersama; verifikasi resolusi keluarga Pi dan TypeBox tanpa memaksa override yang tidak diperlukan.
- `src/server/pi.ts`: session construction, model lookup/catalog, subscription events, cancellation, usage, dan disposal.
- `src/server/search/tools.ts`, `scrape.ts`, `research-tools.ts`, dan `browser-discovery.ts`: kontrak custom tool yang benar-benar berubah.
- `tests/pi-sdk-contract.test.ts`: ubah hanya kontrak publik yang berubah. Jangan mempertahankan assertion incidental hanya untuk mengunci detail vendor.
- Existing SDK/session/structured/search fixtures: pertahankan observable behavior.

### Breaking changes yang harus diperiksa

- Agent-core 1.0 menghapus experimental `AgentHarness` dan harness subpaths. Integrasi saat ini tidak langsung menggunakan API tersebut; periksa seluruh import sebelum upgrade.
- Pi-ai 1.1 mensyaratkan stream function mengembalikan `AssistantMessageEventStream`. Jangan berasumsi custom streams atau fixtures masih kompatibel.
- Azure provider berubah dari `azure-openai-responses` menjadi `azure`. Settings menyimpan provider ID; jika perlu, migrasikan ID secara deterministik tanpa silent fallback ke provider/model lain. Jangan membaca atau mengedit credential files.
- SDK baru tetap harus mematuhi allowlist tools dan resource isolation. Perubahan default vendor bukan izin memperluas kemampuan agent.

### Acceptance tahap A

- Exact pins dan installed resolution cocok dengan target `1.1.0`.
- `npm run check`, focused offline tests, full suite, `npm run eval`, dan `npm run build` lulus.
- Actual faux-provider session dan domain-tool loop bekerja, bukan hanya typecheck.
- Structured validation/repair, abort, usage, event adaptation, dan session disposal tetap benar.
- Frontend/backend dari build baru diperiksa dengan fixture terisolasi; settings/model selection, TRACE, generation, dan manual approval tidak mengalami regresi.
- Tidak ada pembacaan secret/personal runtime data, live provider check, atau aktivasi tools baru.

## Tahap B: gate sebelum pilot Durable

Durable masih experimental. Walaupun bernomor `1.1.0`, dokumentasinya menyatakan API dapat berubah tanpa pemberitahuan. Pin exact versi Durable dan Chord untuk pilot; verifikasi dependency resolution Pi yang digunakan.

### Auth dan model

`Harness` menerima pi-ai `Models`; aplikasi saat ini membangun model/auth melalui `ModelRuntime`. Validasi kontrak publik apakah runtime dapat diberikan langsung atau perlu adapter minimal. Jangan menciptakan auth store kedua atau memindahkan credential ke application Settings.

Buktikan secara offline dengan faux provider bahwa model lookup, per-conversation model choice, streaming, errors, cancellation, dan usage bekerja. Periksa kontrak/deklarasi credential resolution tanpa membuka credential files. Live auth/provider verification hanya dilakukan dengan izin eksplisit pengguna, dan dicatat sebagai belum diverifikasi bila izin tidak tersedia.

### Data dan retensi

Usulan storage: `data/pi-durable.sqlite`, terpisah dari database domain. Lokasi ini adalah rencana, bukan file yang sudah dibuat.

- Simpan hanya input generation yang diperlukan untuk resume beserta transcript/checkpoints. Jangan menyalin Settings, environment, auth headers, atau credential ke dokumen Durable.
- Transcript berisi profil/output adalah data personal, bukan telemetry metadata-only. Terapkan batas akses file sesuai platform, jangan expose endpoint transcript mentah baru.
- Ikat retention ke run/revision. Jangan purge task aktif/pending atau state yang diperlukan untuk recovery. Tentukan aturan penghapusan terminal run dan penghapusan job sebelum mengintegrasikan storage.
- Penghapusan harus mencakup mapping, transcript, checkpoints, dan artefak yang dimiliki run; jangan menghapus shared credentials atau revision lain.
- Tetapkan perilaku WAL/SHM, backup, dan cleanup. SQLite `synchronous=NORMAL` melindungi process-crash recovery, bukan menjamin commit terbaru bertahan pada power loss.

### Kepemilikan lifecycle

Durable menjadi pemilik execution/checkpoint/resume bagi single-job generation yang dimigrasikan. Coordinator tetap menangani admission/resource serialization melalui satu jalur yang terintegrasi; jangan menjalankan dua executor atau retry policy untuk run yang sama.

Persist mapping `runId`, durable task/conversation ID, job ID, revision ID, input snapshot, dan versi workflow. Tabel `runs` tetap menyediakan status bagi UI, tetapi status harus direkonsiliasi dari eksekusi durable, bukan di-fail-kan sebagai orphan biasa.

Sesuaikan startup cleanup database dan coordinator secara sempit untuk run yang memiliki mapping recovery sah. Unmapped/legacy runs dan workflow lain tetap memakai perilaku sekarang. Jangan menghapus safety cleanup secara global.

Untuk workflow yang dimigrasikan, shutdown menyimpan progress agar bisa resume; explicit user cancellation bersifat terminal dan tidak boleh dihidupkan kembali. Pertahankan semantics workflow lain.

## Tahap C: generation satu job yang benar-benar recoverable

- Simpan input snapshot sebelum mulai, termasuk revision notes, konfigurasi/model pilihan, dan identitas revision. Resume tidak boleh diam-diam menggunakan profil/settings baru.
- Gunakan tahap generation yang ada sebagai batas checkpoint. Simpan output sukses beserta metadata validasinya; jangan menjadikan setiap event TRACE sebuah checkpoint.
- Recover stage outputs dan bounded revision-loop state. Jangan mengulang model stage yang output suksesnya sudah committed.
- Request model yang terputus bisa dikirim ulang dan dikenai biaya lagi. Jangan menjanjikan exactly-once billing.
- `requestId` mencegah duplicate submission; tidak membuat file export, DB update, atau tool side effects otomatis exactly-once.
- Jadikan export/publish/finalize idempotent dengan identitas revision yang stabil. Reconcile crash di antara publish file dan update DB, termasuk fallback publish non-atomic pada Windows.
- Approval harus mengacu pada verification milik revision yang dipublikasikan. Jangan mengizinkan verification revision lama meloloskan generation baru yang belum selesai.
- Pertahankan batas run duration, validation, factual checks, dan manual approval. Persist remaining budget/deadline agar restart tidak memperpanjangnya tanpa batas.
- Legacy failed runs tidak di-resume otomatis; mereka tidak memiliki checkpoint lengkap.

### Acceptance tahap C

1. Run satu job dilanjutkan setelah graceful close/reopen dan hard kill/restart pada fixture sementara.
2. Completed stages tidak diulang; interrupted model attempt boleh diulang dengan status/usage yang akurat.
3. Retry admission dengan request ID yang sama tidak membuat task/revision tambahan.
4. Satu job tidak dieksekusi bersamaan lewat coordinator dan Durable.
5. Explicit cancel tetap cancelled setelah restart; shutdown yang resumable tidak dianggap user cancel.
6. Crash sebelum/sesudah export, publish, dan DB finalize tidak meninggalkan status sukses palsu atau verification revision yang salah.
7. Task definition/version yang tidak cocok tidak dijalankan diam-diam; tampilkan recovery-blocked state yang actionable.
8. UI membaca status/TRACE yang konsisten dan tetap meminta approval manual sebelum Ready.
9. Cleanup terminal data mengikuti retention; pending/active recovery state tidak terhapus.
10. Tidak ada shell/general coding tools, credential persistence, atau akses non-loopback baru.

## Di luar scope

Adaptive scrape recovery, batch-generation resume, penggantian interview pool, multi-process workers, cloud hosting, MCP/codemode, classifier routing, dan optimasi cache. Evaluasi setelah manfaat single-job recovery terbukti.

## Delivery dan rollback

Pisahkan perubahan SDK, offline Durable feasibility, dan implementasi recovery. Jangan merge pilot yang hanya menyimpan transcript tetapi tidak memulihkan workflow end-to-end.

Rollback SDK melalui perubahan dependency/adapter yang terisolasi. Sebelum downgrade Durable, drain atau simpan pending work dan verifikasi kompatibilitas storage/task version. Jangan membuka storage baru dengan versi lama secara spekulatif atau menghapus checkpoint agar downgrade terlihat berhasil.

Setelah implementasi terbukti, update README/CHANGELOG dan catat command, hasil, serta batas verifikasi di checklist. Rencana ini sendiri tidak mengubah runtime.

## Sumber primer

- [Pi 1.0 announcement](https://earendil.com/posts/pi-1-0/)
- [Pi Durable announcement](https://earendil.com/posts/pi-durable/)
- [Pi-ai changelog v1.1.0](https://github.com/earendil-works/pi/blob/v1.1.0/packages/ai/CHANGELOG.md)
- [Coding-agent changelog v1.1.0](https://github.com/earendil-works/pi/blob/v1.1.0/packages/coding-agent/CHANGELOG.md)
- [Agent-core changelog v1.1.0](https://github.com/earendil-works/pi/blob/v1.1.0/packages/agent/CHANGELOG.md)
- [Durable README v1.1.0](https://github.com/earendil-works/pi/blob/v1.1.0/packages/durable/README.md)
- [Durable changelog v1.1.0](https://github.com/earendil-works/pi/blob/v1.1.0/packages/durable/CHANGELOG.md)
