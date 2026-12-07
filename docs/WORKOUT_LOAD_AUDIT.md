# Audit beban exercise dan workout

Tanggal: 7 Desember 2026. Dokumen ini merekam kondisi sebelum perbaikan. Lihat [hasil implementasi dan validasi](validation/workout-load-fixes-2026-12-07.md) untuk status terbaru.

## Cakupan dan bukti

- Inventaris seluruh **1.172 exercise bawaan**: 138 seed + 1.034 extended, 1.172 ID unik. Custom exercise milik akun tidak diperiksa.
- Distribusi equipment: bodyweight 275, barbell 200, dumbbell 171, machine 129, cable 109, kettlebell 58, band 35, Smith 15, other 180.
- Load mode: total 929, per_hand 220, unilateral 23. Log type: weight_reps 863, reps_only 255, duration 30, distance_duration 24.
- [Inventaris CSV](validation/exercise-load-inventory-2026-12-07.csv) berisi klasifikasi setiap exercise. [Bukti JSON](validation/exercise-load-audit-2026-12-07.json) berisi hasil hitungan dan kandidat bermasalah.
- Screening menghasilkan **99 exercise untuk review**, bukan 99 bug yang semuanya terkonfirmasi: 10 ballistic lift bertipe durasi, 4 assisted pull/chin/dip tanpa bodyweight, 66 nama unilateral dengan tanda hubung, 18 kandidat satu implement, 6 bodyweight unilateral. Kategori dapat tumpang tindih. Bodyweight unilateral sendiri tidak otomatis salah: faktor dua sesuai keputusan produk jika reps dicatat per sisi.
- Dua eksekusi Vitest: 89 dan 52 tes lulus; satu tes inventaris diulang, sehingga **140 tes unik** (139 tes existing + satu probe audit). Probe sementara dihapus setelah menghasilkan bukti. Tidak ada uji UI live atau validasi biomekanik. Lint/build tidak diulang karena hasil akhir hanya dokumentasi dan data audit.

## Aturan aktual

| Jenis | Arti input | Contoh satu set 10 reps | Volume aplikasi |
|---|---|---|---|
| Barbell | Total bar + seluruh plate | Bar 20 + kiri 20 + kanan 20: input 60 | 600 kg-reps |
| Dumbbell, per_hand | Berat satu dumbbell; reps per tangan | 20 per tangan | 400 kg-reps |
| Unilateral | Beban dan reps per sisi; sistem mengasumsikan kedua sisi dilakukan | 20 per sisi | 400 kg-reps |
| Goblet/swing, total | Berat satu implement | 20 | 200 kg-reps |
| Pull-up, BW 70 | Input tambahan 0; body load dicatat saat set selesai | 70 efektif | 700 kg-reps |
| Weighted pull-up | Tambahan +10 terhadap BW 70 | 80 efektif | 800 kg-reps |
| Assisted bodyweight | Bantuan 20 direkam -20 terhadap BW 70 | 50 efektif | 500 kg-reps |
| Push-up, BW 70 | Koefisien internal 0,64 | 44,8 efektif | 448 kg-reps |
| Machine/cable | Angka beban yang dicatat pengguna | 40 | 400 kg-reps bila total |
| Duration/cardio | Waktu, atau jarak dan waktu | Tidak memakai tonase strength | Metrik durasi/jarak |

**Bar ikut dihitung, tetapi input manual tidak otomatis ditambah berat bar.** Input 40 dianggap total 40, bukan 40 plate + 20 bar. Plate calculator menghitung `(target − bar)/2`, lalu mengembalikan total termasuk bar. Preset kg adalah 20/15/10/0; gunakan berat bar aktual, terutama Smith/EZ. Ini preset produk, bukan jaminan berat semua alat.

Hanya set selesai, bukan warm-up, dan reps positif yang berkontribusi ke volume. Nilai persist selalu kg; lbs dikonversi di UI. Drop set/failure tetap dihitung dalam volume. PR heaviest/e1RM dumbbell tetap per tangan; PR volume memakai faktor dua. e1RM memakai Epley `w × (1 + reps/30)`, kecuali 1 rep memakai w. Itu estimasi, bukan hasil tes 1RM, dan tidak ada cutoff reps tinggi.

