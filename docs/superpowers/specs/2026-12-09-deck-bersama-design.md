# Deck Bersama + Edit lewat AI — Rancangan

Tanggal: 9 Des 2026 · Pemilik: Capt (SPV Retail) · Status: disetujui Capt, versi pertama dibangun (antrean)

## Tujuan dan alasannya

Saat ada briefing mendadak, tim butuh deck berisi data terbaru tanpa menunggu Capt mengumpulkan
dan menyusun bahan dari tiap orang. Deck Bersama adalah satu presentasi bersama di ruang kerja
terpisah dari dashboard data. Menu **Deck** di dashboard hanya berupa tautan ke ruang kerja itu.
Setiap divisi mengisi bagiannya sendiri cukup dengan mengetik perintah ke agennya. Tim tidak perlu
mengedit manual.

Ukuran sukses: briefing mendadak bisa disiapkan dalam hitungan menit oleh tim sendiri, dan Capt
cukup membuka atau mengunduh deck yang sudah jadi.

## Sasaran

- Satu deck bersama di **ruang kerja Deck** (`/deck`), terpisah dari tampilan data supaya tidak
  bercampur. Menu **Deck** di dashboard Capt dan di halaman tim hanya tautan ke sana.
- Ruang kerja Deck berisi **folder per divisi**. Masing-masing folder adalah ruang agen divisinya
  (`/deck/retail-specialist`, `/deck/trainer-area`, `/deck/admin-retail`, `/deck/design-3d`),
  ditambah tampilan **Deck lengkap** yang menggabungkan semua bagian berurutan.
  - Saat login, anggota tim langsung masuk ke folder divisinya.
  - Folder divisi lain bisa dibuka dalam mode lihat saja.
- Isi deck:
  - Slide pembuka milik Capt (J.A.R.V.I.S).
  - Empat bagian divisi, masing-masing diawali slide judul divisi lalu slide isi:

| Divisi | Agen | Akun (peran) |
|---|---|---|
| Retail Specialist | F.R.I.D.A.Y | ifan, hafid, mufid (`rs`) |
| Trainer Area | E.D.I.T.H | oki, raka (`trainer`) |
| Admin Retail | V.E.R.O.N.I.C.A | intan (`admin`) |
| Design 3D | D.U.M.-E | dedy (`design`) |

- **Edit hanya lewat perintah AI.** Contoh: "isi slide kami dengan progres lightbox & sidak area kami",
  "tambah grafik sidak per AM", "ringkas slide 2 jadi 3 poin".
- **Tema dari Capt.** Apa pun perintahnya, semua slide tetap satu tema dan satu warna. Tema hanya
  bisa diubah Capt.
- **Hak edit per divisi.**
  - Tiap divisi hanya bisa mengubah bagiannya sendiri. Ini berlaku juga untuk Intan: ia hanya
    mengedit Admin Retail, supaya fokus ke tugas masing-masing.
  - Bagian divisi lain tetap terlihat (lihat saja) sebagai contoh.
  - Capt bisa mengedit semua bagian dan mengatur di halaman Deck siapa yang boleh mengedit tiap
    divisi (nyala/mati per akun).
- **Kuota AI per orang per hari.**
  - Default 25 perintah/hari per orang; Capt tidak dibatasi.
  - Capt bisa menaikkan atau menurunkan kuota per orang dan melihat pemakaian.
- **Tampil dan unduh.** Deck bisa dibuka layar penuh di dashboard dan diunduh sebagai file PPT
  dengan tema yang sama.
- **Batalkan.** Setiap perubahan AI tersimpan sebagai versi, dan tombol "Batalkan" mengembalikan
  bagian divisi ke versi sebelumnya.

## Bukan sasaran (versi pertama)

- Edit manual teks/posisi di slide.
- Edit bersamaan secara real-time dengan kursor.
  - Bagian tiap divisi terpisah, jadi bentrok jarang.
  - Kalau dua orang dari divisi yang sama mengirim perintah bersamaan, yang kedua diminta muat ulang.
- AI membuat gambar.
- Upload foto ke slide (bisa ditambah nanti).
- Ekspor Excel dan tombol export siap pakai (pilihan C sebelumnya). Dicatat untuk tahap berikutnya.
- Lebih dari satu deck. Versi pertama: satu deck aktif. Capt bisa "Kosongkan deck" untuk briefing
  baru, dan deck lama tersimpan sebagai arsip.

## Yang tidak boleh terjadi (walau secara teknis jalan)

- Perintah tim membuat warna atau tata letak keluar dari tema Capt.
- Satu divisi mengubah atau menghapus bagian divisi lain.
- AI menampilkan data di luar yang boleh dilihat akun tersebut, misalnya AM area lain untuk akun
  `rs`/`trainer`.
