import type { Metadata } from "next";
import Link from "next/link";
import { Check, Clock, HandCoins, IdCard, UserCheck, X } from "lucide-react";
import { PageHeader } from "@/components/Section";
import { db } from "@/lib/db";
import { depositOf, formatRwf, linesOf } from "@/lib/help-rules";
import { contactsOf, getSettings, ordersOpen } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Personal help with studying in Russia: services and prices",
  description: "Personal help with your documents and application. Fixed prices in RWF, no hidden fees, and an honest list of what we can't promise.",
  alternates: { canonical: "/help" },
};

const FAQ = [
  ["Can I do all of this for free?", "Yes. Applying for the government scholarship is free, and you can apply to universities yourself. Our guides and the document check are free too. You pay us only for our time, if you want someone beside you."],
  ["Can you guarantee admission, a scholarship or a visa?", "No. The university, the scholarship commission and the embassy decide. Don't pay anyone who promises you a result."],
  ["Do you need my passport?", "No. Never send us your passport or a photo of it. On the video call you show your certificates to the camera, and for the passport you only read us the expiry date and the spelling of your name."],
  ["Who owns my application?", "You do. You apply in your own name, with your own email and password. We never apply behind your back."],
  ["When do I get my money back?", "You get everything back if we have not started, or if we don't deliver what is written in the package. The full rules are in our terms."],
  ["Do universities pay you?", "If a university or company ever pays us for recommending it, we will tell you before you choose."],
];

export default async function HelpPage() {
  const [open, packages, s] = await Promise.all([ordersOpen(), db.helpPackage.findMany({ where: { active: true }, orderBy: [{ sortOrder: "asc" }, { priceRwf: "asc" }] }), getSettings()]);
  const contacts = contactsOf(s, "Hello AfroStart, I have a question about your help for studying in Russia.");
  return (
    <>
      <PageHeader title="Personal help, at a fixed price" sub="The information on AfroStart is free. If you want someone who already studies in Russia to go through it with you, these are the prices.">
        <Link href="/check" className="btn-sun">Start with the free check</Link>
      </PageHeader>

      <section className="container-x py-12" aria-label="Services and prices">
        {!open && <p className="mb-6 rounded-xl bg-sun-50 px-4 py-3 text-sm font-medium text-sun-700">Orders are closed right now. <Link href="/alert" className="underline">Leave your number</Link> and we will write to you when they open.</p>}
        <div className={`grid items-stretch gap-6 md:grid-cols-2 ${packages.length === 2 ? "" : "lg:grid-cols-3"}`}>
          {packages.map((p) => {
            const first = depositOf(p.priceRwf, p.depositPct);
            return (
              <article key={p.id} className="card flex flex-col p-6">
                <h2 className="font-display text-xl font-extrabold text-ink">{p.name}</h2>
                <p className="mt-2 text-sm leading-6 text-muted">{p.summary}</p>
                <p className="mt-5 font-display text-3xl font-extrabold text-ink">{formatRwf(p.priceRwf)}</p>
                <p className="mt-1 text-sm text-muted">{first < p.priceRwf ? `${formatRwf(first)} to start, ${formatRwf(p.priceRwf - first)} when the agreed work is done` : "One payment"}</p>
                <p className="mt-3 flex items-start gap-2 text-sm text-ink"><Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" /> {p.turnaround}</p>
                <ul className="mt-5 space-y-2.5 border-t border-line pt-5 text-sm leading-6 text-ink">
                  {linesOf(p.includes).map((x) => <li key={x} className="flex gap-2.5"><Check className="mt-1 h-4 w-4 shrink-0 text-leaf-600" aria-hidden /> {x}</li>)}
                </ul>
                <p className="mt-5 text-sm font-semibold text-ink">Not included</p>
                <ul className="mt-2 space-y-2 text-sm leading-6 text-muted">
                  {linesOf(p.excludes).map((x) => <li key={x} className="flex gap-2.5"><X className="mt-1 h-4 w-4 shrink-0 text-muted" aria-hidden /> {x}</li>)}
                </ul>
                <div className="mt-auto pt-6">
                  {open && <Link href={`/help/${p.slug}`} className="btn-primary w-full" aria-label={`Order ${p.name}`}>{p.instant ? "Order" : "Send a request"}</Link>}
                </div>
              </article>
            );
          })}
        </div>
        {!packages.length && <p className="card p-8 text-center text-muted">No services are open right now.</p>}
      </section>

      <section className="bg-white py-14">
        <div className="container-x grid gap-8 md:grid-cols-3">
          {([
            [IdCard, "Your documents stay with you", "We never ask for your passport, visa papers or passwords. If someone does it in our name, it is not us."],
            [HandCoins, "You see every cost first", "Translations, medical tests and visa fees go straight to those who do the work. We add nothing on top."],
            [UserCheck, "Only university study", "We don't offer jobs, work programmes or contracts of any kind. Never sign a paper you can't read."],
          ] as const).map(([I, t, d]) => (
            <div key={t}><I className="h-7 w-7 text-brand-600" /><h2 className="mt-3 font-display text-lg font-extrabold text-ink">{t}</h2><p className="mt-2 text-sm leading-6 text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      <section className="container-x grid gap-10 py-14 lg:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-ink sm:text-3xl">Who helps you</h2>
          <p className="mt-3 whitespace-pre-line text-muted">{s.aboutHelper || "African students who live and study in Russia. We went through the same documents, the same waiting and the same first winter."}</p>
          {contacts.length > 0 && <div className="mt-5 flex flex-wrap gap-3">{contacts.map((c) => <a key={c.kind} href={c.href} target="_blank" rel="noreferrer" className="btn-ghost">Ask on {c.label}</a>)}</div>}
        </div>
        <div className="card divide-y divide-line px-6">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">{q}<span aria-hidden className="text-xl text-brand-600 transition group-open:rotate-45">+</span></summary>
              <p className="mt-2 text-sm leading-6 text-muted">{a}</p>
            </details>
          ))}
          <p className="py-4 text-sm"><Link href="/terms" className="font-semibold text-brand-600 underline">Terms and refunds</Link></p>
        </div>
      </section>
    </>
  );
}
