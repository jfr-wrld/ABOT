# Home Workout ABOT

## Lingkup

Audit ini mencakup 1.172 ID di katalog lokal ABOT. Setelah penggabungan 11 alias ada 1.161 gerakan unik. Sebanyak 208 tersedia secara bawaan. Hitungan menggunakan katalog tanpa favorit dan tanpa riwayat. Gerakan buatan pengguna berada di luar audit.

[Daftar per ID](./home-workout-catalog.csv) memuat nama, alat utama, status katalog, dan kombinasi alat minimum yang didukung. Kolom Home setup menyatakan kelompok minimum. Tabel berikut menjumlahkan semua kelompok yang bisa dipakai pada tiap konfigurasi.

| Pilihan di aplikasi | Bawaan | Termasuk semua paket opsional |
| --- | ---: | ---: |
| Tanpa alat | 31 | 157 |
| Bangku datar saja | 35 | 168 |
| Dumbbell saja | 51 | 225 |
| Bangku datar dan dumbbell | 65 | 276 |

## Metode dan batasan

Penyaringan menggunakan kategori alat, nama gerakan dan kata kunci pada instruksi lokal, dilanjutkan pemeriksaan kasus ambigu. Referensi eksternal digunakan untuk beberapa pola gerakan. Setiap entri belum diverifikasi satu per satu dengan pelatih atau video. Klasifikasi menunjukkan kecocokan alat, tanpa menilai kesiapan fisik pengguna, ruang, kebisingan, atau kondisi lantai.

Dari 1.161 gerakan unik, 716 memiliki jenis alat di luar cakupan dua pilihan, 169 memerlukan peninjauan atau perlengkapan lain dan 276 masuk daftar Home Workout. Kelompok di luar daftar tetap tersedia pada katalog biasa sesuai paket yang terpasang. Contohnya, pull-up memerlukan palang meskipun beban berasal dari tubuh. Bench datar tidak otomatis mendukung gerakan dengan sandaran miring atau posisi decline.

## Keputusan produk

- Mode rumah memakai pilihan alat per sesi. Mengubah profil gym permanen akan berpengaruh pada sesi berikutnya. Filter pencarian saja tidak mencakup saran pengganti dan riwayat.
- Pratinjau menawarkan lima gerakan dengan tiga set kosong per gerakan, mengikuti jumlah set awal ABOT. Pengguna bisa mulai kosong. Jumlah set merupakan pilihan antarmuka dan dapat diubah.
- Dumbbell floor press menggantikan dumbbell bench press saat bangku tidak tersedia. Tanpa dumbbell, pilihan awal menggunakan push-up atau incline push-up. Bent-over reverse fly dan prone W raise melatih area punggung atas dengan pola gerak berbeda dari row.
- Latihan opsional hanya tersedia setelah paket terkait diaktifkan. Penambahan latihan kustom tetap merupakan keputusan manual pengguna.
- Untuk validasi berikutnya, minta pengguna mencoba empat konfigurasi dan mencatat gerakan yang harus diganti karena kekurangan alat. Setiap gerakan yang ternyata membutuhkan alat tambahan perlu ditinjau sebelum direkomendasikan lagi.

## Referensi

- [ACE Exercise Library — No Equipment](https://www.acefitness.org/resources/everyone/exercise-library/equipment/no-equipment/) untuk klasifikasi tanpa alat.
- [ACE — Bodyweight Squat](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/) dan [Bird Dog](https://www.acefitness.org/resources/everyone/exercise-library/14/bird-dog/) untuk contoh latihan lantai dan berdiri.
- [StrengthLog — Beginner Dumbbell Program](https://www.strengthlog.com/beginner-dumbbell-program/) untuk pemilihan chest press atau floor press menurut ketersediaan bench.
- [StrengthLog — Incline Push-Up](https://www.strengthlog.com/incline-push-up/) untuk gerakan dengan tumpuan tangan lebih tinggi.
