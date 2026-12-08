# Todo implementasi upgrade Pi

Rujukan keputusan, risiko, dan acceptance: [pi_upgrade_plan.md](pi_upgrade_plan.md).
Status: semua item implementasi di bawah belum dikerjakan. Bukti investigasi sebelumnya bukan bukti acceptance upgrade.

Urutan: selesaikan tahap A secara independen. Tahap B adalah gate feasibility; jangan lanjut ke C bila kontrak auth, lifecycle, retention, atau publication belum dapat dipenuhi. Scope Durable hanya generation satu job.

## A1. Catat baseline dan siapkan migrasi SDK

- [ ] Periksa perubahan user yang sedang ada tanpa mengubah/staging/revert pekerjaan mereka. Jangan membaca `.env`, auth/credential files, generated applications, atau personal runtime data.
- [ ] Verifikasi ulang declared, locked, dan installed versions. Target tetap exact `1.1.0`, bukan `latest` yang bergerak.
- [ ] Petakan semua import keluarga Pi dan API yang dipakai, termasuk `src/server/pi.ts`, custom-tool modules, dan test doubles. Gunakan references sebelum mengubah exported symbols.
- [ ] Catat hasil baseline command yang belum dilaporkan gagal oleh user. Jangan rerun hanya untuk mengonfirmasi kegagalan user.
- [ ] Siapkan fixtures temporer/in-memory untuk settings, profil sintetis, jobs, dan storage. Tidak boleh memakai database/aplikasi personal sebagai test fixture.

Exit: baseline dan kontrak migrasi tercatat; tidak ada perubahan runtime.

## A2. Upgrade dependency dan adapter

- [ ] Update `package.json`: `@earendil-works/pi-ai` dan `@earendil-works/pi-coding-agent` ke exact `1.1.0`; regenerasi `package-lock.json` dengan npm, bukan edit manual lockfile.
- [ ] Verifikasi resolusi `pi-agent-core`, Pi dependencies, dan TypeBox. Jangan tambah direct dependency/override tanpa kebutuhan konkret.
- [ ] Sesuaikan `ModelRuntime` dan `createAgentSession` hanya untuk kontrak publik yang berubah. Pertahankan provider/model selection yang eksplisit; unavailable selection harus menghasilkan error, bukan silent fallback.
- [ ] Periksa apakah Azure provider-ID migration diperlukan. Bila ya, migrasikan old ID ke `azure` pada boundary settings dengan fixture sintetis; jangan mengedit Pi credential store atau otomatis login ulang.
- [ ] Pertahankan `noTools: "all"` untuk generation serta exact custom-tool allowlist untuk scrape/research. Verifikasi resource loader tidak memuat extension, skills, context files, atau tools ambient.
- [ ] Periksa event shapes, `AssistantMessageEventStream`, message deltas, thinking, usage, tool outcomes, cancellation, dan disposal; sesuaikan adapter/fixtures yang terdampak saja.
- [ ] Pertahankan bounded structured validation/repair di `src/server/structured.ts`, serta retry/compaction policy yang sekarang.
- [ ] Jika memakai native `durationMs`, ganti sumber timing setara pada adapter saja dan pertahankan kontrak TRACE; jangan memperluas scope menjadi telemetry rewrite.
- [ ] Update affected public-contract fixtures. Hapus assertion yang hanya mengunci wording/detail implementasi incidental; jangan melemahkan behavior assertions.

Exit: adapter lengkap pada SDK baru, tanpa Durable atau tools baru.

## A3. Verifikasi dan selesaikan upgrade SDK

- [ ] Jalankan focused offline fixtures setelah perubahan terintegrasi:
  ```sh
  node --import=tsx --test tests/pi-smoke.test.ts tests/pi-sdk-contract.test.ts tests/pi.test.ts tests/pi-tools.test.ts tests/structured.test.ts tests/interview-sessions.test.ts tests/agent-search.test.ts
  ```
- [ ] Jalankan actual restricted faux-provider session, lalu faux domain-tool loop. Observasi final output, tool hasil nyata fixture, abort/dispose, dan usage; jangan hanya mengandalkan mock forwarding atau compile.
- [ ] Jalankan `npm run check`, `npm test`, `npm run eval`, dan `npm run build`. Catat command/hasil yang benar-benar dijalankan.
- [ ] Jalankan frontend/backend dari build baru dengan data fixture terisolasi. Verifikasi settings/model catalog memakai injected/faux catalog, TRACE, generation, dan manual approval di browser. Jangan men-trigger provider-backed connection test.
- [ ] Pastikan backend aktif benar-benar build baru; build saja tidak me-reload proses `npm start` yang sudah berjalan. Jangan menghentikan proses/pane milik user tanpa izin.
- [ ] Update README/CHANGELOG dengan versi SDK, perubahan yang terlihat konsumen, dan evidence offline. Nyatakan live provider behavior belum diuji bila tidak diizinkan.

Exit: tahap A memenuhi acceptance plan. Upgrade SDK dapat diserahkan tanpa menunggu Durable.

## B1. Buktikan kontrak Durable dan model/auth secara offline

