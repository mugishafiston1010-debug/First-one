import type { Metadata } from "next";
import { PageHeader } from "@/components/Section";
import { Prose } from "@/components/Prose";

export const metadata: Metadata = { title: "Privacy", description: "What personal data AfroStart Russia collects and why.", alternates: { canonical: "/privacy" } };

export default function PrivacyPage() {
  return (
    <>
      <PageHeader eyebrow="Privacy" title="Privacy" sub="We collect as little personal data as possible." />
      <div className="container-x max-w-3xl py-12">
        <Prose text={`## What we collect
- **Browsing:** no account is needed to read the site. We do not use advertising trackers.
- **Checklist:** your progress is saved only in your own browser (local storage). It is never sent to us.
- **Newsletter:** your email address, your chosen language and the time you agreed. Nothing else.
- **Business submissions:** the business details you submit, and a contact name, email and optional phone so we can review the listing.
- **Free check and scholarship alert:** the check runs on your own device. Only if you press "Save my plan" or ask for the alert do we keep your name, phone number, country and answers.
- **Orders:** your name, phone number, country, optional email, your messages and the transaction ID of your payment. We never see your card or your mobile money PIN.
- **How you found us:** if a link has a name in it (for example a student group), we keep that name with your contact or order.
- **Spam protection:** a one-way hash of your IP address is stored with submissions to limit abuse. We never store the IP address itself.

## What we never ask for
We never ask for passport scans, visa documents, immigration documents or other sensitive personal documents.

## Why we use it
To answer you, to do the work you ordered, to send the alert you asked for, and to keep our accounts. We don't sell it. We don't give it to universities or companies unless you ask us to.

## Where it is kept
In a database run by a hosting company, which may be in another country. Only the AfroStart team can open it. If you write to us on WhatsApp or Telegram, their rules apply too.

## Your private order page
The address of your order page is the key to it. Anyone who has the link can read it, so don't share it.

## Your choices
You can ask to see, correct or delete your contact or order details at any time. Write to us through the [contacts on the About page](/about) or on your order page. We keep only what we need for our accounts, such as amounts and transaction IDs.

Every newsletter email includes a link to unsubscribe, which deletes your address. To ask about or delete a business submission, contact the AfroStart team.`} />
      </div>
    </>
  );
}
