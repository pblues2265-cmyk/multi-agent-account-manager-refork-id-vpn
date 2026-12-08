# Panduan Lengkap Hub Bisnis & Estafet A2A Gratis (Khusus MacBook Pro 2013 — macOS 11 Big Sur)

Panduan ini dirancang khusus untuk menjalankan **10 akun Muse · Meta (5 Video + 5 Non-Video) + 5 akun Google AI Pro** dalam **1 aplikasi Muse Talk** di **MacBook Pro 2013 (Intel `x86_64`, macOS 11 Big Sur)** menggunakan **100% layanan & tool gratis** tanpa API berbayar.

---

## Bagian 1 — Cara Mendapatkan & Install Aplikasi `.DMG` di MacBook Pro 2013 (Big Sur)

Karena macOS 11 Big Sur tidak bisa menginstal Xcode modern secara lokal (dan kompilasi Rust di MacBook 2013 akan sangat berat), repo ini sudah dilengkapi perakit cloud gratis via **GitHub Actions**:

1. Push perubahan repo ini ke GitHub Anda (`pblues2265-cmyk/multi-agent-account-manager-refork-id-vpn`).
2. Buka tab **Actions** di GitHub → klik workflow **"Build Muse Talk macOS 11 Big Sur (Intel x86_64) DMG"** → klik **"Run workflow"**.
3. Tunggu sekitar 10–15 menit hingga centang hijau, lalu unduh file **`Muse-Talk-v0.5.1-macos11-x86_64.dmg`** dari halaman **Releases** atau **Artifacts**.
4. Buka `.dmg` di MacBook Pro 2013 Anda, seret **Muse Talk.app** ke folder **Applications**.
5. Buka **Terminal** di MacBook, jalankan 1 baris ini agar tidak diblokir Gatekeeper macOS Big Sur:
   ```bash
   sudo xattr -rd com.apple.quarantine "/Applications/Muse Talk.app"
   ```
6. Buka **Muse Talk** dan ubah bahasa ke **Bahasa Indonesia** lewat menu **Pengaturan** di kiri bawah.

---

## Bagian 2 — Setup Awal Wajib (Agar MacBook Pro 2013 Dingin & Hemat RAM)

1. Klik ikon **Hub Bisnis** di bilah navigasi paling kiri (di bawah `VPN / Proxy`).
2. Masuk ke **Tab 1: Setup Gratis & 15 Akun**:
   - Klik **"Aktifkan Mode Hemat RAM MacBook 2013 (1-Klik)"**.
     - *Efeknya:* Seluruh 10 akun Muse berpindah ke **Protokol Ringan ⚡** (koneksi WebSocket murni tanpa membuka 10 tab browser berat, menghemat 3–4 GB RAM!), hanya 1 WebView aktif yang dijaga di memori, dan *polling* latar 15 menit dimatikan.
   - Klik **"+ Pasang Semua Kanal WebView Gratis (Tanpa API Berbayar)"**.
     - *Efeknya:* Sidebar kiri otomatis memiliki wadah terisolasi untuk **Google AI Pro (`gemini.google.com`)**, **YouTube Studio**, **Meta Business Suite (FB & IG)**, **TikTok Studio**, **Shopee Seller & Video**, **Lynk.id & Gumroad**, serta **BeatStars & SoundOn**.
3. Tambahkan & login akun-akun Anda:
   - Masukkan **10 akun Muse · Meta** (gunakan fitur Impor Cookie + ikat ke node proxy/WireGuard masing-masing di menu `VPN / Proxy`).
   - Masukkan **5 akun Google AI Pro** di kanal `GooglePro`. *(Repo ini sudah dilengkapi adaptor otomatis `gemini.google.com` sehingga akun Google AI Pro bisa ikut Grup Chat & Estafet A2A tanpa API key Gemini berbayar!)*
   - Login juga akun sosial media & toko Anda di masing-masing kanal (`YTStudio`, `FB-IG`, `TikTok`, `Shopee`, `Digital`, `Musik`).
4. Kembali ke **Hub Bisnis → Tab 1**, lalu pada tabel pembagian peran:
   - Tandai 5 akun Muse yang bisa membuat video sebagai **`Muse Video (Bisa Generate Video)`**.
   - Tandai 5 akun Muse sisanya sebagai **`Muse Non-Video (Script, SEO & Listing)`**.
   - Pastikan 5 akun Gemini berstatus **`Google AI Pro`**.

---

## Bagian 3 — Cara Pakai Perakit Alur Bisnis Manual (Tab 2)

Anda bebas menambah alur bisnis baru kapan saja tanpa coding:

1. Buka **Hub Bisnis → Tab 2: Alur Bisnis (Manual)**.
2. Klik **"+ Tambah Alur Bisnis Manual"**:
   - Isi **Nama Alur Bisnis** (misal: *Ternak Konten Faceless FB Pro* atau *Riset Produk Viral TikTok*).
   - Pilih **Mode Eksekusi**:
     - `Estafet A2A Berurutan`: Tahap 1 selesai → hasilnya otomatis dikirim ke Agen Tahap 2 → hasilnya dikirim ke Agen Tahap 3.
     - `Paralel Serentak`: Semua agen mengerjakan tugas bersamaan.
   - Klik **"+ Tambah Tahap Agen"** untuk menyusun siapa mengerjakan apa (`Google AI Pro`, `Muse Non-Video`, atau `Muse Video`), gunakan `{input}` untuk menyisipkan topik masukan.
   - Klik **"Simpan Alur Bisnis Baru"**.