Body load tersimpan sebagai snapshot saat set ditandai selesai. Riwayat lama tanpa snapshot hanya menghitung tambahan beban. Jika profil belum punya berat badan, bodyweight tidak mendapat body load. Koefisien bodyweight di aplikasi adalah estimasi produk, belum tervalidasi secara biomekanik dalam audit ini. Machine/cable/Smith dipisah per lokasi untuk pembandingan PR bila location ID tersedia; angka stack tidak dikonversi berdasarkan pulley atau lever.

## Temuan terkonfirmasi dan prioritas

### P1 — metadata menentukan rumus yang salah

1. **10 Hang Clean/Snatch menjadi duration.** `defaultLogType` mencocokkan `hang` sebelum kategori lain; contoh `fedb-Hang_Clean`, `fedb-Hang_Snatch`, `atlas-two-dumbbell-hang-clean`. Input strength diganti input waktu dan overload tidak tersedia. Sumber: `src/data/normalize.ts:44`.
2. **Assisted Chin-Up/Dip/Pull-Up (Machine) tidak bodyweight.** Tiga entri atlas memakai beban positif biasa. Bantuan 20 kg dihitung 20 × reps, bukan BW − 20; bantuan lebih besar dapat tampak sebagai PR beban. Band Assisted Pull-Up juga tidak bodyweight; angka resistensi band memerlukan model tersendiri, bukan dianggap sama dengan counterweight mesin. Sumber: metadata CSV, `src/data/catalog.ts`, `src/data/bodyweight-load.ts`, `src/lib/calc.ts:41`.
3. **Satu dumbbell dihitung dua.** `pullover-dumbbell` dan `overhead-triceps-extension-dumbbell` memakai `per_hand`, padahal instruksi katalog menyatakan satu dumbbell dipegang kedua tangan. Input 20 × 10 menghasilkan 400, seharusnya 200 menurut definisi tonase implement. Ini terkonfirmasi dari instruksi, berbeda dengan 18 kandidat screening yang masih perlu review individual.
4. **Nama unilateral bertanda hubung tidak dikenali.** Regex menerima `single arm`, bukan `single-arm`. Contoh Single-Arm Row (Cable), `atlas-seated-one-arm-cable-row`, menjadi total; 20 × 10 per sisi menghasilkan 200 alih-alih 400. Ada 66 kandidat; dampak numerik tidak seragam karena `per_hand` dan `unilateral` sama-sama ×2, meskipun label input berbeda. Sumber: `src/data/normalize.ts:34`.

### P2 — tampilan, histori, dan saran tidak konsisten