- [ ] Gunakan direktori temporer terlebih dahulu untuk exact Durable/Chord `1.1.0`; jangan menyentuh storage personal. Periksa apakah dependency graph memakai versi Pi yang diharapkan.
- [ ] Periksa public types/API `Harness` dan `Models` terhadap `ModelRuntime`. Pilih direct reuse jika kontraknya cocok; adapter minimal hanya bila diperlukan. Dokumentasikan keputusan, bukan asumsi dari README example.
- [ ] Buktikan model resolution, per-conversation provider/model, faux streaming, usage, errors, dan cancellation melalui Harness aktual.
- [ ] Verifikasi jalur credential resolution dari deklarasi/API tanpa membaca credential files. Aplikasi tetap memakai Pi-owned auth; tidak ada key di Settings, task input, transcript, log, atau DB mapping.
- [ ] Jika actual provider auth masih membutuhkan verifikasi, catat sebagai belum diuji dan lakukan hanya setelah izin eksplisit untuk network/provider check. Jangan memakai smoke tanpa model sebagai bukti auth parity.
- [ ] Buktikan SQLite checkpoint close/reopen pada custom task serta request-ID dedup dan replay-unsafe tool behavior. Pakai fixtures tanpa side effect eksternal.
- [ ] Tentukan penanganan task-definition/version mismatch setelah deployment. Pending task tidak boleh otomatis dijalankan dengan input/state yang tidak kompatibel.

Exit: kontrak offline teruji dan batas live verification jelas. Jika reuse model/auth tidak layak, hentikan adopsi Durable tanpa membatalkan upgrade SDK.

## B2. Tetapkan lifecycle, storage, dan retention sebelum integrasi

- [ ] Tetapkan storage `data/pi-durable.sqlite` untuk implementasi, tetapi gunakan path temporer pada semua pengujian.
- [ ] Tetapkan retention run/revision terminal, penghapusan job, pending-task protection, dan backup/WAL/SHM handling. Jangan membuat expiry baru yang dapat menghapus recovery state aktif.
- [ ] Tetapkan kontrol akses file/platform dan data minimization. Default telemetry trace/redaction maupun metadata-only tidak otomatis mengatur Durable transcript.
- [ ] Tetapkan mapping durable task/conversation ke `runId`, `jobId`, revision ID, input snapshot, dan workflow version. Tentukan satu source of truth execution status dan proyeksinya ke tabel `runs`.
- [ ] Tetapkan satu admission/resource-lock path. Coordinator tidak boleh menjalankan legacy generation executor dan Durable executor sekaligus untuk run yang sama.
- [ ] Tetapkan shutdown versus explicit cancel: shutdown pilot menyimpan pending work; user cancel terminal. Preserve semantics workflow lain.
- [ ] Tetapkan rekonsiliasi orphan berdasarkan mapping sah. Audit startup `openDatabase()`/`cleanupStaleRuns()` serta coordinator `reconcile()`; jangan menghapus cleanup global.
- [ ] Tetapkan publish/finalize idempotence dan verification-to-revision binding sebelum menandai tool/stage replay-safe.
- [ ] Tetapkan behavior saat storage tidak tersedia/corrupt atau mapping tidak lengkap: error actionable, tidak ada fallback menjalankan ulang legacy workflow diam-diam.

Exit: semua keputusan terselesaikan sebelum ada durable run di jalur aplikasi.

## C1. Integrasikan admission dan startup recovery satu job

Target utama: `src/server/db.ts`, `coordinator.ts`, `runs.ts`, `app.ts`, dan adapter minimal yang diperlukan.

- [ ] Tambahkan mapping/schema lewat pola migrasi yang sudah ada. Database historis tetap terbuka tanpa menganggap legacy failed runs memiliki checkpoint.
- [ ] Snapshot input generation dan persist identitas run/revision/model sebelum execution dimulai. Jangan menyimpan credential atau seluruh environment.
- [ ] Gunakan request identity stabil pada admission; retry identik mengembalikan task/run yang sama. Tangani mismatch payload secara eksplisit sesuai kontrak yang ditetapkan.
- [ ] Integrasikan satu execution owner dan resource serialization untuk job. Jangan membangun scheduler kedua yang bersaing dengan coordinator.
- [ ] Sesuaikan database startup cleanup dan coordinator reconciliation hanya untuk mapped pilot runs yang recoverable. Workflow lain tetap mengikuti orphan-failure policy.
- [ ] Reconcile pending/running/terminal status sebelum UI menganggap run selesai; tampilkan recovery-blocked errors jika extension/task version hilang atau mismatch.
- [ ] Wire resume, shutdown, cancellation, waiters, serta event-to-TRACE mapping. Completed/pending state berasal dari committed Durable state, bukan callback volatile semata.
- [ ] Pertahankan loopback binding dan API approval/applied terpisah. Jangan menambahkan general coding tools atau raw transcript endpoint.

Exit: satu run hanya memiliki satu executor dan status yang konsisten saat restart.

## C2. Checkpoint tahapan generation dan publish aman

Target utama: `src/server/generation.ts`, agent runtime integration, dan existing revision/publication helpers.

