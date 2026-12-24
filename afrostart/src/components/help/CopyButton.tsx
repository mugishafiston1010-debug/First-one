"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function CopyButton({ value, label, className = "btn-ghost btn-sm" }: { value: string; label: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={className} onClick={async () => {
      try { await navigator.clipboard.writeText(value); } catch { window.prompt("Copy:", value); return; }
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    }}>
      {done ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} <span aria-live="polite">{done ? "Copied" : label}</span>
    </button>
  );
}