- Biaya AI membengkak tanpa terlihat.
- AI mengarang angka. Angka di slide hanya boleh berasal dari data dashboard. Kalau datanya tidak
  ada, AI menulis bahwa datanya belum tersedia.

## Pendekatan yang dipertimbangkan

1. **Deck dengan template GODA di dashboard (dipilih).**
   - Slide disimpan sebagai data terstruktur di Supabase.
   - AI hanya mengubah isi data itu; tampilan selalu dari tema Capt.
   - Paling aman untuk aturan per divisi, paling hemat biaya AI, dan ekspor PPT rapi.
   - Kekurangannya: bentuk slide terbatas pada jenis yang disediakan.
2. **AI mendesain slide bebas (HTML).**
   - Paling fleksibel secara visual.
   - Ditolak: hasil tidak seragam (melanggar "satu tema"), lebih mahal, dan ekspor PPT berantakan.
3. **Google Slides bersama lewat akun layanan.**
   - Hasilnya file Slides asli.
   - Ditolak: perlu akses Google tiap anggota, dan batas "hanya edit bagian sendiri" tidak bisa dijaga
     karena siapa pun yang membuka file bisa mengubah semuanya.

Capt memilih pendekatan 1.

## Rancangan

### Jenis slide (template)

AI memilih salah satu jenis ini dan hanya mengisi kontennya. Tampilan ditentukan tema.

| Jenis | Isi |
|---|---|
| `judul_divisi` | Nama divisi, agen, penanggung jawab (otomatis, tidak bisa dihapus) |
| `poin` | Judul + 1–6 poin (opsional sub-poin) |
| `angka` | Judul + 2–4 angka besar (label, nilai, keterangan) |
| `tabel` | Judul + tabel maks 8 baris × 5 kolom |
| `grafik` | Judul + grafik batang/donut/garis dari data (maks 12 titik) |
| `dua_kolom` | Judul + dua kolom poin (mis. capaian vs kendala) |

Jumlah slide per divisi tidak dibatasi.

### Tema

- Disimpan sebagai satu objek tema: warna utama, warna aksen, latar (gelap/terang), font, logo,
  teks kaki.
