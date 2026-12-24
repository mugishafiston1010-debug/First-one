import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check, CircleCheck, CircleX, Hourglass } from "lucide-react";
import { db } from "@/lib/db";
import { formatRwf, linesOf, moneyOf, STATUS_LABEL, type OrderStatus } from "@/lib/help-rules";
import { contactsOf, getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site";
import { AutoRefresh, MessageForm, PaymentForm } from "@/components/help/OrderClient";
import { CopyButton } from "@/components/help/CopyButton";
import { Thread } from "@/components/help/Thread";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your order", robots: { index: false, follow: false }, referrer: "no-referrer", alternates: { canonical: null } };

const FLOW: OrderStatus[] = ["REQUESTED", "ACCEPTED", "IN_PROGRESS", "BALANCE_DUE", "DONE"];
const PAYMENT_LABEL = { PENDING: "We are checking it", CONFIRMED: "Received", REJECTED: "Not found", REFUNDED: "Refunded" } as const;

function nextStep(status: OrderStatus, due: number, pending: number): string {
  if (status === "REQUESTED") return "We confirm within 24 hours whether we can take your request. Please don't pay yet.";
  if (pending > 0 && due === 0) return "We are checking your payment. You see it here as soon as it is confirmed.";
  if (due > 0) return `Please send ${formatRwf(due)} and then tell us the transaction ID.`;
  if (status === "IN_PROGRESS") return "We are working on your order. Write to us below if you have a question.";
  if (status === "DONE") return "Everything is finished. Thank you for trusting us.";
  if (status === "CANCELLED") return "This order is closed.";
  return "We will write to you here.";
}

export default async function OrderPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ new?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) notFound();
  const [o, accounts, s] = await Promise.all([
    db.helpOrder.findUnique({ where: { token }, include: { package: true, payments: { orderBy: { createdAt: "asc" } }, messages: { orderBy: { createdAt: "asc" } } } }),
    db.paymentAccount.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] }),
    getSettings(),
  ]);
  if (!o) notFound();
  const m = moneyOf(o, o.payments);
  // The "balance" step only exists when the price is split.
  const flow = FLOW.filter((x) => x !== "BALANCE_DUE" || m.deposit < m.total);
  const at = flow.indexOf(o.status);
  const contacts = contactsOf(s, `Hello AfroStart, my order is ${o.ref}.`);
  const link = `${SITE_URL}/o/${o.token}`;
  return (
    <div className="container-x py-8 sm:py-12">
      <AutoRefresh />
      {sp.new && (
        <div role="status" className="mb-6 rounded-2xl border border-leaf-500/30 bg-leaf-50 p-5">
          <p className="flex items-center gap-2 font-bold text-ink"><CircleCheck className="h-5 w-5 text-leaf-600" /> Your order {o.ref} is saved</p>
          <p className="mt-1 text-sm leading-6 text-ink/80">Keep this page: it is the only way back to your order. Send the link to yourself, and don&apos;t share it with others.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton value={link} label="Copy my link" />
            <a className="btn-ghost btn-sm" href={`https://wa.me/?text=${encodeURIComponent(`My AfroStart order ${o.ref}: ${link}`)}`} target="_blank" rel="noreferrer">Send it to my WhatsApp</a>
          </div>
        </div>
      )}
      <p className="text-sm text-muted">Order {o.ref}</p>
      <h1 className="mt-1 font-display text-3xl font-extrabold text-ink sm:text-4xl">{o.packageName}</h1>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <section className="card p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-extrabold text-ink">
              {o.status === "CANCELLED" ? <CircleX className="h-5 w-5 text-red-600" /> : o.status === "DONE" ? <CircleCheck className="h-5 w-5 text-leaf-600" /> : <Hourglass className="h-5 w-5 text-sun-600" />}
              {STATUS_LABEL[o.status]}
            </h2>
            <p className="mt-2 leading-7 text-ink/80">{nextStep(o.status, m.dueNow, m.pending)}</p>
            {o.status === "CANCELLED" && o.cancelReason && <p className="mt-2 text-sm text-muted">Reason: {o.cancelReason}</p>}
            {o.status !== "CANCELLED" && (
              <ol className="mt-6 grid gap-3 sm:auto-cols-fr sm:grid-flow-col">
                {flow.map((x, i) => (
                  <li key={x} aria-current={i === at ? "step" : undefined} className={`flex items-center gap-2 border-l-4 py-1 pl-3 text-sm sm:border-l-0 sm:border-t-4 sm:pl-0 sm:pt-2 ${i <= at ? "border-brand-600 font-semibold text-ink" : "border-line text-muted"}`}>
                    {i < at && <Check className="h-4 w-4 shrink-0 text-leaf-600" aria-label="done" />}{STATUS_LABEL[x]}
                  </li>
                ))}
              </ol>
            )}
          </section>

          {m.dueNow > 0 && (
            <section className="card p-6" aria-labelledby="pay">
              <h2 id="pay" className="font-display text-xl font-extrabold text-ink">Pay {formatRwf(m.dueNow)}</h2>
              {accounts.length ? (
                <div className="mt-4 grid gap-6 md:grid-cols-2">
                  <div className="space-y-4">
                    {accounts.map((a) => (
                      <div key={a.id} className="rounded-xl border border-line p-4">
                        <p className="font-bold text-ink">{a.label}</p>
                        <p className="mt-1 break-all font-display text-xl font-extrabold text-ink">{a.number}</p>
                        <p className="text-sm text-muted">Name: {a.holderName}</p>
                        {a.instructions && <p className="mt-2 whitespace-pre-line text-sm leading-6 text-ink/80">{a.instructions}</p>}
                        <div className="mt-3"><CopyButton value={a.number} label="Copy number" /></div>
                      </div>
                    ))}
                    <p className="text-sm leading-6 text-muted">Check the name before you send. If you can write a reason, write <strong className="text-ink">{o.ref}</strong>.</p>
                  </div>
                  <PaymentForm key={o.payments.length} token={o.token} due={m.dueNow} methods={accounts.map((a) => a.label)} />
                </div>
              ) : <p className="mt-2 text-sm text-muted">We will write the payment details in the messages below.</p>}
            </section>
          )}

          <section className="card p-6">
            <h2 className="mb-4 font-display text-xl font-extrabold text-ink">Messages</h2>
            <Thread messages={o.messages} mine="customer" other="AfroStart" />
            <MessageForm token={o.token} />
          </section>
        </div>

        <aside className="space-y-6">
          <section className="card p-6">
            <h2 className="font-bold text-ink">Money</h2>
            <dl className="mt-3 divide-y divide-line text-sm">
              <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted">Price</dt><dd className="font-semibold text-ink">{formatRwf(o.priceRwf)}</dd></div>
              {o.discountRwf > 0 && <div className="flex justify-between gap-4 py-2.5"><dt className="text-muted">Discount{o.discountNote ? ` (${o.discountNote})` : ""}</dt><dd className="font-semibold text-leaf-700">−{formatRwf(o.discountRwf)}</dd></div>}
              {o.payments.map((p) => (
                <div key={p.id} className="flex justify-between gap-4 py-2.5"><dt className="min-w-0 text-muted"><span className="block">{PAYMENT_LABEL[p.status]}</span><span className="block break-all text-xs">{p.method}, {p.txnId}</span></dt><dd className="shrink-0 font-semibold text-ink">{formatRwf(p.amountRwf)}</dd></div>
              ))}
              <div className="flex justify-between gap-4 py-2.5"><dt className="font-semibold text-ink">Still to pay</dt><dd className="font-bold text-ink">{formatRwf(o.status === "CANCELLED" ? 0 : m.remaining)}</dd></div>
            </dl>
          </section>
          <section className="card p-6">
            <h2 className="font-bold text-ink">What you get</h2>
            <ul className="mt-3 space-y-2 text-sm leading-6 text-ink">{linesOf(o.package.includes).map((x) => <li key={x} className="flex gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-leaf-600" aria-hidden /> {x}</li>)}</ul>
            <p className="mt-4 text-sm text-muted">{o.package.turnaround}</p>
            <p className="mt-4 text-sm"><Link href="/terms" className="font-semibold text-brand-600 underline">Terms and refunds</Link></p>
          </section>
          {contacts.length > 0 && <div className="flex flex-wrap gap-2">{contacts.map((c) => <a key={c.kind} href={c.href} target="_blank" rel="noreferrer" className="btn-ghost btn-sm">{c.label}</a>)}</div>}
        </aside>
      </div>
    </div>
  );
}
