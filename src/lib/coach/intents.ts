// Multinomial naive Bayes with equal class priors. The training set is bundled;
// conversation text never updates the model.
const examples = {
  week: ["this week weekly report training days weekly goal", "minggu ini mingguan pekan ini berapa hari", "target minggu ini", "weekly volume this week"],
  latest: ["last workout latest session recap", "last time how many sets did i do", "sesi terakhir ringkasan latihan terakhir", "kemarin berapa set terakhir beban sebelumnya"],
  compare: ["compare progress stronger how am i progressing compare sessions", "progress change improvement volume trend", "bandingkan progres perkembangan meningkat stagnan", "kemajuan progresku bandingkan dua sesi volume perbandingan"],
  vision: ["vision tempo form range motion rom technique", "hasil vision gerakan tempo rentang konsistensi repetisi melambat", "analisis vision postur kecepatan durasi repetisi", "how was my form vision feedback"],
  next: ["next target weight recommendation next workout how much should i lift", "increase weight add reps next time", "target berikutnya naik beban tambah repetisi saran rekomendasi", "harus naik berapa kilo selanjutnya latihan berikutnya"],
};
export type Intent = keyof typeof examples;
export const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const tokens = (s: string) => normalize(s).split(" ").filter(w => w.length > 2);
const vocabulary = new Set<string>();
const classes = (Object.keys(examples) as Intent[]).map(intent => {
  const counts = new Map<string, number>();
  const words = examples[intent].flatMap(tokens);
  for (const w of words) {
    vocabulary.add(w);
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return { intent, counts, total: words.length };
});

export function classify(text: string): Intent | undefined {
  const words = tokens(text).filter(w => vocabulary.has(w));
  if (!words.length) return;
  const scores = classes.map(({intent, counts, total}) => ({
    intent, score: words.reduce((v,w) => v + Math.log(((counts.get(w) ?? 0) + 0.2) / (total + vocabulary.size * 0.2)), 0),
  })).sort((a,b) => b.score - a.score);
  return scores[0].score - scores[1].score > 0.35 ? scores[0].intent : undefined;
}
