import "server-only";
import { db } from "./db";
import type { Prisma } from "@prisma/client";

/** Orders that wait for the team: a new request, a payment to check, or an unread message. */
export const needsAction: Prisma.HelpOrderWhereInput = {
  OR: [{ status: "REQUESTED" }, { payments: { some: { status: "PENDING" } } }, { messages: { some: { fromTeam: false, seen: false } } }],
};
const monthStart = (now = new Date()) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

export async function incomeStats() {
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const sum = (where: Prisma.HelpPaymentWhereInput) => db.helpPayment.aggregate({ where, _sum: { amountRwf: true } }).then((r) => r._sum.amountRwf ?? 0);
  const [month, total, toCheck, open, action, leads30, orders30, leadSources, paidOrders] = await Promise.all([
    sum({ status: "CONFIRMED", decidedAt: { gte: monthStart() } }),
    sum({ status: "CONFIRMED" }),
    db.helpPayment.count({ where: { status: "PENDING" } }),
    db.helpOrder.count({ where: { status: { in: ["REQUESTED", "ACCEPTED", "IN_PROGRESS", "BALANCE_DUE"] } } }),
    db.helpOrder.count({ where: needsAction }),
    db.lead.count({ where: { createdAt: { gte: since30 } } }),
    db.helpOrder.count({ where: { createdAt: { gte: since30 } } }),
    db.lead.groupBy({ by: ["source"], _count: { _all: true }, orderBy: { _count: { source: "desc" } } }),
    db.helpOrder.findMany({ where: { payments: { some: { status: "CONFIRMED" } } }, select: { source: true, createdAt: true, payments: { where: { status: "CONFIRMED" }, select: { amountRwf: true } } } }),
  ]);
  const bySource = new Map<string, { leads: number; paid: number; income: number }>();
  const row = (k: string | null) => {
    const key = k ?? "direct";
    if (!bySource.has(key)) bySource.set(key, { leads: 0, paid: 0, income: 0 });
    return bySource.get(key)!;
  };
  for (const l of leadSources) row(l.source).leads += l._count._all;
  for (const o of paidOrders) {
    const r = row(o.source);
    r.paid += 1;
    r.income += o.payments.reduce((a, p) => a + p.amountRwf, 0);
  }
  return {
    month, total, toCheck, open, action, leads30, orders30, paid30: paidOrders.filter((o) => o.createdAt >= since30).length,
    sources: [...bySource].map(([source, v]) => ({ source, ...v })).sort((a, b) => b.income - a.income || b.leads - a.leads).slice(0, 10),
  };
}
