# Riset template jadwal latihan ABOT

## Keputusan yang disarankan

Prioritaskan jadwal tiga hari yang seimbang, variasi sesi empat hari, dan kemampuan melanjutkan sesi terlewat. Pertahankan ID routine, catatan pribadi, dan histori per set. Rekomendasi ini untuk pengguna dewasa sehat yang ingin mengatur latihan kekuatan. Belum ada pengukuran permintaan pengguna atau uji efektivitas di ABOT.

## Dasar riset

- [ACSM, 17 Maret 2026](https://acsm.org/resistance-training-guidelines-update-2026/) merangkum 137 tinjauan sistematis. Utamakan konsistensi serta latihan kelompok otot utama sedikitnya dua kali seminggu. Sekitar 10 set mingguan per kelompok otot adalah acuan untuk hipertrofi, bukan kewajiban setiap pemula.
- [Ramos-Campo dkk., 2024](https://pubmed.ncbi.nlm.nih.gov/38595233/) membandingkan split dan full body pada 14 studi dengan 392 peserta. Pada volume yang disetarakan, tidak terdeteksi perbedaan signifikan pada peningkatan kekuatan maupun ukuran otot.
- [Pelland dkk., 2026](https://pubmed.ncbi.nlm.nih.gov/41343037/) menemukan tambahan manfaat volume cenderung mengecil. Tampilkan set langsung dan kontribusi tidak langsung secara terpisah agar pengguna memahami estimasi.
- [StrengthLog](https://www.strengthlog.com/3-day-bodybuilding-split/) memadukan Upper, Lower, dan Full Body dalam program enam minggu. [Hevy](https://www.hevyapp.com/21-pullup-variations/) memberi contoh variasi Upper/Lower A dan B. [Boostcamp](https://www.boostcamp.app/programs/full-body-powerbuilding-split) memperlihatkan durasi program, level, peralatan, dan aturan progresi.
- [Fitbod](https://help.fitbod.me/hc/en-us/articles/35301260960663-Focus-Exercises) mempertahankan fase Focus Exercises sampai seluruh sesi dalam split selesai. Ini referensi desain untuk jadwal fleksibel, bukan bukti efektivitas klinis.

## Temuan kode lokal

Di src/lib/seed-routines.ts ada 17 template sesi. Di src/lib/training-plan.ts, splitDays mengulang template untuk mengisi satu minggu. buildPlan dan planSchedule mengikatnya ke hari tetap. Upper/Lower tiga hari selalu U-L-U jika tidak diubah. PPL lima hari selalu melewatkan Legs B. PPL + Upper/Lower enam hari kembali ke Push A pada hari keenam. Pilihan tanpa alat masih mengizinkan band serta latihan yang memerlukan palang. Di src/components/home/HomeDashboard.tsx, Log it pada sesi terlewat digunakan untuk pencatatan mundur.

## Usulan jadwal

Semua durasi adalah estimasi produk yang perlu diuji. Hari lain bebas atau istirahat.

| Hari per minggu | Program | Jadwal contoh | Durasi per sesi |
|---|---|---|---|
| 2 | Full Body A/B | Sen A, Kam B | 30–45 menit |
| 3 | Full Body A/B/C | Sen A, Rab B, Jum C | 35–50 menit |
| 3 | Upper / Lower / Full Body | Sen Upper, Rab Lower, Jum Full | 40–55 menit |
| 4 | Upper / Lower A/B | Sen Upper A, Sel Lower A, Kam Upper B, Jum Lower B | 45–60 menit |
| 5 | PPL + Upper / Lower | Sen Push, Sel Pull, Rab Legs, Jum Upper, Sab Lower | 45–60 menit |
| 6 | PPL A/B | Sen Push A, Sel Pull A, Rab Legs A, Kam Push B, Jum Pull B, Sab Legs B | 40–60 menit |

## Contoh detail tiga hari

Rancangan awal untuk diuji dengan pengguna yang sudah mengenal teknik dasar. Semua angka menunjukkan set kerja × repetisi. Pemanasan terpisah. Sesuaikan beban dengan kemampuan dan kualitas gerak.

| Senin · Upper | Rabu · Lower | Jumat · Full Body |
|---|---|---|
| Dumbbell bench press 3 × 8–12 | Squat 3 × 6–10 | Leg press 3 × 8–12 |
| Seated cable row 3 × 8–12 | Romanian deadlift 3 × 8–10 | Incline dumbbell press 3 × 8–12 |
| Lat pulldown 2 × 8–12 | Bulgarian split squat 2 × 8–10 per sisi | Seated cable row 3 × 8–12 |
| Dumbbell shoulder press 2 × 8–12 | Seated leg curl 2 × 10–15 | Hip thrust 2 × 8–12 |
| Lateral raise 2 × 12–15 | Standing calf raise 2 × 10–15 | Lat pulldown 2 × 8–12 |

Jika hanya punya 20 menit, prioritaskan gerakan utama dengan fitur durasi yang ada. Tampilkan set yang dikeluarkan sebelum mulai. Hindari menandai set tersebut selesai otomatis. Tampilkan target program secara terpisah dari hasil per set terakhir. Contoh target 8–12, hasil 12/10/8, isian awal 12/10/8. Jika semua set mencapai batas atas dengan teknik terjaga, tawarkan kenaikan terkecil sesuai alat dan minta konfirmasi.

## Prioritas pengembangan

1. P0 — Tawarkan Upper / Lower / Full Body pada tiga hari. Tampilkan PPL + Upper / Lower pada lima hari dan PPL A/B pada enam hari. Pertahankan jadwal lama sampai pengguna mengonfirmasi perubahan.
2. P0 — Pisahkan opsi tanpa alat, dumbbell saja, dan akses gym. Periksa kebutuhan bangku, palang dan band per exercise. Bila tidak ada pengganti setara, tampilkan kekurangan cakupan.
3. P1 — Sediakan mode tetap dan mode berurutan. Contoh Senin Upper selesai, Rabu Lower terlewat, Jumat tampilkan Lanjut Lower atau Tetap Full Body. Mode berurutan memindahkan Full Body ke slot berikutnya. Log it tetap khusus latihan yang benar-benar dilakukan. Hindari duplikasi reminder, pencatatan mundur otomatis, dan perubahan histori.
4. P1 — Tambahkan Upper B dan Lower B. Pertahankan beberapa gerakan utama agar progres mudah dibandingkan. Tampilkan pratinjau minggu kedua dan ringkasan set per kelompok otot.
5. P2 — Program 4–8 minggu dengan evaluasi, opsi lanjut, dan progresi yang dikonfirmasi. Jangan paksa kenaikan beban atau deload berdasarkan kalender saja.

## Validasi

Bandingkan jadwal tetap saat ini dengan versi baru selama empat minggu pada pengguna tiga hari. Baseline diambil dari jumlah sesi yang benar-benar selesai dibagi slot terencana sebelum eksperimen. Bekukan jumlah slot awal agar memindahkan sesi tidak mengubah penyebut. Ukur juga persentase pengguna yang kembali dalam tujuh hari setelah melewatkan sesi dan jumlah edit manual. Hipotesis awal adalah peningkatan penyelesaian 10 poin persentase. Hentikan uji jika ada histori berubah tanpa izin, reminder ganda, atau routine pribadi tertimpa. Gunakan data lokal atau persetujuan peserta. Tidak menambahkan telemetri secara otomatis.
