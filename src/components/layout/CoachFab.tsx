"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ChatRound, Dumbbell } from "@/components/icons";
import { useT } from "@/i18n";
import { usePagePath } from "./usePagePath";

export function CoachMark() {
  return <span aria-hidden="true" className="relative grid size-9 place-items-center text-on-accent">
    <ChatRound size={36} variant="bold" />
    <Dumbbell size={20} variant="bold" className="absolute -translate-y-px text-accent" />
  </span>;
}

export function CoachFab() {
  const path = usePagePath();
  const t = useT();
  const [left,setLeft] = useState(false);
  const start = useRef<number | null>(null);
  const moved = useRef(false);
  if (path === "/coach") return null;
  return <div className={`coach-fab pointer-events-none fixed inset-x-0 bottom-[calc(var(--dock-h,112px)+var(--live-bar,0px)+var(--action-bar,0px)+env(safe-area-inset-bottom)+8px)] z-20 mx-auto flex max-w-[640px] px-4 ${left ? "justify-start" : "justify-end"}`}>
    <Link href="/coach" aria-label={t("Ask Coach")} title={t("Ask Coach")}
      draggable={false}
      onPointerDown={event=>{
        if (!event.isPrimary || event.button !== 0) return;
        start.current = event.clientX;
        moved.current = false;
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event=>{
        if (!event.isPrimary || start.current === null) return;
        const delta = event.clientX - start.current;
        if (Math.abs(delta) > 8) moved.current = true;
        if (moved.current) {
          const limit = Math.max(0,Math.min(window.innerWidth,640) - 88);
          event.currentTarget.style.translate = Math.max(left ? 0 : -limit,Math.min(left ? limit : 0,delta)) + "px";
        }
      }}
      onPointerUp={event=>{
        if (!event.isPrimary || start.current === null) return;
        if (moved.current) setLeft(event.clientX < window.innerWidth/2);
        event.currentTarget.style.translate = "";
        start.current = null;
      }}
      onPointerCancel={event=>{event.currentTarget.style.translate = ""; start.current = null;}}
      onClick={event=>{if (moved.current && event.detail) event.preventDefault();}}
      className="pointer-events-auto touch-none select-none grid size-14 place-items-center rounded-full bg-accent shadow-lg active:scale-95 motion-reduce:active:scale-100">
      <CoachMark />
    </Link>
  </div>;
}
