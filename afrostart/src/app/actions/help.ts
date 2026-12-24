"use server";
import { randomBytes, randomInt } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { clientIp, hashIp, tooMany } from "@/lib/rate-limit";
import { fieldErrors, formObject, leadSchema, messageSchema, orderSchema, paymentSchema } from "@/lib/validation";
import { formatRwf, moneyOf } from "@/lib/help-rules";
import { evaluate, isComplete, QUESTIONS } from "@/lib/readiness";
import { ordersOpen } from "@/lib/settings";
import { notifyTeam } from "@/lib/notify";
import type { FormState } from "./public";

const GENERIC = "Something went wrong. Please try again in a few minutes.";
const HOUR = 3600 * 1000;
const dayAgo = () => new Date(Date.now() - 24 * HOUR);

/** Keep only known questions and known answers; anything else in the payload is dropped. */
function readAnswers(raw: string | undefined) {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, string>;
    const clean = Object.fromEntries(QUESTIONS.map((q) => [q.id, q.options.find((x) => x.value === o?.[q.id])?.value]));
    return isComplete(clean) ? clean : null;
  } catch {
    return null;
  }
}

/** Free plan and scholarship alert. One row per phone number. */
export async function saveLead(_: FormState, fd: FormData): Promise<FormState> {
  const values = formObject(fd);
  const p = leadSchema.safeParse(values);
  if (!p.success) return { errors: fieldErrors(p.error), values };
  const v = p.data;
  const ipHash = hashIp(await clientIp());
  if (tooMany(`lead:${ipHash}`, 8, HOUR)) return { message: "Too many tries. Please try again later.", values };
  if ((await db.lead.count({ where: { ipHash, createdAt: { gte: dayAgo() } } })) >= 30) return { message: "Too many tries today. Please try again tomorrow.", values };

  // The score is calculated again here, so it can't be changed from the browser.
  const answers = readAnswers(v.answers);
  const r = answers ? evaluate(answers) : null;
  const plan = r ? { answers: answers as Prisma.InputJsonValue, score: r.score, route: r.route } : {};
  try {
    const before = await db.lead.findUnique({ where: { phone: v.phone }, select: { id: true } });
    // Same answer whether or not the number was known: does not reveal who is on the list. A known name is never replaced.
    await db.lead.upsert({
      where: { phone: v.phone },
      update: { ...plan, ...(v.alert ? { wantsAlert: true } : {}) },
      create: { name: v.name, phone: v.phone, country: v.country, wantsAlert: v.alert, source: v.source, ipHash, ...plan },
    });
    if (!before) notifyTeam(`New contact: ${v.name}, ${v.country}${r ? `, documents ${r.score}% ready` : ""}${v.alert ? ", wants the scholarship alert" : ""}`, "/admin/leads");
  } catch (e) {
    console.error("saveLead failed", e);
    return { message: GENERIC, values };
  }
  return { ok: true };
}

/** Order a package. The customer gets a private link; no password. */
export async function createHelpOrder(slug: string, _: FormState, fd: FormData): Promise<FormState> {
  const values = formObject(fd);
  const p = orderSchema.safeParse(values);
  if (!p.success) return { errors: fieldErrors(p.error), values };
  const v = p.data;
  const [pkg, open] = await Promise.all([db.helpPackage.findUnique({ where: { slug } }), ordersOpen()]);
  if (!pkg?.active || !open) return { message: "This service is not available right now. Nothing was ordered.", values };

  const ipHash = hashIp(await clientIp());
  if (tooMany(`order:${ipHash}`, 5, HOUR)) return { message: "Too many tries. Please try again later.", values };
  if ((await db.helpOrder.count({ where: { ipHash, createdAt: { gte: dayAgo() } } })) >= 15) return { message: "Too many orders today. Please try again tomorrow.", values };

  const token = randomBytes(24).toString("base64url");
  let ref = "";
  for (let i = 0; i < 5 && !ref; i++) {
    const candidate = `AS-${randomInt(100_000, 1_000_000)}`;
    try {
      await db.helpOrder.create({
        data: {
          ref: candidate, token, packageId: pkg.id, packageName: pkg.name, priceRwf: pkg.priceRwf, depositPct: pkg.depositPct,
          customerName: v.name, phone: v.phone, email: v.email, country: v.country, message: v.message, source: v.source, ipHash,
          status: pkg.instant ? "ACCEPTED" : "REQUESTED", acceptedAt: pkg.instant ? new Date() : null,
          messages: { create: { fromTeam: true, system: true, body: pkg.instant ? "Order created. You can pay now." : "Request received. We confirm within 24 hours whether we can take it. Please don't pay yet." } },
        },
      });
      ref = candidate;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue; // reference taken: try another
      console.error("createHelpOrder failed", e);
      return { message: GENERIC, values };
    }
  }
  if (!ref) return { message: GENERIC, values };
  await db.lead.updateMany({ where: { phone: v.phone }, data: { status: "CLIENT" } }).catch(() => null);
  notifyTeam(`New order ${ref}: ${pkg.name}, ${formatRwf(pkg.priceRwf)}, ${v.name} (${v.country})`, "/admin/orders");
  redirect(`/o/${token}?new=1`);
}

const byToken = (token: string) => (/^[A-Za-z0-9_-]{32}$/.test(token) ? db.helpOrder.findUnique({ where: { token }, include: { payments: true } }) : null);

/** The customer tells us they paid. Nothing counts as received until an admin confirms it. */
export async function submitPayment(token: string, _: FormState, fd: FormData): Promise<FormState> {
  const values = formObject(fd);
  const p = paymentSchema.safeParse(values);
  if (!p.success) return { errors: fieldErrors(p.error), values };
  if (tooMany(`pay:${token}`, 10, HOUR)) return { message: "Too many tries. Please try again later.", values };
  const o = await byToken(token);
  if (!o) return { message: "Order not found.", values };
  const m = moneyOf(o, o.payments);
  if (m.dueNow <= 0) return { message: "There is nothing to pay right now. If you sent money, write to us in the messages below.", values };
  if (o.payments.some((x) => x.txnId === p.data.txnId && x.status !== "REJECTED")) return { errors: { txnId: "You already sent us this transaction ID" }, values };
  const account = await db.paymentAccount.findFirst({ where: { label: p.data.method, active: true }, select: { label: true } });
  if (!account) return { errors: { method: "Choose where you paid" }, values };
  try {
    await db.helpPayment.create({ data: { orderId: o.id, ...p.data } });
  } catch (e) {
    console.error("submitPayment failed", e);
    return { message: GENERIC, values };
  }
  notifyTeam(`Payment to check: ${o.ref}, ${formatRwf(p.data.amountRwf)} by ${p.data.method}`, `/admin/orders/${o.id}`);
  revalidatePath(`/o/${token}`);
  return { ok: true };
}

export async function sendCustomerMessage(token: string, _: FormState, fd: FormData): Promise<FormState> {
  const values = formObject(fd);
  const p = messageSchema.safeParse(values);
  if (!p.success) return { errors: fieldErrors(p.error), values };
  if (tooMany(`msg:${token}`, 20, HOUR)) return { message: "Too many messages. Please wait a little.", values };
  const o = await byToken(token);
  if (!o) return { message: "Order not found.", values };
  await db.helpMessage.create({ data: { orderId: o.id, fromTeam: false, body: p.data.body } });
  notifyTeam(`Message on ${o.ref} from ${o.customerName}`, `/admin/orders/${o.id}`);
  revalidatePath(`/o/${token}`);
  return { ok: true };
}