- [ ] Petakan actual stage boundaries strategist, writer, audit/review/revision, ATS/visual bila aktif, compile, export, publish, dan finalize. Reuse helper dan validator existing.
- [ ] Simpan sukses stage output plus hasil validation dan bounded revision-loop state secara committed sebelum tahap berikutnya. Jangan checkpoint setiap token/TRACE event.
- [ ] Resume memakai snapshot dan output revision yang sama; tidak mengambil profil, notes, atau model settings terbaru secara diam-diam.
- [ ] Persist deadline/remaining budget serta retry counters; restart tidak mereset batas duration/revision/attempt menjadi tak terbatas.
- [ ] Untuk model request terputus, rekam aborted/interrupted attempt dan usage yang diketahui; retry tidak boleh diklaim exactly-once billing.
- [ ] Jadikan compile/export/publish/finalize replay-safe melalui identity stable dan pemeriksaan artefak tervalidasi, bukan hanya flag bahwa intent pernah ditulis.
- [ ] Tangani crash window file promotion versus DB update. Periksa jalur rename dan fallback non-atomic Windows; reconcile sehingga current revision, application paths, verification, dan run status cocok.
- [ ] Pastikan regeneration tidak dapat diapprove menggunakan verification lama. Approval hanya menerima sukses verification milik revision current yang selesai; explicit approval tetap diperlukan.
- [ ] Pastikan cancellation tidak mempublikasikan sukses palsu; cleanup tidak menghapus previous current revision yang masih valid.
- [ ] Sambungkan purge terminal/job data ke retention yang ditetapkan, termasuk mapping/transcript/checkpoint. Pending atau active work tidak dihapus.
- [ ] Remove superseded single-job execution path setelah cutover. Jangan meninggalkan dual-write/compatibility runner yang membingungkan ownership.

Exit: end-to-end single-job generation recoverable, termasuk publish dan approval boundary, bukan transcript-only integration.

## C3. Regression dan acceptance Durable

Gunakan existing `node:test` conventions, faux providers/executors, profil sintetis, dan SQLite/file storage sementara. Untuk concurrency gunakan explicit gates, bukan sleep sebagai bukti serialisasi.

- [ ] Tambahkan regression yang gagal sebelum fix untuk restart/resume completed-stage skipping.
- [ ] Uji graceful close/reopen dan hard kill/restart subprocess pada checkpoint stage, interrupted model call, dan publish/finalize boundaries. Close/reopen saja bukan bukti hard-crash safety.
- [ ] Uji request dedup, version mismatch, missing mapping/storage errors, serta status reconciliation tanpa menggagalkan workflow legacy yang masih memakai orphan cleanup.
- [ ] Uji cancel pending/running dan reopen: tidak ada resurrection. Uji shutdown resumable secara terpisah.
- [ ] Uji serialization single-job melintasi coordinator/Durable. Gate removal harus membuat assertion concurrency gagal.
- [ ] Uji restart budget/revision counters, model/input snapshot stability, validasi output, dan error propagation.
- [ ] Uji publish ulang tanpa duplicate export/history atau salah binding verification. Approval dengan revision lama ditolak; manual approval sukses setelah revision current valid.
- [ ] Uji retention/delete untuk terminal runs dan job, serta perlindungan pending/active tasks dengan fixture sintetis.
- [ ] Jalankan focused tests, `npm run check`, full suite, `npm run eval`, dan `npm run build` setelah integrasi, bukan dari setiap worker mid-flight.
- [ ] Jalankan actual backend single-job generation dengan faux transport dan fixture temporary database/artifacts; hentikan proses pada gate terkontrol, restart, lalu observasi revision/status final dan jumlah stage execution.
- [ ] Verifikasi browser TRACE/status, cancel, restart/recovery, serta manual approval dengan frontend/backend build baru. Tidak ada live provider call.
- [ ] Update README/CHANGELOG dengan storage/retention, startup recovery, cancel/shutdown, task version compatibility, dan batas single-process. Catat evidence serta live verification yang belum dilakukan.

Exit: seluruh acceptance tahap C di plan terpenuhi. Jangan menandai selesai berdasarkan compilation atau isolated library smoke saja.

## D. Batas rollout dan rollback

- [ ] Review bahwa scope tetap single-job generation. Batch generation, scrape, interview, multi-process, MCP, classifier routing, dan cache optimization tidak ikut dimigrasikan.
- [ ] Pastikan SDK upgrade bisa dipisahkan dari Durable changes dan tidak bergantung pada storage baru.
- [ ] Verifikasi prosedur downgrade dengan fixture: drain pending work atau pertahankan storage/task compatibility; jangan menghapus checkpoint atau membuka versi schema baru dengan runtime lama tanpa bukti kompatibilitas.
- [ ] Isi evidence delivery di bawah hanya dengan command/hasil yang benar-benar dijalankan, termasuk blocker dan unverified live-provider behavior.

## Evidence delivery

Belum ada implementasi atau acceptance run untuk checklist ini. Bukti investigasi awal tersedia di bagian baseline pada [plan](pi_upgrade_plan.md#baseline-yang-sudah-diverifikasi).
