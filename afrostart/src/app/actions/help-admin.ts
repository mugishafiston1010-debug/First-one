"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma, type LeadStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { requireAdmin, requireOwner } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { discountSchema, fieldErrors, formObject, messageSchema, packageSchema, paymentAccountSchema, settingsSchema } from "@/lib/validation";
import { blockReason, formatRwf, moneyOf, type OrderStatus } from "@/lib/help-rules";
import type { AdminFormState } from "./admin";

const STATUS_NOTE: Record<OrderStatus, string> = {
  REQUESTED: "",
  ACCEPTED: "We can take your order. You can make the first payment now.",
  IN_PROGRESS: "Payment confirmed. We have started.",
  BALANCE_DUE: "The agreed work is done. Please pay the rest of the price.",
  DONE: "Your order is complete. Thank you!",
  CANCELLED: "This order was cancelled.",
};

function refresh(o?: { id: string; token: string }) {
  revalidatePath("/admin", "layout");
  if (o) revalidatePath(`/o/${o.token}`);
}

/** Read, check and write in one serializable transaction, so two clicks at once can't both pass the check. */
async function serial<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await db.$transaction(fn, { isolationLevel: "Serializable" });
    } catch (e) {
      if (i < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034") continue;
      throw e;
    }
  }
}

export async function moveOrder(id: string, to: OrderStatus, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireAdmin();
  const reason = String(fd.get("reason") ?? "").trim().slice(0, 300) || null;
  if (to === "CANCELLED" && !reason) return { errors: { reason: "Write the reason. The customer sees it." } };
  const r = await serial(async (tx) => {
    const o = await tx.helpOrder.findUnique({ where: { id }, include: { payments: true } });
    if (!o) return { error: "This order no longer exists." };
    const blocked = blockReason(to, o.status, moneyOf(o, o.payments));
    if (blocked) return { error: blocked };
    const now = new Date();
    await tx.helpOrder.update({
      where: { id },
      data: {
        status: to,
        ...(to === "ACCEPTED" ? { acceptedAt: now } : to === "IN_PROGRESS" ? { startedAt: now } : to === "DONE" ? { doneAt: now } : {}),
        ...(to === "CANCELLED" ? { cancelReason: reason } : {}),
        messages: { create: { fromTeam: true, system: true, body: to === "CANCELLED" ? `${STATUS_NOTE.CANCELLED} Reason: ${reason}` : STATUS_NOTE[to] } },
      },
    });
    return { order: o };
  });
  if (r.error || !r.order) return { message: r.error };
  await audit(admin.id, `status ${to}`, "HelpOrder", id, r.order.ref);
  refresh(r.order);
  return { ok: true, message: "Updated." };
}

/** Confirm only after seeing the money on the account. The first full deposit starts the work automatically. */
export async function decidePayment(id: string, decision: "CONFIRMED" | "REJECTED" | "REFUNDED", _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  if (!["CONFIRMED", "REJECTED", "REFUNDED"].includes(decision)) return { message: "Unknown decision." };
  const admin = decision === "REFUNDED" ? await requireOwner() : await requireAdmin();
  const note = String(fd.get("note") ?? "").trim().slice(0, 300) || null;
  if (decision === "REJECTED" && !note) return { errors: { note: "Write the reason. The customer sees it." } };
  const r = await serial(async (tx) => {
    const p = await tx.helpPayment.findUnique({ where: { id }, include: { order: { include: { payments: true } } } });
    if (!p) return { error: "This payment no longer exists." };
    const from = decision === "REFUNDED" ? "CONFIRMED" : "PENDING";
    if (p.status !== from) return { error: "This payment was already decided." };
    if (decision === "CONFIRMED") {
      const used = await tx.helpPayment.findFirst({ where: { txnId: p.txnId, status: { in: ["CONFIRMED", "REFUNDED"] }, NOT: { id } }, include: { order: { select: { ref: true } } } });
      if (used) return { error: `This transaction ID was already used for ${used.order.ref}. One payment can't pay two orders.` };
    }
    await tx.helpPayment.update({ where: { id }, data: { status: decision, note, decidedAt: new Date() } });
    const payments = p.order.payments.map((x) => (x.id === id ? { ...x, status: decision } : x));
    const m = moneyOf(p.order, payments);
    const start = decision === "CONFIRMED" && p.order.status === "ACCEPTED" && m.confirmed >= m.deposit;
    const text = {
      CONFIRMED: `Payment received: ${formatRwf(p.amountRwf)}.${start ? " We have started." : ""}`,
      REJECTED: `We could not find your payment ${p.txnId}. ${note ?? ""}`.trim(),
      REFUNDED: `Refund sent: ${formatRwf(p.amountRwf)}.${note ? ` ${note}` : ""}`,
    }[decision];
    await tx.helpOrder.update({
      where: { id: p.orderId },
      data: { ...(start ? { status: "IN_PROGRESS" as const, startedAt: new Date() } : {}), messages: { create: { fromTeam: true, system: true, body: text } } },
    });
    return { order: p.order, amount: p.amountRwf };
  });
  if (r.error || !r.order) return { message: r.error };
  await audit(admin.id, `payment ${decision.toLowerCase()}`, "HelpOrder", r.order.id, `${r.order.ref} ${formatRwf(r.amount!)}`);
  refresh(r.order);
  return { ok: true, message: "Saved." };
}

