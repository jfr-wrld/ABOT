"use client";

import { useState, type InputHTMLAttributes, type Ref } from "react";

/**
 * Numeric input that keeps a text draft (so "62." can be typed) and commits a number
 * or null on each change. `value` is in display units; the caller converts.
 */
export function NumberField({
  value,
  suggestion,
  onCommit,
  min = 0,
  max,
  className = "",
  ref,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number | null;
  suggestion?: number | null;
  onCommit: (n: number | null) => void;
  min?: number;
  max?: number;
  ref?: Ref<HTMLInputElement>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value === null ? "" : String(value));
  const [seenValue, setSeenValue] = useState(value);

  // Accept outside changes (autofill from the previous set) without fighting the user's typing:
  // when the committed value differs from the one this draft produced, re-derive the draft.
  if (value !== seenValue) {
    setSeenValue(value);
    setDraft(value === null ? "" : String(value));
  }

  return (
    <input
      ref={ref}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={!editing && value === null && suggestion != null ? String(suggestion) : draft}
      onFocus={() => setEditing(true)}
      onChange={(e) => {
        const raw = e.target.value.replace(",", ".");
        if (!/^\d*\.?\d*$/.test(raw)) return;
        const n = raw === "" || raw === "." ? null : Number(raw);
        let next = n === null || Number.isNaN(n) ? null : n;
        if (next !== null && max !== undefined && next > max) next = max;
        if (next !== null && next < min) next = min;
        // Past the limit, the box shows the limit at once instead of what was typed until blur.
        setDraft(next !== null && next !== n ? String(next) : raw);
        setSeenValue(next);
        onCommit(next);
      }}
      onBlur={() => {
        setEditing(false);
        setDraft(value === null ? "" : String(value));
      }}
      // Focus: the Volt edge plus a soft Volt ring replaces the default outline.
      className={`num h-11 w-full min-w-0 rounded-ctl border border-zinc-800 bg-well px-0.5 text-center text-lg font-bold tracking-tight text-text transition-colors placeholder:font-medium placeholder:text-text-muted hover:border-zinc-700 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30 ${className}`}
      {...rest}
    />
  );
}
