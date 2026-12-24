import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/Section";
import { Prose } from "@/components/Prose";
import { contactsOf, getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "About", description: "AfroStart Russia helps African students prepare for, arrive in and navigate life in Russia.", alternates: { canonical: "/about" } };

export const dynamic = "force-dynamic";

export default async function AboutPage() {
  const contacts = contactsOf(await getSettings());
  return (
    <>
      <PageHeader eyebrow="About" title="Making the move to Russia easier" sub="Information about studying in Russia is scattered across group chats, websites and word of mouth. AfroStart brings the useful, checked parts together." />
      <div className="container-x max-w-3xl py-12">
        <Prose text={`## Our mission
Make the transition to studying and living in Russia easier for African students through technology, reliable information and useful local connections.

## Who we serve
- **Prospective students** in African countries preparing to study in Russia.
- **Current students** already living in Russia who need local services and practical guides.
- **Businesses** that offer genuinely useful services to students.

We are starting with Rwandan students and growing to serve students from across Africa.

## What we promise
- Information is linked to its source and shows when we last checked it.
- Businesses are reviewed before they appear.
- Sponsored content is always labelled. Verification is never sold.
- Student information stays free.

## How we earn money
Students can pay for [personal help](/help) at a fixed price. Businesses can pay for a more visible position, always labelled "Sponsored". Neither changes what our guides say.

## Contact
Tell us about outdated information, a problem with a listing, or a partnership.`} />
        {contacts.length ? <div className="mt-4 flex flex-wrap gap-3">{contacts.map((c) => <a key={c.kind} href={c.href} target="_blank" rel="noreferrer" className="btn-ghost">{c.label}</a>)}</div>
          : <p className="mt-4 text-sm text-muted">Our contact details will appear here soon.</p>}
        <p className="mt-8 text-sm"><Link href="/trust" className="font-semibold text-brand-600 underline">How we check information →</Link></p>
      </div>
    </>
  );
}