export async function replyToCustomer(id: string, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  const p = messageSchema.safeParse(formObject(fd));
  if (!p.success) return { errors: fieldErrors(p.error) };
  const o = await db.helpOrder.findUnique({ where: { id }, select: { id: true, token: true } });
  if (!o) return { message: "This order no longer exists." };
  await db.$transaction([
    db.helpMessage.create({ data: { orderId: id, fromTeam: true, body: p.data.body } }),
    db.helpMessage.updateMany({ where: { orderId: id, fromTeam: false, seen: false }, data: { seen: true } }),
  ]);
  refresh(o);
  return { ok: true, message: "Sent. The customer sees it on their private page." };
}

export async function markMessagesSeen(id: string) {
  await requireAdmin();
  await db.helpMessage.updateMany({ where: { orderId: id, fromTeam: false, seen: false }, data: { seen: true } });
  refresh();
}

export async function saveDiscount(id: string, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireOwner();
  const p = discountSchema.safeParse(formObject(fd));
  if (!p.success) return { errors: fieldErrors(p.error) };
  const r = await serial(async (tx) => {
    const o = await tx.helpOrder.findUnique({ where: { id }, include: { payments: true } });
    if (!o) return { error: "This order no longer exists." };
    if (o.status === "DONE" || o.status === "CANCELLED") return { error: "This order is closed." };
    const paid = moneyOf(o, o.payments).confirmed;
    if (o.priceRwf - p.data.discountRwf < paid) return { error: `The customer already paid ${formatRwf(paid)}. The new price can't be lower.` };
    await tx.helpOrder.update({ where: { id }, data: p.data });
    return { order: o };
  });
  if (r.error || !r.order) return { message: r.error };
  await audit(admin.id, "discount", "HelpOrder", id, `${r.order.ref} ${formatRwf(p.data.discountRwf)}`);
  refresh(r.order);
  return { ok: true, message: "Saved." };
}

export async function saveOrderNote(id: string, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  await requireAdmin();
  await db.helpOrder.update({ where: { id }, data: { adminNote: String(fd.get("adminNote") ?? "").trim().slice(0, 2000) || null } });
  refresh();
  return { ok: true, message: "Saved." };
}

/** On request: remove the personal details of a closed order. Amounts stay for the accounts. */
export async function eraseOrderPerson(id: string) {
  const admin = await requireOwner();
  const o = await db.helpOrder.findUnique({ where: { id }, select: { id: true, ref: true, token: true, phone: true, status: true } });
  if (!o || (o.status !== "DONE" && o.status !== "CANCELLED")) return;
  await db.$transaction([
    db.helpMessage.deleteMany({ where: { orderId: id } }),
    db.lead.deleteMany({ where: { phone: o.phone } }),
    db.helpOrder.update({ where: { id }, data: { customerName: "Erased", phone: "", email: null, message: null, adminNote: null, cancelReason: null, ipHash: null, token: `erased-${id}` } }),
  ]);
  await audit(admin.id, "erase person", "HelpOrder", id, o.ref);
  refresh(o);
}

// ─────────────── Leads ───────────────

export async function setLeadStatus(id: string, status: LeadStatus) {
  await requireAdmin();
  if (!["NEW", "CONTACTED", "CLIENT", "CLOSED"].includes(status)) return;
  await db.lead.updateMany({ where: { id }, data: { status } });
  refresh();
}

export async function markAlertSent(id: string) {
  await requireAdmin();
  await db.lead.updateMany({ where: { id }, data: { alertSentAt: new Date() } });
  refresh();
}

export async function deleteLead(id: string) {
  const admin = await requireAdmin();
  await db.lead.deleteMany({ where: { id } });
  await audit(admin.id, "delete", "Lead", id);
  refresh();
}

// ─────────────── Prices, payment accounts, settings (owner only) ───────────────

export async function savePackage(id: string, _: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireOwner();
  const p = packageSchema.safeParse(formObject(fd));
  if (!p.success) return { errors: fieldErrors(p.error) };
  await db.helpPackage.update({ where: { id }, data: p.data });
  await audit(admin.id, "update", "HelpPackage", id, `${p.data.name} ${formatRwf(p.data.priceRwf)}`);
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved. Existing orders keep their old price." };
}

export async function addPaymentAccount(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireOwner();
  const p = paymentAccountSchema.safeParse(formObject(fd));
  if (!p.success) return { errors: fieldErrors(p.error) };
  if (await db.paymentAccount.findFirst({ where: { label: p.data.label, active: true } })) return { errors: { label: "An active account already has this name" } };
  const a = await db.paymentAccount.create({ data: p.data });
  await audit(admin.id, "create", "PaymentAccount", a.id, a.label);
  revalidatePath("/", "layout");
  return { ok: true, message: "Added." };
}

export async function setPaymentAccountActive(id: string, active: boolean) {
  const admin = await requireOwner();
  await db.paymentAccount.updateMany({ where: { id }, data: { active } });
  await audit(admin.id, active ? "activate" : "deactivate", "PaymentAccount", id);
  revalidatePath("/", "layout");
}

export async function saveSettings(_: AdminFormState, fd: FormData): Promise<AdminFormState> {
  const admin = await requireOwner();
  const p = settingsSchema.safeParse(formObject(fd));
  if (!p.success) return { errors: fieldErrors(p.error) };
  await db.siteSetting.upsert({ where: { id: "main" }, update: p.data, create: { id: "main", ...p.data } });
  await audit(admin.id, "update", "SiteSetting", "main");
  revalidatePath("/", "layout");
  redirect("/admin/settings?saved=1");
}
