import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AdminHeader, Pill } from "@/components/admin/ui";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { deleteLead, markAlertSent, setLeadStatus } from "@/app/actions/help-admin";
import { evaluate, isComplete, QUESTIONS, type Answers } from "@/lib/readiness";
import { alertOpened, leadHello, waLink } from "@/lib/wa-messages";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site";
import { fmtDate } from "@/components/Dates";

const TABS: [string, string, Prisma.LeadWhereInput][] = [
  ["new", "New", { status: "NEW" }],
  ["alert", "Waiting for the alert", { wantsAlert: true, alertSentAt: null }],
  ["all", "All", {}],
];

export default async function Leads({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const [key, , where] = TABS.find(([k]) => k === sp.tab) ?? TABS[0];
  const [list, count, s] = await Promise.all([db.lead.findMany({ where, orderBy: { createdAt: "desc" }, take: 200 }), db.lead.count({ where }), getSettings()]);
  return (
    <>
      <AdminHeader title="Contacts" sub="People who did the free check or asked for the scholarship alert. They agreed that you write to them about studying in Russia." />
      <div className="mb-4 flex flex-wrap gap-2">
        {TABS.map(([v, l]) => <Link key={v} href={`/admin/leads?tab=${v}`} className={`rounded-full px-3 py-1.5 text-sm font-medium ${key === v ? "bg-brand-600 text-white" : "bg-white ring-1 ring-line"}`}>{l}</Link>)}
      </div>
      {key === "alert" && !s.scholarshipOpen && <p className="mb-4 rounded-xl bg-sun-50 px-4 py-3 text-sm text-sun-700">The round is not marked as open. First check the official source and change the status in <Link className="font-semibold underline" href="/admin/settings">Settings</Link>. Then the alert button appears here.</p>}
      <p className="mb-3 text-sm text-muted">{count > list.length ? `Showing the newest ${list.length} of ${count}` : `${count} ${count === 1 ? "contact" : "contacts"}`}</p>
      <ul className="space-y-3">
        {list.map((l) => {
          const a = (l.answers ?? {}) as Partial<Answers>;
          const r = isComplete(a) ? evaluate(a) : null;
          return (
            <li key={l.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-ink">{l.name} <span className="font-normal text-muted">+{l.phone}</span></p>
                  <p className="text-sm text-muted">{l.country}, {fmtDate(l.createdAt)}, from {l.source ?? "direct"}</p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {r && <Pill tone="blue">{r.score}% ready</Pill>}
                  {l.wantsAlert && <Pill tone={l.alertSentAt ? "gray" : "amber"}>{l.alertSentAt ? "alert sent" : "wants alert"}</Pill>}
                  <Pill tone={l.status === "CLIENT" ? "green" : l.status === "NEW" ? "amber" : "gray"}>{l.status.toLowerCase()}</Pill>
                </div>
              </div>
              {r && (
                <details className="mt-3 text-sm"><summary className="cursor-pointer font-semibold text-brand-600">{r.routeTitle}: answers and next steps</summary>
                  <dl className="mt-3 grid gap-x-6 gap-y-1 md:grid-cols-2">{QUESTIONS.map((q) => <div key={q.id}><dt className="text-muted">{q.title}</dt><dd className="text-ink">{q.options.find((o) => o.value === a[q.id])?.label}</dd></div>)}</dl>
                  {r.steps.length > 0 && <p className="mt-3 text-ink">Missing: {r.steps.map((x) => x.title).join("; ")}.</p>}
                </details>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <a href={waLink(l.phone, leadHello({ name: l.name, score: r?.score ?? null, routeTitle: r?.routeTitle }, SITE_URL))} target="_blank" rel="noreferrer" className="btn-primary btn-sm">Write on WhatsApp</a>
                {s.scholarshipOpen && l.wantsAlert && !l.alertSentAt && (
                  <><a href={waLink(l.phone, alertOpened(l, SITE_URL))} target="_blank" rel="noreferrer" className="btn-sun btn-sm">Write the alert</a><ConfirmButton action={markAlertSent.bind(null, l.id)}>Alert sent</ConfirmButton></>
                )}
                {l.status === "NEW" && <ConfirmButton action={setLeadStatus.bind(null, l.id, "CONTACTED")}>Contacted</ConfirmButton>}
                {l.status === "CONTACTED" && <ConfirmButton action={setLeadStatus.bind(null, l.id, "CLOSED")}>Close</ConfirmButton>}
                <ConfirmButton action={deleteLead.bind(null, l.id)} confirm={`Delete ${l.name} and their answers?`}>Delete</ConfirmButton>
              </div>
            </li>
          );
        })}
      </ul>
      {!list.length && <p className="card p-8 text-center text-sm text-muted">Nobody here yet. Share the link {SITE_URL}/check?from=group-name to see which group brings people.</p>}
    </>
  );
}