3. Untuk mengeksekusi alur apa pun, klik **"Jalankan Alur →"**, ketik topik/link produk Anda, lalu klik **"Mulai Estafet A2A di Akun AI Asli →"**. Aplikasi otomatis memilih akun yang sisa kuotanya paling banyak dan langsung membuka ruang Grup Estafet A2A!

---

## Bagian 4 — Cara Pakai Affiliate Video Generator + FFmpeg Gratis di Big Sur (Tab 3)

1. Buka **Hub Bisnis → Tab 3: Affiliate Video**.
2. Isi nama/link produk affiliate, pilih target (`Shopee Video + TikTok Affiliate`), pilih gaya hook, dan pilih **3 atau 5 Variasi Video Paralel**.
3. Klik **"Generate Script & Video Paralel di Akun Muse →"**:
   - 1 akun `Muse Non-Video` meracik variasi naskah hook 15 detik + caption keranjang.
   - 3 s/d 5 akun `Muse Video` secara paralel men-generate klip visual 9:16 yang berbeda satu sama lain (aman dari deteksi video duplikat TikTok & Shopee!).
4. Untuk menggabungkan beberapa klip pendek + suara menjadi video utuh tanpa software edit berat di MacBook 2013:
   - Instal `ffmpeg` gratis sekali saja di Terminal Big Sur (atau unduh static binary macOS Intel gratis dari `evermeet.cx/ffmpeg`):
     ```bash
     brew install ffmpeg
     ```
   - Di Tab 3, klik tombol **"Script FFmpeg (.sh)"** pada proyek affiliate Anda. Taruh file `.sh` tersebut satu folder dengan `clip1.mp4`, `clip2.mp4`, `clip3.mp4` (dan `voiceover.mp3` opsional dari `edge-tts` gratis), lalu jalankan di Terminal:
     ```bash
     chmod +x rakit_*.sh && ./rakit_*.sh
     ```
   - Karena memakai `-preset ultrafast`, MacBook Pro 2013 merakit video `1080x1920` hanya dalam beberapa detik tanpa membuat kipas panas.

---

## Bagian 5 — Batch Listing oleh Beberapa Agen Muse: Produk Digital, Lagu & Shopee (Tab 4)

Semua kombinasi layanan pendukung di bawah ini **100% Gratis (Rp 0 biaya bulanan)**:

| Lini Bisnis | Platform Gratis yang Dipakai | Cara Kerja di Tab 4 (Multi-Muse Listing) |
| :--- | :--- | :--- |
| **Produk Digital** | **Google Drive (total 10 TB dari 5 Google Pro)** + **Lynk.id** (QRIS lokal gratis) + **Gumroad** | Ketik 3–5 ide produk digital (1 baris = 1 item) → klik **Bagi ke Beberapa Agen Muse Paralel**. Tiap agen membuat Judul, Copywriting, & Konsep Cover 3D sekaligus. Simpan file `.zip`/`.pdf` di Google Drive Anda, lalu tempel link-nya di Lynk.id/Gumroad. |
| **Jualan Lagu & Streaming** | **SoundOn** (gratis rilis ke Spotify, Apple Music, TikTok & IG) + **RouteNote Free** + **BeatStars Free / Bandcamp** | Pilih kategori `Lagu, Beatpack & Lisensi Audio`, masukkan daftar judul track → beberapa agen Muse serentak menyiapkan metadata `BPM`, `Key`, genre, syarat lisensi komersial, dan prompt sampul `3000x3000px`. |
| **Optimasi Produk Baru Shopee** | **Shopee Seller Centre** (WebView Terisolasi / Mass Upload) | **Cara A (Dari Screenshot):** Pilih gambar screenshot etalase kompetitor di kolom unggah → klik **"Bedah Screenshot Ini di Muse ⚡"** untuk dibuatkan konsep desain baru, mockup, judul SEO 120 karakter, & deskripsi. **Cara B (Massal):** Masukkan banyak nama produk → klik **Bagi ke Beberapa Agen Muse Paralel** → ekspor lewat **"Unduh CSV Mass Upload (.csv)"**. |

---

## Bagian 6 — Cara Posting Otomatis Gratis ke YT, FB, IG, TikTok & Shopee Video (Tab 5)

Daripada membayar aplikasi penjadwal sosmed bulanan ($30–$99/bln), gunakan fitur **Schedule Resmi Gratis** milik masing-masing platform yang sudah terisolasi rapi di dalam Muse Talk:

