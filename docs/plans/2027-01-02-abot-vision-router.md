# ABOT Vision — rancangan pengendali permintaan AI

2 Januari 2027 · Usulan teknis setelah uji integrasi. Perubahan kebijakan di bawah belum diaktifkan.

## Keputusan

Pertahankan MediaPipe di perangkat dan satu Supabase Edge Function untuk review opsional. Pengguna yang baru selesai satu set harus bisa langsung mencatat repetisi tanpa menunggu jawaban AI. Model cloud hanya membantu memilih bagian replay yang layak dilihat.

[Audit 15 latihan](../validation/vision-audit-2027-01-02.md) menghasilkan 10 jawaban terstruktur dan 5 penolakan sementara dari penyedia. Median permintaan berhasil 11,88 detik. Sampel kecil ini belum mengukur kapasitas. Mengganti kunci saat penyedia sibuk tidak menjamin pemulihan.

| Opsi | Manfaat | Konsekuensi | Keputusan |
|---|---|---|---|
| MediaPipe lokal | Tetap berfungsi saat layanan cloud sibuk, video lokal | Ketepatan dipengaruhi sudut dan perangkat | Jalur utama |
| Supabase + Z.ai | Satu permintaan yang disetujui, memanfaatkan login yang ada | Latensi dan batas gratis bervariasi | Jalur tambahan |
| Mistral API | Kandidat pembanding jika ada anggaran | Memerlukan kuota API dan persetujuan penyedia baru | Jangan aktifkan otomatis |
| Router Go terpisah | Kontrol antrean terpusat | Tambahan hosting, pemeliharaan dan jalur data gambar | Tinjau jika pengukuran beban membuktikan kebutuhan |

## Kontrak dan jalur data yang sudah ada

1. Kamera memeriksa posisi awal dan menghitung mundur tiga detik. MediaRecorder merekam tanpa suara. MediaPipe memproses video lokal sesudah set.
2. Pengguna memeriksa jumlah repetisi. Jika data deteksi cocok, pengguna bisa membuka pratinjau tiga JPEG dari awal, puncak dan akhir repetisi lengkap terakhir.
3. Setelah pengguna menekan Kirim, aplikasi memanggil `POST /functions/v1/vision-review`. Diperlukan sesi Supabase valid dan persetujuan. Payload memuat `exercise, lang, frames, range, outMs, backMs, consent`. Batas 550.000 byte, tiga JPEG dengan sisi terpanjang 512 piksel dari klien.
4. Server memanggil `glm-4.6v-flash` dengan maksimum 320 token keluaran. Batas tunggu penyedia 25 detik, batas klien 35 detik. Token login tidak diteruskan ke penyedia.
5. Hasil memuat observasi teks dan petunjuk replay pilihan ABOT. Pengguna tetap memegang kendali atas data set. Video, gambar dan balasan tidak masuk riwayat sinkronisasi. ABOT tidak dapat menarik kembali gambar yang telah dikirim.

## Perubahan yang diusulkan

| Kondisi | Perilaku ABOT | Pengiriman ulang |
|---|---|---|
| Tidak masuk, offline, atau tidak menyetujui | Gunakan replay serta metrik lokal | Tidak ada |
| Ketukan ganda dan koneksi putus | Kunci tombol selama proses. Gunakan ID permintaan acak lintas worker dengan masa berlaku pendek | Tidak ada pengulangan otomatis |
| 401 dari Supabase | Beri tahu bahwa sesi berakhir, pertahankan hasil lokal | Perlu login dan konfirmasi baru |
| 400, 413, 415 | Periksa format, ukuran serta kelengkapan JPEG di perangkat | Hanya setelah diperbaiki |
| Jeda internal | Hitung mundur berdasarkan waktu yang tersisa | Ketukan pengguna setelah jeda |
| Z.ai 1302 | Hormati Retry-After jika tersedia, hentikan pengiriman sementara | Manual |
| Z.ai 1305 | Tampilkan “AI sedang sibuk. Hasil perangkat tetap tersedia.” | Manual, setelah jeda |
| Z.ai 1308 atau kuota habis | Tangguhkan review cloud sampai kuota kembali | Tanpa model berbayar |
| Kunci salah, layanan dimatikan | Matikan tombol kirim, beri pemberitahuan ke pengelola | Setelah konfigurasi pulih |
| Timeout atau 5xx | Kembali ke hasil lokal. Status penerimaan gambar mungkin tidak diketahui | Jangan mengirim ulang diam-diam |
| Jawaban tidak sesuai gambar, bahasa atau format | Tampilkan fakta lokal saja. Batasi observasi ke kategori yang dapat diverifikasi | Tidak ada |

## Kendali penggunaan dan privasi

- Jeda saat ini 10 detik per pengguna per worker. Usulkan pembatas atomik lintas worker melalui Postgres privat. Simpan penghitung dan waktu kedaluwarsa saja. Hindari penyimpanan gambar, respons, token, email atau isi latihan dalam log.
- Usulan awal untuk pilot tertutup, 1 permintaan aktif per pengguna dan maksimal 1 permintaan aktif ke penyedia sampai batas akun dikonfirmasi. Jika penuh, langsung tawarkan hasil lokal. Jangan antrekan foto di server.
- Usulan penghentian sementara, 3 kegagalan 1305 atau 5xx beruntun membuka jeda 60 detik. Setelahnya izinkan satu permintaan baru yang disetujui pengguna. Pisahkan kegagalan autentikasi dari statistik kesehatan penyedia.
- Sediakan sakelar server untuk menonaktifkan pengiriman tanpa memengaruhi latihan. Tetapkan batas harian sesuai kuota akun dan anggaran Supabase yang terverifikasi. Jangan menyalin kapasitas dari aplikasi lain.
- Tambahkan pilihan repetisi dan peringatan jika orang lain tampak dalam gambar. Pratinjau harus identik dengan gambar yang dikirim. Jangan mengirim otomatis setelah kembali online.
- Prioritaskan petunjuk replay terjemahan lokal. Larang perubahan otomatis pada beban, repetisi, PR atau rutinitas dari jawaban AI.

## Rencana validasi

1. Uji layanan tiruan untuk klik ganda, klien paralel, jeda lintas worker, format salah, timeout, respons non-JSON, 401, 429 dan 5xx. Beban tinggi hanya pada lingkungan uji dengan penyedia tiruan.
2. Uji akun terpisah dan tempelkan ID uji acak. Pastikan permintaan pengguna A tidak dapat membaca hasil pengguna B. Verifikasi tidak ada gambar atau kredensial pada log.
3. Uji perangkat fisik dengan gerakan lambat dan cepat, cermin, sendi tertutup, perubahan orientasi, interupsi sistem, penyimpanan penuh, dan mode pesawat.
4. Ukur keberhasilan per kode, median dan persentil ke-95, serta jumlah panggilan per persetujuan. Kriteria wajib untuk pilot adalah nol unggahan tanpa izin, nol perubahan set oleh AI, dan fitur lokal tetap bisa digunakan pada setiap kegagalan cloud.

## Acuan harga dan batas

- [Mistral — penggunaan dan batas](https://docs.mistral.ai/admin/billing-usage/usage-limits). Kunci dapat dibuat pada Free mode tetapi model API membutuhkan kuota API atau kredit prabayar. Keberhasilan permintaan dan angka TPM di aplikasi lain tidak membuktikan biaya nol untuk ABOT.
- [Z.ai — harga](https://docs.z.ai/guides/overview/pricing) dan [arti kode kesalahan](https://docs.z.ai/api-reference/api-code). Flash dan FlashX berbeda. Periksa kembali sebelum setiap perubahan model.
