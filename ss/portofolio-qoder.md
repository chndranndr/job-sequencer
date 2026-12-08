# Job Sequencer — Asisten Pencarian Kerja Berbasis Qoder Agent SDK

![Cover promosi Job Sequencer berbasis Qoder Agent SDK](gambar/job-sequencer-cover.png)

**Portofolio Bootcamp Agentic AI Development With Qoder**  
**Dari pencarian lowongan hingga persiapan wawancara, dalam satu alur kerja berbantuan AI.**

[Lihat kode proyek pada branch Qoder](https://github.com/chndranndr/job-sequencer/tree/feat/qoder-agent-sdk)

## Deskripsi singkat

Job Sequencer adalah aplikasi personal berbasis Qoder Agent SDK yang membantu mengubah profil profesional menjadi daftar peluang kerja yang relevan, dokumen lamaran yang disesuaikan, dan persiapan wawancara yang kontekstual. Agen mencari, menilai, menulis, dan meninjau melalui tahapan yang dapat ditelusuri dalam satu dashboard lokal. Pengguna tetap menentukan peluang yang dipilih dan menyetujui setiap langkah penting.

## Deskripsi lengkap

Mencari pekerjaan membutuhkan lebih dari menemukan lowongan. Setiap posisi memiliki kebutuhan berbeda, setiap CV perlu menonjolkan pengalaman yang tepat, dan setiap lamaran perlu dipantau agar tindak lanjutnya tidak terlewat. Ketika semuanya tersebar di portal, dokumen, dan catatan pribadi, pekerjaan administratif mudah mengambil perhatian dari persiapan yang paling penting.

Saya mengembangkan **Job Sequencer** untuk menyatukan proses tersebut. Aplikasi ini menggunakan Qoder Agent SDK sebagai runtime AI yang terhubung dengan tools pencarian, konteks profil, serta alur penyusunan dokumen. Pengguna mendapatkan satu tempat untuk memahami peluang, menyiapkan lamaran, dan mengikuti progresnya.

Pencarian dimulai dari profil dan preferensi pengguna. Agen mengambil lowongan melalui tools yang disediakan aplikasi, membaca detail posisi, dan dapat memperbaiki kueri ketika hasil awal belum memadai. Daftar hasil dilengkapi penilaian kecocokan, kekuatan kandidat, serta kesenjangan yang perlu diperhatikan. Dengan begitu, pengguna memiliki bahan pertimbangan yang lebih jelas sebelum memilih pekerjaan.

Setelah lowongan dipilih, penyusunan CV dan surat lamaran berjalan melalui peran yang terpisah: **Strategist** menentukan penekanan pengalaman, **Writer** menyusun dokumen, **Factual Auditor** meninjau kesesuaian klaim, **Critic** menilai kualitas, dan **Reviser** memperbaiki temuan. Pemeriksaan terhadap bukti profil membantu menjaga agar penyesuaian dokumen tetap berpijak pada pengalaman kandidat.

Alur berlanjut ke pelacakan lamaran, latihan wawancara sesuai konteks pekerjaan, dan penyusunan draf tindak lanjut. Aktivitas agen dapat dilihat melalui TRACE, sehingga pengguna dapat mengikuti tahapan yang sedang berjalan dan meninjau riwayat prosesnya.

Versi pada branch **feat/qoder-agent-sdk** memigrasikan runtime sebelumnya dari Pi ke Qoder. Fokus proyek ini adalah membawa kemampuan agentic AI ke produk yang berguna: tools digunakan untuk tindakan yang jelas, hasil ditinjau melalui beberapa tahap, dan keputusan akhir tetap berada di tangan pengguna.

## Workflow agentic

### Pencarian adaptif sampai tindak lanjut

Diagram berikut merangkum alur produk. Setiap perpindahan ke tahap dokumen, wawancara, atau tindak lanjut dimulai melalui tindakan pengguna.

```mermaid
flowchart TD
    A[Pengguna meninjau profil dan preferensi] --> B[Pengguna memulai pencarian]
    B --> C[Agen Qoder menyusun kueri]
    C --> D[Tools mencari lowongan dan mengambil detail]
    D --> E[Agen menilai hasil dan memeriksa sisa anggaran pencarian]
    E --> F{Perlu pencarian tambahan dan anggaran tersedia?}
    F -->|Ya| C
    F -->|Tidak| G[Akhiri pencarian dengan hasil dan alasan penghentian]
    G --> H[Daftar lowongan berperingkat di PATTERN]
    H --> I[Pengguna meninjau detail dan memilih lowongan]
    I --> J[Pengguna memulai penyusunan CV dan surat lamaran]
    J --> K[Pipeline penulisan dan pemeriksaan dokumen]
    K --> L[Pengguna meninjau dan menyetujui dokumen]
    L --> M[Pengguna mengirim lamaran dan mencatat status]
    M --> N[Pengguna memulai latihan wawancara atau draf tindak lanjut]
    N --> O[Agen membantu berdasarkan konteks pekerjaan]
```

Agen memiliki ruang untuk menyesuaikan pencarian, sementara aplikasi mengendalikan sumber, tools, dan anggaran eksekusi. Tools `searchJobs`, `fetchJobDetails`, `inspectSearchState`, dan `finishSearch` membuat pencarian memiliki tindakan serta kondisi berhenti yang eksplisit. Hasil kosong atau anggaran habis tidak diartikan sebagai keberhasilan menemukan kandidat yang cocok.

### Penyusunan dokumen dengan pemeriksaan berlapis

```mermaid
flowchart TD
    A[Profil terstruktur dan lowongan terpilih] --> B[Strategist menentukan strategi lamaran]
    B --> C[Writer menyusun CV dan surat lamaran]
    C --> D[Validasi klaim terhadap bukti profil]
    D --> E[Factual Auditor dan Critic meninjau dokumen]
    E --> F{Perlu revisi dan jatah putaran tersedia?}
    F -->|Ya| G[Reviser memperbaiki dokumen berdasarkan temuan]
    G --> D
    F -->|Tidak| H{Pemeriksaan faktual kritis lolos?}
    H -->|Tidak| I[Hentikan finalisasi dan tampilkan masalah]
    H -->|Ya| J[Render PDF dan verifikasi dokumen]
    J --> K[Draf dan hasil pemeriksaan ditinjau pengguna]
    K --> L[Persetujuan eksplisit sebelum status Ready]
```

Diagram ini menyederhanakan alur inti. Riset perusahaan, pemeriksaan ATS, dan pemeriksaan visual tersedia sebagai tahap tambahan sesuai konfigurasi. Putaran revisi inti dibatasi; pencapaian batas tidak otomatis berarti dokumen bebas masalah atau siap digunakan.

**Pembagian peran di atas dikoordinasikan oleh aplikasi melalui sesi Qoder.** Ini menggambarkan orkestrasi yang sudah ada, sedangkan delegasi melalui fitur subagent bawaan SDK merupakan peluang pengembangan berikutnya.

## Nilai tambah Qoder dalam proyek ini

Qoder menyediakan kemampuan runtime yang langsung relevan untuk aplikasi agentic: integrasi tools melalui MCP, percakapan berkelanjutan, streaming aktivitas, dan kontrol izin. Job Sequencer memanfaatkannya untuk menghubungkan agen dengan fungsi pencarian, menjaga konteks percakapan wawancara, serta memperlihatkan progres pekerjaan kepada pengguna.

| Kapabilitas | Penerapan dan manfaat pada Job Sequencer |
| --- | --- |
| Integrasi tools melalui MCP | Agen memanggil fungsi pencarian yang disediakan aplikasi dengan input terstruktur. |
| Sesi percakapan berkelanjutan | Latihan wawancara dapat dilanjutkan dalam sesi yang sama dengan konteks pekerjaan terkait. |
| Streaming aktivitas | Progres agen dan pemanggilan tools dapat ditampilkan melalui TRACE. |
| Kontrol izin tools | Akses agen dibatasi pada tools yang didaftarkan untuk sesi tersebut. |
| Dukungan subagent bawaan SDK | Membuka jalur pengembangan delegasi ke agen spesialis; belum diaktifkan pada branch portofolio ini. |

**Keunggulan Qoder untuk pengembangan berikutnya terletak pada dukungan subagent yang tersedia secara native.** Pi memilih inti yang minimal dan mendukung subagent melalui ekstensi atau orkestrasi tambahan. Qoder menyediakan mekanisme definisi agen spesialis sebagai bagian dari SDK, sehingga ada fondasi untuk mengembangkan pembagian tugas dengan instruksi dan tools per peran. Pada proyek ini, nilai tersebut menjadi arah evolusi dari pipeline yang sudah berjalan, tanpa mengklaim peningkatan akurasi atau kecepatan yang belum diukur. Lihat [dokumentasi Qoder Agent SDK](https://docs.qoder.com/cli/sdk/overview) dan [dokumentasi Pi](https://github.com/earendil-works/pi/tree/main/packages/coding-agent).

## Pengguna tetap memegang keputusan

Job Sequencer dirancang untuk satu pengguna dengan dashboard dan penyimpanan lokal. Pemrosesan AI menggunakan layanan model melalui runtime Qoder, sehingga local-first tidak berarti seluruh inferensi berlangsung offline.

Pengguna memilih lowongan, memeriksa dokumen, memberikan persetujuan, dan mencatat status lamaran. Pengiriman lamaran maupun pesan tetap dilakukan manual. Pemisahan ini memungkinkan bantuan AI digunakan secara bertahap dengan hasil yang dapat ditinjau sebelum tindakan di luar aplikasi.

## Teknologi dan kompetensi yang ditunjukkan

| Lapisan | Teknologi atau pendekatan |
| --- | --- |
| Antarmuka | React, Vite, dan TypeScript dengan tampilan bergaya music tracker |
| Backend | Fastify dan Node.js |
| Runtime AI | Qoder Agent SDK melalui runtime lokal qodercli |
| Integrasi agen | MCP tools, sesi terkontrol, dan orkestrasi peran oleh aplikasi |
| Penyimpanan | SQLite untuk data dan status alur kerja |
| Kualitas hasil | Validasi klaim, audit fakta, kritik kualitas, dan revisi terbatas |
| Keterlacakan | Riwayat eksekusi serta aktivitas agen melalui TRACE |

Proyek ini menunjukkan kemampuan membangun produk full-stack yang mengintegrasikan AI dengan data dan tindakan nyata. Tantangan pengembangannya mencakup pengelolaan konteks, pembatasan akses tools, pemeriksaan keluaran model, serta penyajian proses agen agar dapat dipahami pengguna.

## Galeri alur penggunaan

### 1. DISK — Profil sebagai dasar personalisasi

Profil, preferensi, dan konfigurasi sumber menjadi dasar agen dalam mencari serta menilai peluang yang relevan.

![DISK menampilkan profil dan konfigurasi pencarian](gambar/image1.png)

### 2. PATTERN — Peluang yang lebih mudah diprioritaskan

Daftar lowongan menyajikan skor kecocokan untuk membantu pengguna menentukan posisi yang akan ditinjau lebih lanjut.

![PATTERN menampilkan daftar lowongan beserta skor kecocokan](gambar/image2.png)

### 3. SAMPLE — Memahami alasan kecocokan

Detail posisi menampilkan informasi pekerjaan, kekuatan kandidat, dan kesenjangan yang perlu dipertimbangkan sebelum melamar.

![SAMPLE menampilkan detail lowongan dan penilaian kecocokan](gambar/image3.png)

### 4. Live run — Progres agen terlihat

Pengguna dapat mengikuti status eksekusi Qoder dan tahapan pekerjaan yang sedang berjalan.

![Live run menampilkan proses agen Qoder](gambar/image4.png)

### 5. Aktivitas agen — Proses di balik dokumen

Jejak aktivitas memperlihatkan tahapan perencanaan, penulisan, validasi, audit, dan penilaian kualitas.

![Catatan aktivitas pipeline penyusunan dokumen](gambar/image5.png)

### 6. CV PDF — Hasil yang dapat ditinjau

Dokumen lamaran ditampilkan dalam PDF agar pengguna dapat memeriksa isi dan tampilannya sebelum menyetujui penggunaan.

![Contoh CV dalam format PDF](gambar/image6.png)

### 7. ORDER — Progres lamaran dalam satu tampilan

Papan status membantu melacak perjalanan lowongan dari seleksi sampai tahap lamaran yang dicatat pengguna.

![ORDER menampilkan papan status lamaran](gambar/image7.png)

### 8. PHRASE — Persiapan wawancara yang kontekstual

Latihan menggunakan konteks pekerjaan dan profil untuk membantu pengguna menyiapkan jawaban yang relevan.

![PHRASE menampilkan latihan wawancara](gambar/image8.png)

### 9. TRACE — Riwayat yang bisa ditelusuri

Riwayat eksekusi memudahkan pengguna meninjau kembali proses, status, dan aktivitas sebelumnya.

![TRACE menampilkan riwayat eksekusi agen](gambar/image9.png)

## Kode sumber

Implementasi portofolio tersedia pada [branch feat/qoder-agent-sdk](https://github.com/chndranndr/job-sequencer/tree/feat/qoder-agent-sdk). Alur penyusunan dokumen dapat ditinjau pada [generation.ts](https://github.com/chndranndr/job-sequencer/blob/feat/qoder-agent-sdk/src/server/generation.ts), integrasi SDK pada [qoder.ts](https://github.com/chndranndr/job-sequencer/blob/feat/qoder-agent-sdk/src/server/qoder.ts), dan tools pencarian pada [search/tools.ts](https://github.com/chndranndr/job-sequencer/blob/feat/qoder-agent-sdk/src/server/search/tools.ts).