1. Buka **Hub Bisnis → Tab 5: Auto-Post (YT/FB/IG/TikTok)** (atau klik tombol **"Ke Auto-Post →"** dari proyek Affiliate).
2. Jika butuh variasi caption per kanal, klik **"Racik Caption di Muse Teks ⚡"**.
3. Pada daftar antrean di kanan, klik tombol **`Salin & Buka YTStudio ↗`**, **`Salin & Buka FB-IG ↗`**, **`Salin & Buka TikTok ↗`**, atau **`Salin & Buka Shopee ↗`**:
   - Aplikasi otomatis **menyalin Judul + Caption + Hashtag ke clipboard MacBook** Anda,
   - Lalu **otomatis memindahkan layar Muse Talk** langsung ke akun studio terkait yang sudah login:
     - **Meta Business Suite (`FB-IG`):** Jadwalkan 1 video Reels untuk tayang otomatis ke **Facebook Page/FB Pro & Instagram Reels sekaligus** (gratis untuk 1–4 minggu ke depan).
     - **TikTok Studio (`TikTok`):** Unggah video, tekan `Cmd + V` untuk menempel caption, tautkan produk Keranjang Kuning, lalu pilih tombol **Schedule / Jadwalkan**.
     - **YouTube Studio (`YTStudio`):** Unggah video musik panjang atau Shorts, tekan `Cmd + V`, lalu atur tanggal tayang di menu **Schedule**.

---

## Bagian 7 — Pembaruan Khusus MacBook Pro 2013 Big Sur (Chrome/Brave Terisolasi Semua Akun, Preview/Revisi/ACC & Grup Tim)

1. **Browser Chrome / Brave Terisolasi untuk SEMUA Akun (Proxy/VPN & Timezone Otomatis Ikut!):**
   - Di macOS 11 Big Sur, WebView/Safari 14 bawaan sering membuat tombol modern abu-abu/macet (termasuk halaman login `muse.ai`, Gemini, TikTok Studio, Meta Business Suite, Shopee) dan tidak mendukung proxy per-WebView.
   - Sekarang **Mode Chrome / Brave Terisolasi** aktif secara default di Big Sur untuk **semua akun** (Muse, Google AI Pro, YouTube Studio, FB/IG, TikTok Studio, Shopee, Lynk.id, BeatStars, Hark, Cue, & Custom Sites):
     - Setiap akun memakai folder profil Chrome/Brave terpisah (`profiles/<uuid>/chromium`) sehingga sesi & cookie tidak saling bercampur.
     - **Proxy / VPN / WireGuard / Proxy Pool** tiap akun otomatis diteruskan ke jendela Chrome/Brave lewat jembatan proxy lokal (`--proxy-server`).
     - **Timezone per akun** otomatis ikut (`TZ` + CDP `Emulation.setTimezoneOverride`).
     - Cookie sesi otomatis disinkronkan di latar belakang ke Muse Talk.
   - **Khusus Login Muse (1-Klik Otomatis):** Klik **⚡ Login Otomatis via Chrome / Brave (Proxy & Timezone Ikut)** → ketik email & login seperti biasa → begitu berhasil masuk dashboard Muse, Muse Talk otomatis menangkap sesi, menutup jendela login, dan langsung membuka **Chat Native Ringan** (tidak perlu salin Cookie manual!).
   - Anda bisa menyalakan/mematikan mode Chrome/Brave kapan saja lewat **Pengaturan** atau **Hub Bisnis → Tab 1**, dan setiap akun punya tombol cepat **`🌐`** di sidebar, Detail Drawer, dan Hub Bisnis.
2. **Alur Fleksibel: Preview → Revisi + Foto Referensi → ACC → Tahap Berikutnya (Semua Alur):**
   - Semua alur di **Hub Bisnis** (*Alur Bisnis*, *Affiliate Video*, dan *Multi-Muse Listing*) kini default memakai mode **Bertahap + Preview & ACC** serta mendukung **Unggah Foto Produk / Referensi Visual**.
   - Setiap hasil agen (video, gambar, maupun naskah) di Grup Chat maupun Chat Langsung dilengkapi 3 tombol langsung:
     - **`👁️ Preview & ACC`**: Memutar video/melihat gambar dalam layar penuh (dengan tombol Unduh) sebelum Anda menyetujui.
     - **`✏️ Revisi + Foto`**: Meminta agen yang sama memperbaiki hasil pertama lengkap dengan arahan koreksi + lampiran foto referensi baru.
     - **`✅ ACC & Lanjut Tahap →`**: Menyimpan hasil final ke Konteks Grup agar dibaca agen berikutnya dan langsung melanjutkannya ke tahap selanjutnya (atau kirim ke **Auto-Post**).
3. **Menu Baru `Grup Tim` (Mention & Standby):**
   - Klik ikon **`Grup Tim`** di bilah navigasi kiri untuk membuat grup berisi beberapa agen (misal **Grup Konten** — tersedia tombol 1-klik **"+ Buat Grup Konten"** maupun **"+ Grup Kustom"**).
   - Di dalam grup, klik chip **`@NamaAgen`** (atau ketik `@` di kotak pesan) untuk memerintah agen tertentu saja. Agen lain di dalam grup **otomatis membaca seluruh riwayat percakapan & hasil ACC** dan tetap **Standby** menunggu giliran perintah tanpa ikut membalas sebelum dipanggil.
