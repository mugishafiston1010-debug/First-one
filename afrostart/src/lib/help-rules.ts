/** Rules of the paid service. Pure functions, shared by the pages, the actions and the tests. */

export type OrderStatus = "REQUESTED" | "ACCEPTED" | "IN_PROGRESS" | "BALANCE_DUE" | "DONE" | "CANCELLED";
export type PaymentStatus = "PENDING" | "CONFIRMED" | "REJECTED" | "REFUNDED";

export const formatRwf = (n: number) => `${Math.round(n).toLocaleString("en-US")} RWF`;

/** First payment, rounded up to 100 RWF and never above the total. */
export function depositOf(total: number, pct: number): number {
  if (total <= 0) return 0;
  return Math.min(total, Math.ceil((total * pct) / 100 / 100) * 100);
}

export type Money = {
  total: number;
  deposit: number;
  confirmed: number;
  pending: number;
  /** What the customer should send now (payments waiting for our check are already taken off). */
  dueNow: number;
  /** What is still open for the whole order. */
  remaining: number;
};

export function moneyOf(
  order: { priceRwf: number; discountRwf: number; depositPct: number; status: OrderStatus },
  payments: { amountRwf: number; status: PaymentStatus }[],
): Money {
  const total = Math.max(0, order.priceRwf - order.discountRwf);
  const deposit = depositOf(total, order.depositPct);
  const sum = (s: PaymentStatus) => payments.filter((p) => p.status === s).reduce((a, p) => a + p.amountRwf, 0);
  const confirmed = sum("CONFIRMED");
  const pending = sum("PENDING");
  const target = order.status === "ACCEPTED" || order.status === "IN_PROGRESS" ? deposit : order.status === "BALANCE_DUE" ? total : 0;
  return { total, deposit, confirmed, pending, dueNow: Math.max(0, target - confirmed - pending), remaining: Math.max(0, total - confirmed) };
}

const NEXT: Record<OrderStatus, OrderStatus[]> = {
  REQUESTED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["BALANCE_DUE", "DONE", "CANCELLED"],
  BALANCE_DUE: ["DONE", "CANCELLED"],
  DONE: [],
  CANCELLED: [],
};

export const canMove = (from: OrderStatus, to: OrderStatus) => NEXT[from].includes(to);

/** Why a step is not possible yet, or null when it is fine. Work never starts or closes with money missing. */
export function blockReason(to: OrderStatus, from: OrderStatus, m: Money): string | null {
  if (!canMove(from, to)) return "This step is not possible from the current status.";
  if (to === "IN_PROGRESS" && m.confirmed < m.deposit) return `Confirm the first payment (${formatRwf(m.deposit)}) before starting.`;
  if (to === "BALANCE_DUE" && m.remaining === 0) return "Everything is already paid. Mark the order as done.";
  if (to === "DONE" && m.remaining > 0) return `${formatRwf(m.remaining)} is still unpaid. Ask for the balance first.`;
  return null;
}

/** Transaction IDs are compared without spaces, dashes or letter case. */
export const normaliseTxn = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/**
 * Phone in international form, digits only. Accepts +250 788..., 00250..., and local Rwandan 078....
 * Returns null when it cannot be a phone number.
 */
export function normalisePhone(raw: string): string | null {
  const t = raw.trim();
  if (!/^\+?[\d\s().-]+$/.test(t)) return null;
  let d = t.replace(/\D/g, "");
  if (t.startsWith("+")) {
    // already international
  } else if (d.startsWith("00")) d = d.slice(2);
  else if (/^07\d{8}$/.test(d)) d = `250${d.slice(1)}`;
  else if (d.startsWith("0")) return null; // local number of another country: the code is missing
  if (d.length < 9 || d.length > 15) return null;
  if (d.startsWith("250") && !/^2507\d{8}$/.test(d)) return null;
  return d;
}

export const STATUS_LABEL: Record<OrderStatus, string> = {
  REQUESTED: "Request received",
  ACCEPTED: "Waiting for first payment",
  IN_PROGRESS: "In progress",
  BALANCE_DUE: "Waiting for balance",
  DONE: "Done",
  CANCELLED: "Cancelled",
};

export const linesOf = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
