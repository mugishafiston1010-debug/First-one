import Link from "next/link";
import { ArrowRight, Award, BookOpen, Inbox, Map, Store, Mail } from "lucide-react";
import { db } from "@/lib/db";
import { incomeStats } from "@/lib/help-queries";
import { formatRwf } from "@/lib/help-rules";
import { openWhere } from "@/lib/opportunity-status";
import { AdminHeader, Panel, Pill } from "@/components/admin/ui";
import { fmtDate } from "@/components/Dates";
import { businessCategoryLabel } from "@/lib/labels";

export default async function AdminHome() {
  const now = new Date();
  const income = await incomeStats();
  const [guides, guideDrafts, cities, businesses, bizUnpublished, pending, opps, expiredOpen, subscribers, recent, audit, unverifiedGuides] = await Promise.all([
    db.guide.count({ where: { published: true } }),
    db.guide.count({ where: { published: false } }),
    db.city.count({ where: { published: true } }),
    db.business.count({ where: { published: true } }),
    db.business.count({ where: { published: false } }),
    db.businessSubmission.count({ where: { status: "PENDING" } }),
    db.opportunity.count({ where: openWhere(now) }),
    db.opportunity.count({ where: { status: "OPEN", deadline: { lt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) } } }),
    db.subscriber.count(),
    db.businessSubmission.findMany({ orderBy: { createdAt: "desc" }, take: 6, include: { city: { select: { name: true } } } }),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { admin: { select: { name: true } } } }),
    db.guide.count({ where: { published: true, lastVerifiedAt: null } }),
  ]);

  const stats = [
    { label: "Published guides", value: guides, sub: `${guideDrafts} drafts`, href: "/admin/guides", Icon: BookOpen },
    { label: "City pages", value: cities, sub: "published", href: "/admin/cities", Icon: Map },
    { label: "Business listings", value: businesses, sub: `${bizUnpublished} not published`, href: "/admin/businesses", Icon: Store },
    { label: "Pending submissions", value: pending, sub: "awaiting review", href: "/admin/submissions", Icon: Inbox, hot: pending > 0 },
    { label: "Open opportunities", value: opps, sub: `${expiredOpen} expired automatically`, href: "/admin/opportunities", Icon: Award },
    { label: "Subscribers", value: subscribers, sub: "newsletter", href: "/admin/subscribers", Icon: Mail },
  ];

  return (
    <>
      <AdminHeader title="Overview" sub="Income first, then everything published on AfroStart Russia." />
      <section className="card mb-6 p-5 sm:p-6" aria-labelledby="income">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 id="income" className="text-sm text-muted">Received this month</h2>
            <p className="font-display text-4xl font-extrabold text-ink">{formatRwf(income.month)}</p>
            <p className="mt-1 text-sm text-muted">{formatRwf(income.total)} in total. Only confirmed payments, refunds taken off.</p>
          </div>
          <Link href="/admin/orders" className={income.action ? "btn-sun" : "btn-ghost"}>{income.action ? `${income.action} ${income.action === 1 ? "order needs" : "orders need"} you` : "All orders"} <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5 text-sm md:grid-cols-5">
          {([["Payments to check", income.toCheck], ["Open orders", income.open], ["New contacts, 30 days", income.leads30], ["New orders, 30 days", income.orders30], ["Of these, paid", income.paid30]] as const).map(([k, v]) => <div key={k}><dt className="text-muted">{k}</dt><dd className="font-display text-2xl font-extrabold text-ink">{v}</dd></div>)}
        </dl>
        {income.sources.length > 0 && (
          <div className="mt-5 overflow-x-auto border-t border-line pt-4">
            <table className="w-full text-left text-sm">
              <thead className="text-muted"><tr><th className="py-1 font-medium">Where people come from</th><th className="py-1 text-right font-medium">Contacts</th><th className="py-1 text-right font-medium">Paid orders</th><th className="py-1 text-right font-medium">Income</th></tr></thead>
              <tbody>{income.sources.map((r) => <tr key={r.source} className="border-t border-line"><td className="py-2 font-medium text-ink">{r.source}</td><td className="py-2 text-right">{r.leads}</td><td className="py-2 text-right">{r.paid}</td><td className="py-2 text-right">{formatRwf(r.income)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className={`card card-hover flex items-center gap-4 p-5 ${s.hot ? "ring-2 ring-sun-300" : ""}`}>
            <span className={`flex h-12 w-12 items-center justify-center rounded-xl ${s.hot ? "bg-sun-100 text-sun-700" : "bg-brand-50 text-brand-600"}`}><s.Icon className="h-6 w-6" /></span>
            <span>
              <span className="block text-sm text-muted">{s.label}</span>
              <span className="block font-display text-3xl font-extrabold text-ink">{s.value}</span>
              <span className="block text-xs text-muted">{s.sub}</span>
            </span>
          </Link>
        ))}
      </div>

      {unverifiedGuides > 0 && (
        <p className="mt-6 rounded-xl bg-sun-50 px-4 py-3 text-sm text-sun-700 ring-1 ring-sun-100">
          {unverifiedGuides} published {unverifiedGuides === 1 ? "guide has" : "guides have"} no “last verified” date. Readers see “Not yet verified”. <Link href="/admin/guides?filter=unverified" className="font-semibold underline">Review them</Link>.
        </p>
      )}

      <div className="mt-8 grid gap-6 xl:grid-cols-2">
        <Panel title="Recent submissions">
          {recent.length ? (
            <ul className="divide-y divide-line">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/submissions/${s.id}`} className="flex items-center justify-between gap-3 py-3 hover:text-brand-700">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-ink">{s.name}</span>
                      <span className="block text-xs text-muted">{businessCategoryLabel(s.category)} · {s.city?.name ?? s.cityOther} · {fmtDate(s.createdAt)}</span>
                    </span>
                    <Pill tone={s.status === "PENDING" ? "amber" : s.status === "APPROVED" ? "green" : "gray"}>{s.status.toLowerCase()}</Pill>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No submissions yet.</p>}
          <Link href="/admin/submissions" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600">All submissions <ArrowRight className="h-4 w-4" /></Link>
        </Panel>
        <Panel title="Recent activity">
          {audit.length ? (
            <ul className="space-y-2.5 text-sm">
              {audit.map((a) => (
                <li key={a.id} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate"><strong className="text-ink">{a.admin?.name ?? "—"}</strong> <span className="text-muted">{a.action} {a.entity}{a.detail ? `: ${a.detail}` : ""}</span></span>
                  <span className="shrink-0 text-xs text-muted">{a.createdAt.toISOString().slice(0, 16).replace("T", " ")}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">No activity yet.</p>}
        </Panel>
      </div>
    </>
  );
}
