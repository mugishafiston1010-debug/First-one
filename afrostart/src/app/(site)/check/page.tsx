import type { Metadata } from "next";
import { PageHeader } from "@/components/Section";
import { ReadinessCheck } from "@/components/help/ReadinessCheck";
import { db } from "@/lib/db";
import { formatRwf } from "@/lib/help-rules";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Free check: are your documents ready for Russia?",
  description: "Answer 9 short questions and see which documents are missing, which route fits you and what to do first. Free, no account.",
  alternates: { canonical: "/check" },
};

export default async function CheckPage() {
  const cheapest = await db.helpPackage.findFirst({ where: { active: true }, orderBy: { priceRwf: "asc" }, select: { priceRwf: true } });
  return (
    <>
      <PageHeader title="Are your documents ready for Russia?" sub="Nine short questions, about two minutes. You see what is missing and what to do first." />
      <div className="container-x py-10 sm:py-12"><ReadinessCheck price={cheapest ? formatRwf(cheapest.priceRwf) : null} /></div>
    </>
  );
}
