# ABOT Vision — Mistral Conversations dan Z.ai

2 Januari 2027 · 15 latihan · satu percobaan per model per latihan

Mistral Medium 2604 lewat `/v1/conversations` menghasilkan 15/15 JSON valid berbahasa Indonesia. Pada [uji Z.ai GLM-4.6V-Flash sebelumnya](vision-audit-2027-01-02.md), 10/15 berhasil, satu di antaranya dalam bahasa Inggris. Lima gagal dengan HTTP 429 kode 1305. Pada 10 latihan yang keduanya berhasil, median waktu pulang pergi masing-masing 1,27 dan 11,88 detik. Median semua 15 respons Mistral 1,29 detik.

## Metode dan batasan

Tiga ilustrasi JPEG per latihan (awal, akhir, awal), prompt ABOT berbahasa keluaran Indonesia dan metrik simulasi (90°, 1.050 ms, 880 ms). Tanpa rekaman pengguna. Mistral menggunakan store=false, batas 320 token, jeda 4,9 detik antartes dan fungsi Supabase sementara yang sudah dihapus. Z.ai menggunakan jalur produksi dengan autentikasi pengguna. Waktu pengujian, beban penyedia, dan autentikasi berbeda. Kolom waktu mencakup jaringan. Sampel ini belum mengukur akurasi koreksi teknik atau reliabilitas jangka panjang.

## Biaya Mistral

[Usage](https://admin.mistral.ai/organization/usage) naik dari 1 ke 16 permintaan. Estimasi kumulatif naik dari $0,00 ke $0,03 dengan label Billable. Total 19.907 token input dan 483 output termasuk satu tes sebelumnya. Tambahan 18.663 input × $1,50 per juta dan 456 output × $7,50 per juta menghasilkan $0,0314145 untuk 15 tes, sekitar $2,09 per 1.000 review serupa.

[Billing](https://admin.mistral.ai/organization/billing) tetap menunjukkan kredit $0,00, tanpa metode pembayaran atau invoice saat diperiksa. [Subscription](https://admin.mistral.ai/subscription) menunjukkan Free dan menyatakan API pada paket ini memerlukan pay-as-you-go. Tidak ada pemotongan yang terlihat. Anggarkan sesuai tarif sampai status biaya dikonfirmasi.

## Kualitas respons

Lima jawaban Mistral menyebut 90° atau hampir 90°. Perubahan sudut dalam prompt tidak menentukan sudut absolut di posisi akhir. Hilangkan angka simulasi dari prompt pengujian visual berikutnya dan gunakan sensor lokal untuk menampilkan angka. Mistral memilih range 13 kali dan position dua kali. Z.ai memakai beberapa frasa janggal seperti “membundar kaki”. Gunakan ulasan sebagai deskripsi opsional setelah set. Penyedia produksi tetap sama.

## Observasi asli dan waktu dalam detik

| Latihan | Mistral (s) | Mistral (cue) | Z.ai (s) | Z.ai |
|---|---:|---|---:|---|
| bodyweight-squat | 3.19 | Tubuh turun dan naik dengan lutut ditekuk (range) | 4.90 | Lifter moves from standing to a deep squat position and back to standing. |
| squat-barbell | 1.20 | Lutut menurun hingga sudut 90 derajat lalu kembali ke posisi semula. (range) | 20.98 | Pengguna berdiri, kemudian membundar kaki dan badan, lalu kembali ke posisi berdiri. |
| front-squat-barbell | 1.18 | Barbel turun hingga lutut membentuk sudut 90 derajat lalu naik kembali. (range) | 16.92 | Pada posisi tinggi, lifter berdiri dengan kaki terbuka dan barbell di depan leher, dan pada posisi rendah, lifter menurunkan badan hingga lututnya membentuk sudut yang lebih besar dan badan rendah, kemudian kembali ke posisi tinggi. |
| goblet-squat | 1.30 | Lutut menurun hingga sudut 90 derajat lalu kembali berdiri (range) | 2.48 | Pada posisi pertama, badan berdiri tegak dengan perut di depan, kemudian badan meluruh ke bawah hingga lutut dan pinggang melengkung, lalu kembali ke posisi pertama. |
| reverse-lunge-dumbbell | 1.36 | Kaki belakang diluruskan ke belakang dan lutut depan ditekuk hingga hampir 90 derajat sebelum kembali ke posisi awal. (range) | 9.11 | Pengguna melakukan langkah balik dengan kaki belakang menunduk dan kaki depan menarik, kemudian kembali ke posisi awal. |
| push-up | 1.29 | Tubuh turun dan naik dengan siku ditekuk 90 derajat. (range) | 0.95 | HTTP 429 · provider_1305 |
| diamond-push-up | 1.39 | Tubuh turun dan naik dengan siku ditekuk dan diluruskan. (range) | 0.67 | HTTP 429 · provider_1305 |
| bicep-curl-dumbbell | 1.24 | Lengan bergerak dari bawah ke atas lalu kembali ke bawah. (position) | 14.65 | Pegangan dumbbell di lengan bawah naik dan turun dari posisi sementara di samping tubuh. |
| bicep-curl-barbell | 1.21 | Lengan bergerak dari bawah ke atas lalu kembali ke posisi semula. (range) | 20.03 | Pengguna memegang barbell di posisi bawah, lalu membentuk lengan atas hingga barbell dekat dada, kemudian kembali ke posisi awal. |
| hammer-curl-dumbbell | 1.33 | Tangan bergerak dari samping tubuh ke depan dengan dumbbell. (range) | 0.61 | HTTP 429 · provider_1305 |
| ez-bar-curl | 1.26 | Lengan bergerak dari bawah ke atas lalu kembali ke posisi awal. (range) | 0.63 | HTTP 429 · provider_1305 |
| pull-up | 1.17 | Tangan bergerak dari lurus ke tekuk dan kembali ke lurus. (range) | 15.67 | Pegangan tangan pada barangan diubah dari posisi di atas kepala menjadi di dekat dada, lalu kembali ke posisi di atas kepala. |
| chin-up | 1.58 | Tangan bergerak dari posisi menggantung ke dagu menyentuh palang lalu kembali ke posisi awal. (position) | 3.29 | Pengguna naik dan turun di antara barangan, posisi tangan dan tubuh berubah. |
| shoulder-press-dumbbell | 1.24 | Tangan naik dari samping kepala hingga lurus ke atas lalu turun kembali. (range) | 0.61 | HTTP 429 · provider_1305 |
| lateral-raise-dumbbell | 1.32 | Tangan bergerak dari samping tubuh ke posisi horizontal lalu kembali. (range) | 5.74 | Pergeseran lengan dari posisi samping ke depan dan kembali ke samping. |
