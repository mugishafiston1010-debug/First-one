import "server-only";
import { cache } from "react";
import { db } from "./db";
import { telegramUrl, whatsappUrl } from "./safe-url";

export const DEFAULT_SCHOLARSHIP_TEXT =
  "We have not confirmed an opening date for the 2027/28 government scholarship round. Reports from December 2026 say the old application website has closed and that applications will move to a new platform. Confirm the place and dates with the Russian embassy or Rossotrudnichestvo before you apply.";

/** Business settings, read once per request. */
export const getSettings = cache(async () => {
  const s = await db.siteSetting.findUnique({ where: { id: "main" } });
  return {
    whatsapp: s?.whatsapp ?? "",
    telegram: s?.telegram ?? "",
    email: s?.email ?? "",
    acceptingOrders: s?.acceptingOrders ?? true,
    aboutHelper: s?.aboutHelper ?? "",
    scholarshipText: s?.scholarshipText || DEFAULT_SCHOLARSHIP_TEXT,
    scholarshipOpen: s?.scholarshipOpen ?? false,
    scholarshipCheckedAt: s?.scholarshipCheckedAt ?? null,
  };
});
export type Settings = Awaited<ReturnType<typeof getSettings>>;

export type Contact = { kind: "whatsapp" | "telegram" | "email"; label: string; href: string };

/** Only the contacts that are really set, so no button ever leads nowhere. */
export function contactsOf(s: Pick<Settings, "whatsapp" | "telegram" | "email">, text?: string): Contact[] {
  const out: Contact[] = [];
  const wa = whatsappUrl(s.whatsapp);
  if (wa) out.push({ kind: "whatsapp", label: "WhatsApp", href: text ? `${wa}?text=${encodeURIComponent(text)}` : wa });
  const tg = telegramUrl(s.telegram);
  if (tg) out.push({ kind: "telegram", label: "Telegram", href: tg });
  if (s.email) out.push({ kind: "email", label: "Email", href: `mailto:${s.email}` });
  return out;
}

/** Orders are open only when the owner allows them AND there is somewhere to pay. */
export const ordersOpen = cache(async () => {
  const [s, accounts] = await Promise.all([getSettings(), db.paymentAccount.count({ where: { active: true } })]);
  return s.acceptingOrders && accounts > 0;
});
