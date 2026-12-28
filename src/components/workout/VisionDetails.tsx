import { useT } from "@/i18n";
import { changes, duration, type VisionResult } from "@/lib/vision/analysis";

export function VisionDetails({ result, review = false }: { result: VisionResult; review?: boolean }) {
  const t = useT();
  const rows = result.reps;
  if (!rows?.length) return null;
  const { variation, slower, shorter } = changes(rows);
  const fmt = new Intl.NumberFormat(t.locale, { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const seconds = (ms: number) => fmt.format(ms / 1000);
  const stats = rows.length > 1 && <div className="text-xs text-text-muted">
    <figure className="mb-2">
      <figcaption className="flex justify-between">
        <span>{t("Range (°)")}</span>
        <span className="num">{rows[0].range}° → {rows[rows.length - 1].range}°</span>
      </figcaption>
      <svg aria-hidden="true" viewBox={`0 0 ${rows.length * 10} 180`} preserveAspectRatio="none"
        className="mt-1 h-10 w-full border-b border-line text-accent-text">
        {rows.map((r,i) => <rect key={i} x={10*i+1} width={8} y={180-r.range} height={r.range} fill="currentColor" />)}
      </svg>
    </figure>
    <p>{t("Range variation")} {result.spread}° · {t("Time variation")} {seconds(variation)} s</p>
    {(slower > 0 || shorter > 0) && <p className="mt-2 font-semibold text-text">
      {t("Last two vs first two")} · {[slower ? t("{n}% longer", { n: slower }) : "",
        shorter ? t("{n}% less range", { n: shorter }) : ""].filter(Boolean).join(" · ")}
    </p>}
  </div>;
  return <>
    {review && stats}
    <details className="border-t border-line text-sm">
      <summary className="min-h-11 cursor-pointer py-3 font-semibold text-accent-text">{t("Rep details")}</summary>
      {!review && stats}
      <div className="max-h-52 overflow-auto">
        <table className="num w-full text-right text-xs">
          <thead className="sticky top-0 bg-surface"><tr>
            <th scope="col" aria-label={t("Rep number")}>#</th>
            <th scope="col" className="py-2">{t("Range (°)")}</th>
            <th scope="col">{t("Out (s)")}</th>
            <th scope="col">{t("Back (s)")}</th>
            <th scope="col">{t("Total (s)")}</th>
          </tr></thead>
          <tbody>{rows.map((r,i) => <tr key={i} className="border-t border-line">
            <th scope="row" className="py-2">{i+1}</th>
            <td>{r.range}°</td>
            <td>{seconds(r.outMs)}</td><td>{seconds(r.backMs)}</td>
            <td className="font-semibold">{seconds(duration(r))}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p className="my-2 text-xs text-text-muted">{t("Out is the time to peak movement. Back is the return.")}</p>
    </details>
  </>;
}
