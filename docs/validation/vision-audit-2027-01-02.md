# ABOT Vision — audit 15 latihan dan biaya API

2 Januari 2027 · Pengujian produksi terbatas, model lokal dan simulasi.

**Keputusan yang disarankan** — pertahankan hitungan dan replay lokal. Jadikan review Z.ai pilihan pengguna. Jangan gunakan respons model sebagai penentu keamanan gerakan atau pengubah jumlah repetisi.

## Hasil per latihan

Dari 15 panggilan production, **10 menghasilkan respons terstruktur**. Median waktu respons yang berhasil 11.88 detik, rentang 2.48–20.98 detik. Durasi mencakup perjalanan jaringan, Supabase Auth, dan model. Satu percobaan per latihan tidak cukup untuk membandingkan reliabilitas antarjenis gerakan.

| Latihan | Kalibrasi ilustrasi awal | Simulasi lengkap tepat / 40 | API | Detik |
|---|---|---:|---|---:|
| bodyweight-squat | ready | 38 | 200  | 4.90 |
| squat-barbell | ready | 38 | 200  | 20.98 |
| front-squat-barbell | ready | 38 | 200  | 16.92 |
| goblet-squat | ready | 38 | 200  | 2.48 |
| reverse-lunge-dumbbell | ready | 40 | 200  | 9.11 |
| push-up | ready | 40 | 429 provider_1305 | 0.95 |
| diamond-push-up | start | 40 | 429 provider_1305 | 0.67 |
| bicep-curl-dumbbell | ready | 36 | 200  | 14.65 |
| bicep-curl-barbell | frame | 36 | 200  | 20.03 |
| hammer-curl-dumbbell | ready | 36 | 429 provider_1305 | 0.61 |
| ez-bar-curl | frame | 36 | 429 provider_1305 | 0.63 |
| pull-up | ready | 40 | 200  | 15.67 |
| chin-up | ready | 40 | 200  | 3.29 |
| shoulder-press-dumbbell | ready | 40 | 429 provider_1305 | 0.61 |
| lateral-raise-dumbbell | start | 40 | 200  | 5.74 |

**Arti kolom** — MediaPipe Pose Landmarker Lite mendapatkan 33 titik pada masing-masing 30 gambar awal dan akhir. Untuk kalibrasi, titik awal yang sama diulang setiap 100 ms selama 1,2 detik. `ready` berarti kondisi kalibrasi terpenuhi pada data tersebut, `frame` berarti sendi yang diperlukan kurang terlihat, dan `start` berarti posisi awal tidak dikenali. Ilustrasi untuk panduan latihan tidak selalu mengikuti arah kamera yang dibutuhkan. Pada Barbell Curl dan EZ Bar Curl, visibilitas siku dan pergelangan satu sisi berada di bawah ambang 0,60. Tinjau ilustrasi khusus kamera untuk keduanya serta Diamond Push Up dan Lateral Raise.

