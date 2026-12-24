import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminHeader, Panel, Pill } from "@/components/admin/ui";
import { AdminForm, TextArea, TextField } from "@/components/admin/Form";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { CopyButton } from "@/components/help/CopyButton";
import { Thread } from "@/components/help/Thread";
import { decidePayment, eraseOrderPerson, markMessagesSeen, moveOrder, replyToCustomer, saveDiscount, saveOrderNote } from "@/app/actions/help-admin";
import { blockReason, canMove, formatRwf, moneyOf, STATUS_LABEL, type OrderStatus } from "@/lib/help-rules";
import { askPayment, orderLink, thanksDone, waLink } from "@/lib/wa-messages";
import { SITE_URL } from "@/lib/site";
import { fmtDate } from "@/components/Dates";

const STEP: Partial<Record<OrderStatus, string>> = {
  ACCEPTED: "Accept: we can do this",
  IN_PROGRESS: "Start work",
  BALANCE_DUE: "Agreed work is done: ask for the balance",
  DONE: "Mark as done",
};

export default async function OrderAdmin({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireAdmin();
  const { id } = await params;
  const o = await db.helpOrder.findUnique({ where: { id }, include: { payments: { orderBy: { createdAt: "asc" } }, messages: { orderBy: { createdAt: "asc" } } } });
  if (!o) notFound();
  const m = moneyOf(o, o.payments);
  const closed = o.status === "DONE" || o.status === "CANCELLED";
  const link = `${SITE_URL}/o/${o.token}`;
  const unread = o.messages.some((x) => !x.fromTeam && !x.seen);
  const wa = o.phone
    ? [
        ["Send private link", waLink(o.phone, orderLink(o, link))],
        ...(m.dueNow > 0 ? [["Ask for payment", waLink(o.phone, askPayment(o, m.dueNow, link))]] : []),
        ...(o.status === "DONE" ? [["Say thank you", waLink(o.phone, thanksDone(o, SITE_URL))]] : []),
      ]
    : [];
  return (
    <>
      <p className="mb-2 text-sm"><Link href="/admin/orders" className="font-semibold text-brand-600">← Orders</Link></p>
      <AdminHeader title={`${o.ref}: ${o.packageName}`} sub={`${o.customerName}, ${o.country}. Received ${fmtDate(o.createdAt)}.`} action={<Pill tone={o.status === "DONE" ? "green" : o.status === "CANCELLED" ? "gray" : "blue"}>{STATUS_LABEL[o.status]}</Pill>} />
      <div className="grid items-start gap-6 xl:grid-cols-[1.3fr_1fr]">
        <div className="space-y-6">
          {o.payments.some((p) => p.status === "PENDING") && (
            <Panel title="Payment to check">
              <p className="mb-4 rounded-lg bg-sun-50 px-3 py-2 text-sm text-sun-700">Open your own mobile money or bank history first. Confirm only if you see this exact amount and transaction ID there. A screenshot is not proof.</p>
              <div className="space-y-6">
                {o.payments.filter((p) => p.status === "PENDING").map((p) => (
                  <div key={p.id} className="rounded-xl border border-line p-4">
                    <p className="font-display text-xl font-extrabold text-ink">{formatRwf(p.amountRwf)}</p>
                    <p className="text-sm text-muted">{p.method}, ID <strong className="text-ink">{p.txnId}</strong>, sent {fmtDate(p.createdAt)}</p>
                    {p.amountRwf < m.deposit - m.confirmed && <p className="mt-1 text-sm text-sun-700">Less than the first payment ({formatRwf(m.deposit)}).</p>}
                    <div className="mt-4 grid gap-4 sm:grid-cols-2">
                      <AdminForm action={decidePayment.bind(null, p.id, "CONFIRMED")} submitLabel="I see the money: confirm" idPrefix={`c${p.id}`}>{null}</AdminForm>
                      <AdminForm action={decidePayment.bind(null, p.id, "REJECTED")} submitLabel="Not found" submitClass="btn-ghost" idPrefix={`r${p.id}`}><TextField name="note" label="Reason for the customer" maxLength={300} /></AdminForm>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          )}
          {!closed && (
            <Panel title="Next step">
              <div className="space-y-5">
                {(Object.keys(STEP) as OrderStatus[]).filter((to) => canMove(o.status, to)).map((to) => {
                  const why = blockReason(to, o.status, m);
                  if (to === "BALANCE_DUE" && m.remaining === 0) return null;
                  return why ? <p key={to} className="text-sm text-muted"><strong className="text-ink">{STEP[to]}:</strong> {why}</p>
                    : <AdminForm key={to} action={moveOrder.bind(null, o.id, to)} submitLabel={STEP[to]} idPrefix={to}>{null}</AdminForm>;
                })}
              </div>
              <details className="mt-5 border-t border-line pt-4">
                <summary className="cursor-pointer text-sm font-semibold text-red-700">Cancel this order</summary>
                <AdminForm action={moveOrder.bind(null, o.id, "CANCELLED")} submitLabel="Cancel order" submitClass="btn-danger" idPrefix="cancel" className="mt-4"><TextField name="reason" label="Reason for the customer" required maxLength={300} /></AdminForm>
                {m.confirmed > 0 && <p className="mt-3 text-sm text-sun-700">The customer paid {formatRwf(m.confirmed)}. Follow the refund rules, send the money back, then mark the payment as refunded.</p>}
              </details>
            </Panel>
          )}
          <Panel title="Messages">
            <Thread messages={o.messages} mine="team" other={o.customerName} />
            {unread && <div className="mt-3"><ConfirmButton action={markMessagesSeen.bind(null, o.id)}>Mark as read</ConfirmButton></div>}
            <AdminForm action={replyToCustomer.bind(null, o.id)} submitLabel="Send" resetOnSuccess idPrefix="msg" className="mt-5"><TextArea name="body" label="Reply on the private page" rows={3} /></AdminForm>
          </Panel>
        </div>
        <div className="space-y-6">
          <Panel title="Customer">
            {o.message && <p className="mb-4 whitespace-pre-line break-words rounded-lg bg-canvas p-3 text-sm text-ink">{o.message}</p>}
            <dl className="space-y-2 text-sm">
              {o.phone && <div className="flex justify-between gap-3"><dt className="text-muted">Phone</dt><dd className="font-semibold text-ink">+{o.phone}</dd></div>}
              {o.email && <div className="flex justify-between gap-3"><dt className="text-muted">Email</dt><dd className="break-all font-semibold text-ink">{o.email}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-muted">Came from</dt><dd className="text-ink">{o.source ?? "direct"}</dd></div>
            </dl>
            {o.phone && (
              <div className="mt-4 flex flex-wrap gap-2">
                {wa.map(([l, h]) => <a key={l} href={h} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">WhatsApp: {l}</a>)}
                <CopyButton value={link} label="Copy private link" />
              </div>
            )}
          </Panel>
          <Panel title="Money">
            <dl className="space-y-2 text-sm">
              {[["Price", formatRwf(m.total)], ["First payment", formatRwf(m.deposit)], ["Received", formatRwf(m.confirmed)], ["Still to pay", formatRwf(o.status === "CANCELLED" ? 0 : m.remaining)]].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="font-semibold text-ink">{v}</dd></div>)}
            </dl>
            {o.payments.filter((p) => p.status !== "PENDING").map((p) => (
              <div key={p.id} className="mt-3 border-t border-line pt-3 text-sm">
                <p className="flex justify-between gap-2"><span className="break-all">{p.method}, {p.txnId}</span><Pill tone={p.status === "CONFIRMED" ? "green" : p.status === "REFUNDED" ? "amber" : "gray"}>{p.status.toLowerCase()} {formatRwf(p.amountRwf)}</Pill></p>
                {p.note && <p className="text-xs text-muted">{p.note}</p>}
                {p.status === "CONFIRMED" && me.role === "OWNER" && (
                  <details className="mt-1"><summary className="cursor-pointer text-xs font-semibold text-muted">I sent this money back</summary>
                    <AdminForm action={decidePayment.bind(null, p.id, "REFUNDED")} submitLabel="Mark as refunded" submitClass="btn-ghost btn-sm" idPrefix={`b${p.id}`} className="mt-3"><TextField name="note" label="Refund transaction ID" maxLength={300} /></AdminForm>
                  </details>
                )}
              </div>
            ))}
            {!closed && me.role === "OWNER" && (
              <details className="mt-4 border-t border-line pt-4"><summary className="cursor-pointer text-sm font-semibold text-brand-600">Give a discount</summary>
                <AdminForm action={saveDiscount.bind(null, o.id)} submitLabel="Save discount" idPrefix="d" className="mt-4">
                  <TextField name="discountRwf" label="Discount in RWF" type="number" defaultValue={o.discountRwf} />
                  <TextField name="discountNote" label="Reason the customer sees" defaultValue={o.discountNote} maxLength={200} />
                </AdminForm>
              </details>
            )}
          </Panel>
          <Panel title="Private note">
            <AdminForm action={saveOrderNote.bind(null, o.id)} submitLabel="Save note" submitClass="btn-ghost" idPrefix="n"><TextArea name="adminNote" label="Only the team sees this" defaultValue={o.adminNote} rows={3} /></AdminForm>
          </Panel>
          {closed && me.role === "OWNER" && o.phone && (
            <ConfirmButton action={eraseOrderPerson.bind(null, o.id)} className="btn-danger btn-sm" confirm="Delete the name, phone, email and messages of this customer? Amounts stay for your accounts. This can't be undone.">Delete personal details</ConfirmButton>
          )}
        </div>
      </div>
    </>
  );
}
