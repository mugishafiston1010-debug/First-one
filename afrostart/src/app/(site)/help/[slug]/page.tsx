import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { Breadcrumbs } from "@/components/Section";
import { OrderForm } from "@/components/help/OrderForm";
import { db } from "@/lib/db";
import { depositOf, formatRwf, linesOf } from "@/lib/help-rules";
import { ordersOpen } from "@/lib/settings";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };

const find = (slug: string) => db.helpPackage.findFirst({ where: { slug, active: true } });

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug } = await params;
  const p = await find(slug);
  return p ? { title: p.name, description: p.summary, alternates: { canonical: `/help/${p.slug}` } } : {};
}

export default async function PackagePage({ params }: P) {
  const { slug } = await params;
  const [p, open] = await Promise.all([find(slug), ordersOpen()]);
  if (!p) notFound();
  const first = depositOf(p.priceRwf, p.depositPct);
  return (
    <div className="container-x py-10 sm:py-14">
      <Breadcrumbs items={[{ href: "/help", label: "Personal help" }, { label: p.name }]} />
      <div className="grid items-start gap-8 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h1 className="font-display text-3xl font-extrabold text-ink sm:text-4xl">{p.name}</h1>
          <p className="mt-3 text-muted">{p.summary}</p>
          <dl className="mt-6 divide-y divide-line border-y border-line text-sm">
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Price</dt><dd className="font-bold text-ink">{formatRwf(p.priceRwf)}</dd></div>
            {first < p.priceRwf && <div className="flex justify-between gap-4 py-3"><dt className="text-muted">First payment</dt><dd className="font-bold text-ink">{formatRwf(first)}</dd></div>}
            {first < p.priceRwf && <div className="flex justify-between gap-4 py-3"><dt className="text-muted">When the agreed work is done</dt><dd className="font-bold text-ink">{formatRwf(p.priceRwf - first)}</dd></div>}
            <div className="flex justify-between gap-4 py-3"><dt className="text-muted">Time</dt><dd className="text-right font-medium text-ink">{p.turnaround}</dd></div>
          </dl>
          <ul className="mt-6 hidden space-y-2.5 text-sm leading-6 text-ink sm:block">{linesOf(p.includes).map((x) => <li key={x} className="flex gap-2.5"><Check className="mt-1 h-4 w-4 shrink-0 text-leaf-600" aria-hidden /> {x}</li>)}</ul>
        </div>
        {open ? <OrderForm slug={p.slug} instant={p.instant} /> : (
          <div className="card p-6"><p className="font-bold text-ink">Orders are closed right now.</p><p className="mt-2 text-sm text-muted">Leave your number and we will write to you when they open.</p><Link href="/alert" className="btn-primary mt-4">Leave my number</Link></div>
        )}
      </div>
    </div>
  );
}
