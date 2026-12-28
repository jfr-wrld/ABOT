# Home Workout ABOT

## Lingkup

Audit ini mencakup 1.172 ID di katalog lokal ABOT. Setelah penggabungan 11 alias ada 1.161 gerakan unik. Sebanyak 208 tersedia secara bawaan. Hitungan menggunakan katalog tanpa favorit dan tanpa riwayat. Gerakan buatan pengguna berada di luar audit.

[Daftar per ID](./home-workout-catalog.csv) memuat nama, alat utama, status katalog, dan kombinasi alat minimum yang didukung. Kolom Home setup menyatakan kelompok minimum. Tabel berikut menjumlahkan semua kelompok yang bisa dipakai pada tiap konfigurasi.

| Pilihan di aplikasi | Bawaan | Termasuk semua paket opsional |
| --- | ---: | ---: |
| Tanpa alat | 32 | 169 |
| Bangku datar saja | 36 | 190 |
| Dumbbell saja | 52 | 240 |
| Bangku datar dan dumbbell | 67 | 308 |
| Semua pilihan termasuk dinding dan kursi | 68 | 323 |

## Tinjauan ulang 169 gerakan

[Keputusan dan alasan per gerakan](./home-workout-review-169.csv) mencatat 47 tambahan dan 122 pengecualian. Gerakan bawaan baru meliputi Pistol Squat, Prone T Raise dengan bench datar dan dumbbell, serta Wall Sit dengan dinding. Sebanyak 44 gerakan tambahan lainnya mengikuti paket opsional.

| Kebutuhan minimum | Tambahan |
| --- | ---: |
| Tanpa alat | 12 |
| Dumbbell | 3 |
| Bench datar | 8 |
| Bench datar dan dumbbell | 7 |
| Bench datar atau kursi kokoh | 2 |
| Dinding | 10 |
| Kursi kokoh | 5 |

Dinding dan kursi harus dipilih secara eksplisit. Opsi kursi hanya muncul jika katalog yang aktif memuat gerakan terkait. Dua gerakan duduk cukup memakai salah satu dari bench atau kursi dan hanya dihitung sekali. Jumlah di layar mencakup latihan yang bisa dicari, termasuk gerakan yang mungkin tersembunyi saat filter foto aktif. Pilihan ini memperluas katalog untuk tambah dan ganti latihan. Lima gerakan awal tetap mengikuti pilihan bench dan dumbbell.

Penilaian mengikuti variasi dalam instruksi ABOT. Kata *ball* pada *ball of the foot* mengacu pada bagian kaki. *Incline* pada Seated Overhead Stretch merujuk pada posisi tubuh. Sebaliknya, Shoulder Press di katalog meminta sandaran, Seal Row membutuhkan bench tinggi dan Step-Up memerlukan pijakan yang sesuai. Ketiganya tidak otomatis cocok dengan bench datar. Kategori gerakan di luar setup juga mencakup kebutuhan partner, area untuk lari dan perlengkapan khusus.

## Metode dan batasan

Penyaringan menggunakan kategori alat, nama gerakan dan kata kunci pada instruksi lokal, dilanjutkan pemeriksaan kasus ambigu. Referensi eksternal digunakan untuk beberapa pola gerakan. Setiap entri belum diverifikasi satu per satu dengan pelatih atau video. Klasifikasi menunjukkan kecocokan alat, tanpa menilai kesiapan fisik pengguna, ruang, kebisingan, atau kondisi lantai.

Dari 1.161 gerakan unik, 716 memiliki jenis alat di luar pilihan saat ini, 122 membutuhkan kondisi tambahan dan 323 masuk daftar Home Workout. Kelompok di luar daftar tetap tersedia pada katalog biasa sesuai paket yang terpasang. Contohnya, pull-up memerlukan palang meskipun beban berasal dari tubuh. Bench datar tidak otomatis mendukung gerakan dengan sandaran miring atau posisi decline.

## Keputusan produk

- Mode rumah memakai pilihan alat per sesi. Mengubah profil gym permanen akan berpengaruh pada sesi berikutnya. Filter pencarian saja tidak mencakup saran pengganti dan riwayat.
- Pratinjau menawarkan lima gerakan dengan tiga set kosong per gerakan, mengikuti jumlah set awal ABOT. Pengguna bisa mulai kosong. Jumlah set merupakan pilihan antarmuka dan dapat diubah.
- Dumbbell floor press menggantikan dumbbell bench press saat bangku tidak tersedia. Tanpa dumbbell, pilihan awal menggunakan push-up atau incline push-up. Bent-over reverse fly dan prone W raise melatih area punggung atas dengan pola gerak berbeda dari row.
- Latihan opsional hanya tersedia setelah paket terkait diaktifkan. Penambahan latihan kustom tetap merupakan keputusan manual pengguna.
- Untuk validasi berikutnya, minta pengguna mencoba kombinasi alat yang mereka miliki dan mencatat gerakan yang harus diganti karena kekurangan alat. Setiap gerakan yang ternyata membutuhkan alat tambahan perlu ditinjau sebelum direkomendasikan lagi.

## Referensi

- [ACE Exercise Library — No Equipment](https://www.acefitness.org/resources/everyone/exercise-library/equipment/no-equipment/) untuk klasifikasi tanpa alat.
- [ACE — Bodyweight Squat](https://www.acefitness.org/resources/everyone/exercise-library/135/bodyweight-squat/) dan [Bird Dog](https://www.acefitness.org/resources/everyone/exercise-library/14/bird-dog/) untuk contoh latihan lantai dan berdiri.
- [StrengthLog — Beginner Dumbbell Program](https://www.strengthlog.com/beginner-dumbbell-program/) untuk pemilihan chest press atau floor press menurut ketersediaan bench.
- [StrengthLog — Incline Push-Up](https://www.strengthlog.com/incline-push-up/) untuk gerakan dengan tumpuan tangan lebih tinggi.

- [ACE — Squat Jump](https://www.acefitness.org/resources/everyone/exercise-library/222/squat-jump/) dan [Single Leg Squat](https://www.acefitness.org/resources/everyone/exercise-library/136/single-leg-squat/) untuk variasi squat.
- [NHS — Sitting exercises](https://www.nhs.uk/live-well/exercise/sitting-exercises/) dan [Cambridge University Hospitals — Home Exercise Programme](https://www.cuh.nhs.uk/patient-information/home-exercise-programme/) untuk latihan duduk dan tumpuan kursi.
- [Leicestershire Partnership NHS Trust — Wall Sit, halaman 10](https://www.leicspart.nhs.uk/wp-content/uploads/2026/11/LPT-CHSMSK37-Patellofemoral-Pain.pdf#page=10) untuk penggunaan dinding.
