# Deck Bersama + Edit lewat AI — Rancangan

Tanggal: 9 Des 2026 · Pemilik: Capt (SPV Retail) · Status: menunggu persetujuan

## Tujuan dan alasannya

Saat ada briefing mendadak, tim butuh deck berisi data terbaru tanpa menunggu Capt mengumpulkan
dan menyusun bahan dari tiap orang. Deck Bersama adalah satu presentasi di dashboard (menu **Deck**).
Setiap divisi mengisi bagiannya sendiri cukup dengan mengetik perintah ke agennya. Tim tidak perlu
mengedit manual.

Ukuran sukses: briefing mendadak bisa disiapkan dalam hitungan menit oleh tim sendiri, dan Capt
cukup membuka atau mengunduh deck yang sudah jadi.

## Sasaran

- Satu deck bersama, dibuka dari menu **Deck** setelah login dengan akun masing-masing.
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
  - Tiap divisi hanya bisa mengubah bagiannya sendiri.
  - Bagian divisi lain tetap terlihat (lihat saja) sebagai contoh.
  - Capt bisa mengedit semua bagian dan mengatur di halaman Deck siapa yang boleh mengedit tiap
    divisi (nyala/mati per akun).
- **Kuota AI per orang per hari.**
  - Default 15 perintah/hari; Capt tidak dibatasi.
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

Batas per divisi: slide judul + maksimal 6 slide isi.

### Tema

- Disimpan sebagai satu objek tema: warna utama, warna aksen, latar (gelap/terang), font, logo,
  teks kaki.
- Panel **Tema** di halaman Deck hanya muncul untuk Capt.
- Default: gaya J.A.R.V.I.S (latar gelap, aksen #38d6ff).
- Kalau Capt punya template PPT GODA, tema disesuaikan dengan template itu.

### Data yang boleh dibaca AI

Data diambil dari blok data harian dashboard yang diperbarui jam 18.00 (LIVE, AM, SIDAK_AM, PROD),
lalu disaring per akun sama seperti tampilan dashboard sekarang:

| Akun | Data yang boleh dibaca |
|---|---|
| Capt, intan (admin) | Semua data dashboard |
| `rs` / `trainer` / `design` | AM & sidak hanya AM di daftar `ams` miliknya; angka nasional ringkas (komisi, sell out, stok, task) |

Pengecualian di baris kedua belum pasti, lihat Pertanyaan terbuka no. 3.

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
| `ai_quota` | akun → kuota harian (default 15) |

### Tampilan

- **Menu Deck** di dashboard Capt/admin dan di halaman tim.
- **Halaman Deck:**
  - daftar slide berurutan per divisi;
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

## Keputusan yang saya ambil (silakan koreksi)

- Satu deck aktif, arsip saat dikosongkan.
- Maksimal 6 slide isi per divisi.
- Kuota default 15 perintah/hari per orang; Capt tanpa batas.
- Model Claude Sonnet terbaru.
- Divisi lain melihat perubahan saat membuka/menyegarkan, bukan real-time.
- Excel dan tombol export siap pakai ditunda ke tahap berikutnya.

## Pertanyaan terbuka untuk Capt

1. Apakah Capt punya file template PPT GODA (logo, warna, font) untuk dijadikan tema? Kalau tidak,
   tema default gaya J.A.R.V.I.S.
2. Intan (Admin Retail) saat ini akunnya level admin dan melihat semua data. Apakah di Deck ia juga
   boleh mengedit bagian divisi lain, atau hanya Admin Retail?
3. Untuk akun `rs` dan `trainer`: apakah AI boleh memakai angka nasional (komisi, sell out, stok), atau
   hanya data AM area masing-masing?