- Panel **Tema** di halaman Deck hanya muncul untuk Capt.
- Default: gaya J.A.R.V.I.S (latar gelap, aksen #38d6ff).
- Capt sedang mencari ide tema untuk **Summary 2026 / meeting tahunan** yang sesuai dengan pekerjaan
  Retail. Tema tidak menghalangi pembangunan: deck dibangun dengan tema default, lalu tema pilihan
  Capt dipasang lewat panel Tema tanpa mengubah slide.

### Data yang boleh dibaca AI

Data diambil dari blok data harian dashboard yang diperbarui jam 18.00 (LIVE, AM, SIDAK_AM, PROD),
lalu disaring per akun sama seperti tampilan dashboard sekarang:

| Akun | Data yang boleh dibaca |
|---|---|
| Capt, intan (admin) | Semua data dashboard |
| Retail Specialist (`rs`) | Semua data dashboard (bebas) |
| `trainer` / `design` | AM & sidak hanya AM di daftar `ams` miliknya; angka nasional ringkas (komisi, sell out, stok, task) |

Baris `trainer` / `design` adalah keputusan saya, bisa dikoreksi.

Server yang menyiapkan data tersaring ini. AI tidak pernah mengakses data mentah langsung.

### Alur perintah AI

1. Pengguna mengetik perintah di kotak agen pada bagian divisinya.
2. Server (fungsi Vercel `api/deck-ai.js`) melakukan:
   - memeriksa login dan hak edit divisi;
   - memeriksa kuota harian;
   - menyiapkan data tersaring dan isi bagian divisi saat ini.
3. Claude API dipanggil dengan tool terstruktur, yang hanya bisa melakukan:
   - tambah, ubah, hapus atau urutkan slide di bagian divisi itu;
   - membalas teks singkat ke pengguna.
4. Server memvalidasi hasilnya:
   - jenis slide dikenal dan batas ukuran dipatuhi;
   - tidak menyentuh bagian lain.
   - Lalu hasilnya disimpan sebagai versi baru dan kuota dicatat.
5. Halaman Deck memperbarui tampilan. Divisi lain melihat perubahan saat membuka atau menyegarkan
   deck.

Model: Claude Sonnet versi terbaru, cukup untuk menyusun slide dan lebih hemat dari Opus.

### Penyimpanan (Supabase, project goda-dashboard, Singapura)

Tabel baru dengan RLS aktif tanpa policy. Hanya server (service role) yang bisa membaca dan menulis,
sama seperti tabel akun.

| Tabel | Isi |
|---|---|
| `deck` | judul, tema, status (aktif/arsip), waktu |
| `deck_section` | divisi, daftar slide (JSON), versi, diubah oleh, waktu |
| `deck_version` | riwayat isi bagian per perubahan (untuk Batalkan) |
| `deck_access` | akun → divisi yang boleh diedit (diatur Capt) |
| `ai_usage` | akun, tanggal, jumlah perintah, token terpakai |
| `ai_quota` | akun → kuota harian (default 25) |

### Tampilan

- **Menu Deck** di dashboard Capt/admin dan di halaman tim: tautan ke ruang kerja `/deck`.
- **Ruang kerja Deck:** layar beranda berisi 4 folder divisi dan Deck lengkap.
  - Tiap folder memakai warna dan nama agennya.
  - Halaman ini tidak memuat tampilan data dashboard.
- **Folder divisi:**
  - daftar slide bagian divisi itu;
  - bagian sendiri diberi tanda "Bisa diedit" dan kotak perintah agen;
  - bagian lain diberi tanda "Lihat saja".
- **Tombol:**
  - Tampilkan (layar penuh, navigasi panah)
  - Unduh PPT
  - Batalkan
  - Sisa kuota hari ini
- **Khusus Capt:** Tema, Hak edit, Kuota & pemakaian, Kosongkan deck.

### Ekspor PPT

File dibuat di browser dengan pustaka PptxGenJS (disimpan di `public/`), memakai tema dan jenis slide
yang sama, sehingga file PPT terlihat sama dengan di dashboard.

## Prasyarat dari Capt

1. **SUPABASE_SECRET_KEY di Vercel** (masih tertunda). Deck butuh Supabase aktif di server.
2. **ANTHROPIC_API_KEY di Vercel.**
   - Dibuat di console.anthropic.com dengan akun/billing GODA, lalu ditempel sendiri di Vercel →
     Settings → Environment Variables.
   - Kunci tidak pernah dikirim lewat chat.
   - Saran: pasang batas belanja bulanan di console Anthropic sebagai pengaman kedua selain kuota.

## Diserahkan ke pembangun

- Detail tampilan slide mengikuti gaya dashboard.
- Teks prompt sistem agen.
- Penanganan error dan pesan dalam Bahasa Indonesia.
- Pengujian: aturan hak edit, kuota, validasi hasil AI, ekspor PPT.

## Keputusan (sudah dijawab Capt)

- Jumlah slide per divisi tidak dibatasi.
- Kuota 25 perintah per orang per hari; Capt tanpa batas.
- Intan hanya mengedit Admin Retail.
- Deck berada di ruang kerja terpisah dengan folder per divisi; menu di dashboard hanya tautan.
- Retail Specialist bebas memakai semua data dashboard.

## Keputusan yang saya ambil (silakan koreksi)

- Satu deck aktif, arsip saat dikosongkan.
- Trainer Area dan Design 3D memakai data AM areanya ditambah angka nasional ringkas.
- Model Claude Sonnet terbaru.
- Perubahan divisi lain terlihat saat membuka/menyegarkan, bukan real-time.
- Excel dan tombol export siap pakai ditunda ke tahap berikutnya.

## Masih terbuka

- Tema Summary 2026 (Capt sedang mencari ide). Tidak menghalangi pembangunan.

## Perubahan 9 Des: antrean, bukan Claude API

Capt memilih tanpa biaya API. Alur versi pertama:

1. Tim mengetik permintaan di `/deck`. `api/deck-api.js` memeriksa login, hak edit divisi dan kuota
   (25/hari, Capt tanpa batas), lalu menyimpan ke `deck_request` beserta potongan data yang sudah
   disaring untuk akun itu (`lib/deck.js`).
2. Jadwal Claude (cloud, tiap jam 07.00–22.00 WIB) membaca antrean lewat konektor Supabase,
   menyusun slide, lalu memanggil `deck_apply` (validasi jenis slide, simpan versi) atau `deck_fail`.
3. `/deck/tampil` menampilkan deck Summary 2026 dengan slide semua divisi; `/deck` adalah ruang kerja.

Waktu tunggu paling lama ±70 menit. Jalur laptop tiap 5 menit menyusul setelah Claude Code CLI
terpasang di laptop. Tabel `ai_usage`/`ai_quota` belum dibuat: kuota dihitung dari `deck_request`.
Ekspor PPT dan panel Capt (tema, hak edit, kuota per orang) masuk tahap berikutnya.
