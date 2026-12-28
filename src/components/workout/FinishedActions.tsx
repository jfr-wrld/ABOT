"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Pencil, Play } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { useT } from "@/i18n";
import { historyEditPath } from "@/lib/routes";
import { useWorkoutStore } from "@/store/useWorkoutStore";

export function FinishedActions({ id }: { id: string }) {
  const t = useT();
  const router = useRouter();
  const activeId = useWorkoutStore((s) => s.active?.id);
  const resume = useWorkoutStore((s) => s.continueSession);

  return (
    <div className="flex gap-2">
      {activeId !== id && (
        <Link
          href={historyEditPath(id)}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-line bg-surface-2 text-sm font-semibold hover:bg-press"
        >
          <Pencil size={16} aria-hidden="true" /> {t("Edit workout")}
        </Link>
      )}
      {(!activeId || activeId === id) && (
        <Button className="flex-1" onClick={() => {
          if (activeId === id || resume(id)) router.push("/workout");
        }}>
          <Play size={16} aria-hidden="true" /> {t("Continue workout")}
        </Button>
      )}
    </div>
  );
}
