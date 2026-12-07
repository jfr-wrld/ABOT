# Koreksi beban workout — 7 Desember 2026

## Hasil

90 exercise bawaan mendapat koreksi eksplisit berdasarkan audit metadata dan instruksi gerakannya. Katalog tetap berisi 1.172 ID unik: 905 total, 172 per_hand, 95 unilateral. Tidak ada ID dihapus atau diganti. [Inventaris setelah koreksi](exercise-load-inventory-corrected-2026-12-07.csv) dapat dibandingkan dengan [inventaris audit awal](exercise-load-inventory-2026-12-07.csv).

- Sepuluh Hang Clean/Snatch memakai weight_reps, bukan duration.
- Lima varian satu dumbbell/kettlebell yang dipegang kedua tangan memakai total: dua seed, Straight-Arm Pullover, Kettlebell Overhead Triceps Extension, dan Lying Overhead Triceps Extension atlas.
- Nama one-arm/single-arm/single-leg bertanda hubung serta lima variasi windmill/Turkish get-up memakai unilateral. Tiga kandidat triceps dengan dumbbell di masing-masing tangan tetap per_hand sesuai instruksi. Enam kandidat bodyweight unilateral mempertahankan konvensi dua sisi; ini bukan validasi biomekanik koefisiennya.
- Tiga assisted machine memakai bodyweight dan default bantuan. Band Assisted Pull-Up memakai reps_only, tanpa input beban dan tanpa perkiraan tonase band.
- Koefisien Back Extension, Bench Dip, dan Incline Push-Up konsisten dengan koefisien seed yang sudah ada. Ini menyelaraskan aturan produk, bukan klaim pengukuran fisik presisi.

## Konvensi input

| Latihan | Input untuk 10 repetisi | Volume |
|---|---|---|
| Barbell, bar20 + plate20 kiri + plate20 kanan | 60 kg total | 600 kg-reps |
| Dumbbell press, dua dumbbell20 | 20 kg per tangan | 400 kg-reps |
| Single-arm row, dumbbell20, kedua sisi | 20 kg dan10 reps per sisi | 400 kg-reps |
| Bulgarian split squat, dua dumbbell20, kedua kaki | 40 kg total yang dibawa dan10 reps per kaki | 800 kg-reps |
| Bulgarian split squat, satu dumbbell20, kedua kaki | 20 kg total dan10 reps per kaki | 400 kg-reps |
| Pullover satu dumbbell20 dipegang dua tangan | 20 kg total | 200 kg-reps |
| Assisted machine, berat badan70, bantuan20 | Bantuan20, disimpan −20 | 500 kg-reps |

Unilateral mengasumsikan kedua sisi selesai dengan repetisi sama. Model belum mencatat jumlah sisi atau repetisi kiri/kanan secara terpisah. Petunjuk logger sekarang menjelaskan total beban per sisi, termasuk menjumlahkan dua dumbbell untuk Bulgarian.

## Konsistensi dan riwayat

- Kartu terlipat memakai setVolume yang sama dengan sesi. Warm-up dikecualikan, load mode dan body load ikut dihitung.
- Set selesai menyimpan loadMode. Snapshot dipertahankan ketika normalisasi backup dilakukan. PR, history, story volume, coach volume, dan symmetry memakai snapshot yang sama.
- Entri katalog yang berubah mode memiliki legacyLoadMode untuk set lama tanpa snapshot. Tidak ada migrasi massal weightKg/bodyLoadKg. Riwayat lama yang pernah memakai override custom tanpa snapshot tidak dapat direkonstruksi secara pasti; penguncian penuh berlaku untuk set baru.
- loadRulesVersion mencegah koreksi katalog terus menimpa edit pengguna setelah upgrade pertama; field dipertahankan saat backup dipulihkan.
- Riwayat menunjukkan BW+ atau BW− untuk tambahan/bantuan. Legacy assisted-machine positif tetap ditampilkan sebagai catatan beban lama, bukan dibaca sebagai tambahan bodyweight.
- Legacy assistance tanpa body snapshot/mode tidak dipakai sebagai PR atau sumber Previous; statistik Heaviest juga mengecualikannya. Volume lama dipertahankan. Tidak dilakukan penebakan berat badan masa lalu.
- Mengganti Added/Assisted hanya mengubah set belum selesai. Penambahan set, penyelesaian biasa, dan penyelesaian sekaligus menerapkan tanda bantuan sesuai mode. Coach menyesuaikan mode sebelum menerapkan target; saran tambahan reps mempertahankan nilai bantuan, bukan mengubahnya menjadi bodyweight tanpa bantuan.
- Snapshot baru menahan perubahan metadata berikutnya. Riwayat dengan konvensi lama dan baru tidak otomatis disetarakan; jangan menginterpretasikan perubahan tonase akibat koreksi sebagai progres fisik.

## Kalkulator dan swap

- Kalkulator mencari kombinasi alternatif ketika greedy menyisakan beban. Kasus target32, bar20, stok1 pasang5 dan2 pasang3 kini memakai3+3 per sisi dan tepat32.
- Saran swap tidak memakai rasio per-hand untuk single shared implement atau unilateral; tanpa riwayat yang cocok input dibiarkan kosong. Riwayat mesin untuk swap dibatasi lokasi gym.

## Verifikasi

- Regression tests diamati gagal sebelum perbaikan pada metadata, snapshot, plate combination, teks bodyweight, default bantuan, signed carry, dan coach assistance.
- Full Vitest: 114 files, **812 tests passed**.
- Pemeriksaan paket commit secara terpisah: 113 files, **810 tests passed**. Dua tes sync dari pekerjaan terpisah tidak dimasukkan ke commit workout ini.
- Full ESLint dan production build Node22: lulus.
- Playwright: **13 passed**, mencakup load-rules, bodyweight, island/history, dan plate calculator. Semua berjalan di browser context terisolasi pada port3100; tidak memakai akun pengguna atau menulis ke Supabase.
- Review independen menemukan tiga masalah tambahan: signed carry/bulk completion, mode coach, dan Heaviest legacy assistance. Ketiganya diperbaiki, termasuk regresi store dan browser untuk coach.
- Eksekusi browser awal memiliki tiga kegagalan locator: nama Bulgarian ambigu, nama cable row keliru, dan kartu terlipat memakai region tanpa heading. Locator dikoreksi; eksekusi final seluruhnya lulus.

## Batas yang tetap berlaku

- Hanya satu sisi atau repetisi kiri/kanan berbeda memerlukan perluasan model pencatatan; faktor unilateral saat ini selalu dua.
- Koefisien bodyweight selain keselarasan pola yang disebut di atas masih heuristik, termasuk fallback untuk gerakan tidak dikenal. Audit ini tidak memvalidasi seluruh koefisien secara biomekanik.
- Konfigurasi gym dan tampilan dengan unit berbeda masih memakai perilaku awal: kalkulator/warm-up dapat fallback ke konfigurasi perangkat/preset. Perubahan lintas unit belum termasuk patch ini.
- Berat bar Smith/EZ tidak dapat dideteksi otomatis. Input barbell harus total bar+plate; pilih bar aktual pada konfigurasi kalkulator.
- Tidak menambahkan model pulley, lever, atau kurva resistensi band; tidak menambahkan saran otomatis untuk menurunkan bantuan mesin.

Validasi di atas dilakukan secara lokal. Tidak ada deployment produksi pada pekerjaan ini.
