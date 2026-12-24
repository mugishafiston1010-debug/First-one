import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/Section";
import { LeadForm } from "@/components/help/LeadForm";
import { ScholarshipStatus } from "@/components/help/ScholarshipStatus";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Free alert: Russian government scholarship 2027/28",
  description: "Leave your number and get one message when the Russian government scholarship round opens. Free.",
  alternates: { canonical: "/alert" },
};

export default async function AlertPage() {
  const s = await getSettings();
  return (
    <>
      <PageHeader title="Know the day the scholarship opens" sub="Leave your number once. We send you a message when the 2027/28 round opens, with the official link." />
      <div className="container-x grid items-start gap-8 py-10 sm:py-12 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          <ScholarshipStatus s={s} />
          <div className="card p-6">
            <h2 className="font-display text-lg font-extrabold text-ink">Use the waiting time</h2>
            <p className="mt-2 text-sm leading-6 text-muted">A passport, certified copies and Russian translations take weeks. Students who prepare them before the round opens are not rushing at the end.</p>
            <Link href="/check" className="btn-sun mt-4">Check my documents, free</Link>
          </div>
        </div>
        <div className="card p-6">
          <h2 className="mb-4 font-display text-lg font-extrabold text-ink">Tell me when it opens</h2>
          <LeadForm alertDefault button="Send me the alert" done="Done. You will get one message when the round opens." />
        </div>
      </div>
    </>
  );
}
