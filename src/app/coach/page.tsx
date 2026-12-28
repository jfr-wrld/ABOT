"use client";

import { HydrationGate } from "@/components/ui/Loading";
import { useSyncStore } from "@/store/useSyncStore";
import CoachChat from "./CoachChat";

export default function CoachPage() {
  const account = useSyncStore(state => state.userId);
  return <HydrationGate><CoachChat key={account ?? "local"} /></HydrationGate>;
}
