import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AdminHeader, Pill, Table } from "@/components/admin/ui";
import { fmtDate } from "@/components/Dates";
import { formatRwf, moneyOf, STATUS_LABEL } from "@/lib/help-rules";
import { needsAction } from "@/lib/help-queries";

const TABS: [string, string, Prisma.HelpOrderWhereInput][] = [
  ["action", "Needs action", needsAction],
  ["open", "Open", { status: { in: ["REQUESTED", "ACCEPTED", "IN_PROGRESS", "BALANCE_DUE"] } }],
  ["closed", "Closed", { status: { in: ["DONE", "CANCELLED"] } }],
];

export default async function Orders({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  const [key, , where] = TABS.find(([k]) => k === sp.tab) ?? TABS[0];
  const list = await db.helpOrder.findMany({ where, orderBy: { createdAt: key === "action" ? "asc" : "desc" }, take: 200, include: { payments: true, _count: { select: { messages: { where: { fromTeam: false, seen: false } } } } } });
  return (
    <>
      <AdminHeader title="Orders" sub="New requests, payments to check and unread messages come first." />
      <div className="mb-4 flex gap-2">
        {TABS.map(([v, l]) => <Link key={v} href={`/admin/orders?tab=${v}`} className={`rounded-full px-3 py-1.5 text-sm font-medium ${key === v ? "bg-brand-600 text-white" : "bg-white ring-1 ring-line"}`}>{l}</Link>)}
      </div>
      <Table head={["Order", "Customer", "Received", "Price", "Paid", "Status"]} empty={!list.length}>
        {list.map((o) => {
          const m = moneyOf(o, o.payments);
          return (
            <tr key={o.id} className="hover:bg-canvas">
              <td className="px-4 py-3"><Link href={`/admin/orders/${o.id}`} className="font-semibold text-ink hover:text-brand-600">{o.packageName}<span className="block text-xs font-normal text-muted">{o.ref}</span></Link></td>
              <td className="px-4 py-3 text-muted">{o.customerName}<span className="block text-xs">{o.country}</span></td>
              <td className="px-4 py-3 text-muted">{fmtDate(o.createdAt)}</td>
              <td className="px-4 py-3 text-ink">{formatRwf(m.total)}</td>
              <td className="px-4 py-3 text-ink">{formatRwf(m.confirmed)}</td>
              <td className="px-4 py-3"><span className="flex flex-wrap gap-1">
                <Pill tone={o.status === "DONE" ? "green" : o.status === "CANCELLED" ? "gray" : o.status === "REQUESTED" ? "amber" : "blue"}>{STATUS_LABEL[o.status]}</Pill>
                {m.pending > 0 && <Pill tone="amber">Check payment</Pill>}
                {o._count.messages > 0 && <Pill tone="amber">{o._count.messages} unread</Pill>}
              </span></td>
            </tr>
          );
        })}
      </Table>
    </>
  );
}
