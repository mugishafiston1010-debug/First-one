import { formatRwf } from "./help-rules";

/** Ready-made texts for the team. They open in WhatsApp, where they can still be changed before sending. */
const first = (name: string) => name.trim().split(/\s+/)[0];

export const waLink = (phone: string, text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

export const leadHello = (l: { name: string; score: number | null; routeTitle?: string }, site: string) =>
  `Hello ${first(l.name)}, this is AfroStart. You did our free check for studying in Russia${l.score != null ? ` (documents ${l.score}% ready)` : ""}. ${l.routeTitle ? `Your route: ${l.routeTitle}. ` : ""}Do you have a question about your next step? You can do everything yourself with our free guides: ${site}/guides. If you want personal help, the prices are here: ${site}/help`;

export const alertOpened = (l: { name: string }, site: string) =>
  `Hello ${first(l.name)}, you asked AfroStart to tell you: the Russian government scholarship round is open. Please read the dates and the official link here: ${site}/alert. Applying is free.`;

export const orderLink = (o: { customerName: string; packageName: string }, link: string) =>
  `Hello ${first(o.customerName)}, thank you for choosing "${o.packageName}". Your private page with every step, payment and message is here: ${link}. Please don't share this link.`;

export const askPayment = (o: { customerName: string }, amount: number, link: string) =>
  `Hello ${first(o.customerName)}, we are ready for the next step. The amount now is ${formatRwf(amount)}. How to pay is on your private page: ${link}`;

export const thanksDone = (o: { customerName: string }, site: string) =>
  `Hello ${first(o.customerName)}, your order is complete. Thank you for trusting us. If you know someone who wants to study in Russia, the free check is here: ${site}/check`;