**Metode API** — satu permintaan terautentikasi per ID, tiga JPEG dari ilustrasi awal, akhir, lalu awal yang sama, bahasa Indonesia, metrik buatan identik. Permintaan dijalankan berurutan. Tidak ada rekaman pengguna. HTTP 200 mengukur keberhasilan integrasi, bukan kebenaran saran. Respons pertama menggunakan bahasa Inggris walau diminta bahasa Indonesia. Istilah seperti “membundar kaki” juga muncul. [Kode Z.ai 1305](https://docs.z.ai/api-reference/api-code) menunjukkan layanan sementara kelebihan beban. Bedakan dari 1302 untuk batas laju dan 1308 untuk kuota. Jangan langsung mengulang pengiriman gambar.

## Uji hitungan lokal

7.800 kombinasi sintetis unik. Tiap kelompok berisi 15 latihan × dua rasio gambar (1,5 dan 0,75) × 5 laju sampel (6, 8, 12, 15, 24 FPS) × empat periode (0,8, 1,2, 2, 4 detik). Setiap simulasi menggunakan tiga siklus kosinus dengan jeda awal dan akhir 0,5 detik. Sumber geometri dari fixture tracker ABOT. Input berupa koordinat sendi buatan langsung ke createTracker, tanpa kamera, kalibrasi atau model. Dua matriks berbagi 600 kontrol normal yang dihitung sekali. File CSV pendamping memuat hasil rinci.

| Skenario | 0 rep | 1 rep | 2 rep | 3 rep |
|---|---:|---:|---:|---:|
| normal | 8 | 8 | 8 | 576 |
| static | 600 | 0 | 0 | 0 |
| partial | 600 | 0 | 0 | 0 |
| gap | 600 | 0 | 0 | 0 |
| single | 320 | 8 | 0 | 272 |
| mirror | 8 | 8 | 8 | 576 |
| missStart | 16 | 0 | 584 | 0 |
| missPeak | 332 | 40 | 58 | 170 |
| invisible | 600 | 0 | 0 | 0 |
| noisy | 8 | 8 | 10 | 574 |
| lowVisibility | 600 | 0 | 0 | 0 |
| disappear | 486 | 38 | 24 | 52 |
| shortGap | 194 | 22 | 40 | 344 |

- **Normal dan mirror** — 576 dari 600 masing-masing tepat. Semua selisih normal terjadi pada 0,8 detik per repetisi, untuk squat 6 FPS dan curl 6–8 FPS. Pada 12 FPS ke atas seluruh skenario normal dalam matriks ini tepat. Hindari klaim akurasi pada manusia dari angka ini.
- **Kontrol negatif** — diam, 25% amplitudo, tanpa titik, visibilitas 0,59, serta kehilangan titik 650 ms sekitar puncak semuanya menghasilkan nol. Pada gerakan satu sisi, delapan latihan yang memerlukan kedua lengan menghasilkan nol. Tujuh latihan tampak samping melacak satu sisi sehingga tidak mengukur kesimetrisan.
- **Gangguan** — noisy menggeser koordinat sampai 0,02 per sumbu. missStart membuang awal hingga pertengahan siklus pertama. missPeak menghilangkan titik saat amplitudo di atas 90%, disappear menghilangkan 30% tengah siklus, dan shortGap menghilangkan 260 ms sekitar puncak. Respons bervariasi. Menolak mengukur saat sendi hilang dapat lebih baik daripada menebak.
- **Tempo** — untuk siklus dua detik dengan tiga hitungan tepat, median durasi yang dilaporkan 1,375 detik. Algoritma mengukur antarambang sudut. Label “detik per rep” perlu penjelasan atau pemisahan waktu seluruh siklus dari fase aktif.
- **Batas kamera** — sudut ABOT berasal dari proyeksi 2D. [Penelitian lutut](https://pmc.ncbi.nlm.nih.gov/articles/PMC13730411/) menunjukkan perlunya kontrol mutu deteksi. [Penelitian anggota gerak atas](https://pubmed.ncbi.nlm.nih.gov/42884448/) menunjukkan pengaruh arah kamera dan bidang gerak. Keduanya tidak memvalidasi ABOT secara langsung.

## Risiko dan tindakan

| Prioritas | Kasus | Tindakan yang disarankan |
|---|---|---|
| P0 | Orang lain masuk gambar, cermin, atau sendi tertutup | Pertahankan pratinjau dan persetujuan. Berikan opsi batal serta panduan merekam sendirian. Model dikonfigurasi untuk satu pose dan tidak memastikan identitas. |
| P0 | AI salah menilai atau mengarang observasi | Batasi juga observasi ke kategori terverifikasi dan terjemahan lokal. Saat ini petunjuk replay sudah dibatasi, observasi masih berupa teks bebas. |
| P0 | Layanan sibuk, kuota habis, koneksi putus | Jaga semua fungsi lokal. Pisahkan pesan kesalahan dan ukur tingkat berhasil. Jeda 10 detik di satu worker tidak menjamin pembatasan lintas worker. |
| P1 | Kamera lambat, posisi awal tidak lolos, tracking hilang | Tampilkan kualitas sampel dan cakupan sendi. Tawarkan rekam ulang atau koreksi manual. Jangan melonggarkan ambang secara global. |
| P1 | Set panjang, repetisi pertama dan terakhir berbeda | Izinkan memilih rep untuk dikirim. Tiga gambar rep terakhir tidak menggambarkan seluruh set. |
| P1 | Lunge bergantian, curl satu tangan | Jelaskan hitungan per kembali berdiri dan syarat kedua lengan. Jangan tampilkan evaluasi kiri/kanan tanpa data pendukung. |
| P1 | Layar terkunci, izin dicabut, penyimpanan penuh | Uji perangkat fisik Android, termasuk rekaman dua menit, interupsi, penghapusan dan ekspor. [MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/dataavailable_event) mencatat waktu pengiriman potongan video dapat tertunda. |

## Layanan

[Mistral Free mode](https://docs.mistral.ai/admin/billing-usage/usage-limits) tidak menyertakan kuota API. [Paket Mistral](https://docs.mistral.ai/admin/billing-usage/subscriptions) membedakan jatah Vibe dan API. [Harga Z.ai](https://docs.z.ai/guides/overview/pricing) mencantumkan GLM-4.6V-Flash gratis. Biaya Supabase dan transfer data tetap terpisah.

## Verifikasi berikutnya

Usulan pilot dengan peserta yang menyetujui perekaman. Untuk tiap latihan, bandingkan dua perangkat dan dua posisi kamera dengan hitungan manual pada lima repetisi. Catat salah hitung, selisih waktu, proporsi frame valid, suhu, durasi analisis dan kegagalan ekspor. Hentikan pengujian bila ada unggahan tanpa persetujuan, data set tertimpa, atau kamera tetap menyala setelah ditutup. Uji nyata ini belum dijalankan.