5. **Kartu exercise terlipat memakai rumus tersendiri.** `ExerciseCard.tsx:219` hanya `weightKg × reps`, tanpa loadMode/bodyLoad. Dumbbell 20 × 10 tampil 200 di kartu dan 400 di volume sesi. Gunakan kalkulasi pusat untuk keduanya.
6. **Riwayat bodyweight menyembunyikan tambahan/bantuan.** `set-metrics.ts:76`, dipakai history dan exercise detail, hanya menampilkan reps ketika isBodyweight. BW, BW+10 dan BW−20 dengan reps sama sulit dibedakan meski perhitungan berbeda.
7. **Pergantian Added/Assisted mengubah set yang sudah selesai.** `useWorkoutStore.ts:331` membalik tanda seluruh set dalam exercise, bukan hanya set berikutnya. Set BW70+10 ×10 yang selesai dapat berubah dari volume800 ke600 ketika mode diganti. Mode per set diperlukan bila ingin mencampur weighted dan assisted tanpa mengubah hasil sebelumnya.
8. **Dua dumbbell + latihan per kaki masih ambigu.** Bulgarian Split Squat memiliki instruksi dumbbell di setiap tangan, tetapi mode unilateral dan label kg/side. Input 20 dengan dua dumbbell 20, 10 reps tiap kaki, menghasilkan400; bila menghitung seluruh implement sepanjang kedua sisi, hasilnya800. Model saat ini tidak memisahkan jumlah implement dari jumlah sisi. Jika pengguna memasukkan total40 per sisi hasilnya800, tetapi konvensi itu belum jelas di UI.
9. **Koefisien bodyweight tidak konsisten antar entri.** Back Extension seed memakai0,5; 45-Degree Back Extension atlas memakai fallback1. BW70 ×10 menjadi350 vs700. Perbedaan ini perlu keputusan metadata yang eksplisit; audit ini tidak menetapkan koefisien fisiologis penggantinya.
10. **Metadata loadMode tidak di-snapshot di sesi.** `calc.ts:66` mengambil loadMode dari definisi exercise saat ini. Edit custom exercise atau koreksi katalog dapat menghitung ulang volume historis. Snapshot bodyLoad saja belum mengunci seluruh semantik hitungan.
11. **Plate calculator dapat melewatkan kombinasi tepat.** Target32, bar20, plate5 dan3, stok1 pasang5 dan2 pasang3: greedy memilih5 per sisi =>30, padahal3+3 per sisi =>32. Terbukti lewat fungsi asli. Sumber: `src/lib/plate-calculator.ts:58`. Ini kasus inventaris custom/terbatas, bukan semua preset standar.
12. **Saran swap tidak memperhitungkan loadMode.** `exercise-swapper.ts:153` memakai rasio equipment (dumbbell/kettlebell≈0,41 barbell) tanpa membedakan satu implement versus pasangan. Riwayat pengganti dicari tanpa filter gym. Angka tersebut perlu dipresentasikan sebagai estimasi dan tidak dijadikan ekuivalensi pasti.

## Area tambahan yang perlu kebijakan eksplisit

- Band/other: saat tidak ditandai bodyweight, angka input diperlakukan sebagai beban biasa. Belum ada kurva resistensi band atau model lever/landmine; jangan klaim tonase lintas alat sebagai usaha fisik setara.
- Gym inventory hanya dipakai jika unit equipment sama dengan unit tampilan; jika berbeda kalkulator memakai konfigurasi perangkat, warm-up memakai default. Pengguna bisa mendapat susunan bar berbeda setelah berganti kg/lbs (`src/lib/gym-equipment.ts`, `PlateCalculatorModal.tsx`, `warmup.ts`).
- Warm-up compound barbell/Smith: bar kosong bila target minimal dua kali bar, lalu40/60/80%; alat lain50/75%, dibulatkan. Default bar20 tidak mengetahui bar Smith aktual.
- Coach overload memakai top `weightKg`, sedangkan volume memakai effective load. Assisted negatif dianggap tidak loaded, sehingga jalur kenaikan/penurunan bantuan belum dimodelkan seperti beban positif (`progressive-overload.ts:94`).
- Asumsi unilateral adalah kedua sisi dengan reps sama; sesi satu sisi saja atau reps berbeda tidak dapat dibedakan oleh faktor dua global.

## Rekomendasi implementasi berikutnya

1. Betulkan metadata terkonfirmasi: sepuluh timed lifts, tiga assisted machines, dua single-dumbbell seed, lalu review kandidat lainnya dengan instruksi masing-masing.
2. Pisahkan semantik `load basis` (total/per implement/assistance), `implement count`, dan `rep basis` (total/per side). Beri override per exercise; jangan bergantung pada nama saja.
3. Pakai satu fungsi perhitungan untuk logger, kartu, summary, history, PR, dan coach. Simpan versi aturan serta metadata per set/sesi agar koreksi tidak diam-diam mengubah histori.
4. Label input eksplisit: “Total termasuk bar”, “Berat satu dumbbell”, “Total beban per sisi”, “Bantuan mesin”. Tampilkan bantuan/tambahan pada history.
5. Tambahkan regression tests untuk temuan di atas sebelum memperbaiki implementasi; uji browser terpisah setelah perubahan. Hindari migrasi histori tanpa preview dampaknya.

Tes existing yang lulus menunjukkan perilaku yang sudah tercakup tetap konsisten; tidak membuktikan metadata seluruh katalog benar. Audit tidak mengubah workout, akun, atau data Supabase.
