# Audit duplikat katalog ABOT

Audit lokal atas 1.172 latihan yang sudah dipetakan aplikasi, terdiri dari 138 bawaan, 295 Atlas, dan 739 Free Exercise DB opsional. Tidak termasuk latihan kustom atau data akun. Seluruh ID unik. Audit ini tidak mengubah ID, catatan, statistik, maupun definisi gerakan.

## Hasil penerapan lokal

- Sepuluh kelompok memakai satu pilihan per gerakan di daftar. Sembilan kelompok di tabel ditambah Smith Single-Leg Split Squat dengan Smith Bulgarian Split Squat. Sebelas baris ganda disembunyikan. Semua ID asli tetap tersedia di indeks untuk riwayat dan rutinitas.
- Urutan prioritas pilihan mengikuti penggunaan terakhir, favorit, ilustrasi, lalu urutan di src/data/catalog-identity.ts. PR dan beban per set tidak digabung.
- Metadata 17 latihan Smith dari Free Exercise DB memakai smith_machine. Salinan lama mempertahankan aturan beban dan pemisahan rekor per gym.
- Daftar standar memuat 203 latihan berilustrasi. Preview katalog tambahan berisi 958 gerakan tanpa memasang paket. Free Exercise DB tetap opsional, termasuk 30 entri yang memiliki ilustrasi baru. Daftar ini tidak menghitung latihan pribadi.
- Tes src/data/catalog-audit.test.ts memeriksa ID, kelompok, metadata Smith, PR dan target rutinitas. Jalankan `node_modules/.bin/vitest run src/data/catalog-audit.test.ts -u` setelah mengubah katalog untuk memperbarui preview dan tinjau perubahan JSON.

## Dua nama persis sama

| Nama | ID | Penilaian |
| --- | --- | --- |
| T-Bar Row | t-bar-row / atlas-t-bar-row | Alat tercatat machine dan barbell. Periksa jenis tumpuan dan pegangan sebelum menggabungkan. Jika berbeda, tampilkan alat pada nama. |
| Leg Press (Machine) | leg-press-machine / fedb-Smith_Machine_Leg_Press | Beda alat. Bedakan Leg Press (Smith Machine) dari mesin leg press. |

## Kandidat gerakan sama dengan nama berbeda

| Gerakan | ID yang perlu dibandingkan |
| --- | --- |
| One Arm Row (Dumbbell) | one-arm-row-dumbbell / atlas-one-arm-dumbbell-row |
| Single Arm Seated Row (Cable) | single-arm-seated-row-cable / atlas-seated-one-arm-cable-row |
| Smith decline press | fedb-Decline_Smith_Press / fedb-Smith_Machine_Decline_Press / atlas-smith-machine-decline-bench-press |
| Smith incline bench press | fedb-Smith_Machine_Incline_Bench_Press / atlas-smith-machine-incline-bench-press |
| Smith close-grip bench press | fedb-Smith_Machine_Close-Grip_Bench_Press / atlas-smith-machine-close-grip-bench-press |
| Smith pistol squat | fedb-Smith_Machine_Pistol_Squat / atlas-smith-machine-pistol-squat |
| Smith shoulder press | fedb-Smith_Machine_Overhead_Shoulder_Press / atlas-smith-machine-shoulder-press |
| Smith calf raise | fedb-Smith_Machine_Calf_Raise / atlas-smith-machine-standing-calf-raise |
| Band good morning | fedb-Band_Good_Morning / atlas-standing-band-good-morning |

Ada 17 ID Free Exercise DB yang menyebut Smith. Sebanyak 16 diklasifikasikan machine dan satu barbell. Periksa metadata alat terlebih dahulu. Squat bawaan memakai sumber Barbell_Full_Squat sedangkan fedb-Barbell_Squat memakai Barbell_Squat. Periksa kedalaman gerak sebelum menyamakan. Pertahankan variasi dengan resistance band, posisi berdiri atau duduk, dan jumlah alat berbeda.

## Metode dan batasan

Bandingkan ID dan nama setelah normalisasi kapitalisasi dan spasi. Lanjutkan dengan exerciseKey, perbandingan istilah one dan single, urutan kata, posisi, serta pemeriksaan ID sumber Smith. Pencocokan kata dapat mengabaikan perbedaan penting seperti band. Daftar kandidat belum memverifikasi kesamaan biomekanik dari setiap video atau instruksi.
