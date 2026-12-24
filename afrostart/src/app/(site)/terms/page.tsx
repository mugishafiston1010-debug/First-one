import type { Metadata } from "next";
import { PageHeader } from "@/components/Section";
import { Prose } from "@/components/Prose";

export const metadata: Metadata = { title: "Terms and refunds", description: "What you can expect from AfroStart personal help, what we can't promise, and when you get your money back.", alternates: { canonical: "/terms" } };

export default function TermsPage() {
  return (
    <>
      <PageHeader title="Terms and refunds" sub="Short and in plain words. Please read them before you order." />
      <div className="container-x max-w-3xl py-12">
        <Prose text={`## What you buy
You buy our time and guidance, exactly as listed in the package you choose. AfroStart is not a university, an embassy or a government office.

## What we can't promise
We can't promise admission, a scholarship or a visa. Those decisions belong to the university, the scholarship commission and the embassy.

## Your part
- You apply in your own name and you keep your own passwords.
- You give true information. We don't help with false documents, and we stop without a refund if someone tries.
- You write your own motivation letter. We give feedback.
- If you are under 18, a parent or guardian must agree to the order.

## Payment
- You pay only to the account shown on your private order page.
- When a package has two payments, the first one starts the work and the second one is due when the agreed work is done.
- Fees for translation, notary, medical tests, courier, visa, tuition and travel are not ours. You pay them directly.

## Refunds
- **Before we start:** you get everything back.
- **If we don't deliver** what is written in the package: you get back the part we did not deliver.
- **After we have started,** the first payment is not returned if you change your mind.
- We send refunds to the number that paid, within 7 days.

## Your documents and data
Never send us your passport, visa papers or passwords. What we keep about you is described in [Privacy](/privacy).

## Problems
Write to us on your private order page first. We answer within 2 working days.`} />
      </div>
    </>
  );
}
