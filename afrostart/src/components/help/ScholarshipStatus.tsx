import { BellRing, CalendarClock } from "lucide-react";
import { fmtDate } from "@/components/Dates";
import type { Settings } from "@/lib/settings";

export function ScholarshipStatus({ s, children }: { s: Settings; children?: React.ReactNode }) {
  const Icon = s.scholarshipOpen ? BellRing : CalendarClock;
  return (
    <div className={`rounded-2xl border p-5 sm:p-6 ${s.scholarshipOpen ? "border-leaf-500/30 bg-leaf-50" : "border-sun-300/60 bg-sun-50"}`}>
      <p className="flex items-center gap-2 font-display text-lg font-extrabold text-ink"><Icon className="h-5 w-5 shrink-0" /> Government scholarship: {s.scholarshipOpen ? "open now" : "not confirmed open"}</p>
      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink/80">{s.scholarshipText}</p>
      <p className="mt-2 text-xs text-muted">{s.scholarshipCheckedAt ? `Last checked by us on the official source: ${fmtDate(s.scholarshipCheckedAt)}` : "Not yet checked by us on the official source."}</p>
      {children && <div className="mt-4">{children}</div>}
    </div>
  );
}
