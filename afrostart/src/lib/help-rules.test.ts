import { describe, expect, it } from "vitest";
import { blockReason, canMove, depositOf, moneyOf, normalisePhone, normaliseTxn, type OrderStatus } from "./help-rules";
import { evaluate, isComplete, QUESTIONS, type Answers } from "./readiness";

const order = (status: OrderStatus, x: Partial<{ priceRwf: number; discountRwf: number; depositPct: number }> = {}) => ({ priceRwf: 120_000, discountRwf: 0, depositPct: 50, status, ...x });

describe("money", () => {
  it("deposit rounds up to 100 and never passes the total", () => {
    expect(depositOf(120_000, 50)).toBe(60_000);
    expect(depositOf(20_050, 50)).toBe(10_100);
    expect(depositOf(20_050, 100)).toBe(20_050);
    expect(depositOf(0, 50)).toBe(0);
  });
  it("asks for nothing before we accept, the deposit after, the rest at the end", () => {
    expect(moneyOf(order("REQUESTED"), []).dueNow).toBe(0);
    expect(moneyOf(order("ACCEPTED"), []).dueNow).toBe(60_000);
    const paid = [{ amountRwf: 60_000, status: "CONFIRMED" as const }];
    expect(moneyOf(order("IN_PROGRESS"), paid).dueNow).toBe(0);
    expect(moneyOf(order("BALANCE_DUE"), paid)).toMatchObject({ dueNow: 60_000, remaining: 60_000 });
    expect(moneyOf(order("CANCELLED"), []).dueNow).toBe(0);
  });
  it("a payment waiting for our check is not asked for twice, and does not count as received", () => {
    const m = moneyOf(order("ACCEPTED"), [{ amountRwf: 60_000, status: "PENDING" }]);
    expect(m).toMatchObject({ dueNow: 0, confirmed: 0, remaining: 120_000 });
  });
  it("rejected and refunded payments do not count", () => {
    const m = moneyOf(order("ACCEPTED"), [{ amountRwf: 60_000, status: "REJECTED" }, { amountRwf: 60_000, status: "REFUNDED" }]);
    expect(m).toMatchObject({ dueNow: 60_000, confirmed: 0 });
  });
  it("discount lowers total and deposit, and can never make them negative", () => {
    expect(moneyOf(order("ACCEPTED", { discountRwf: 20_000 }), [])).toMatchObject({ total: 100_000, deposit: 50_000 });
    expect(moneyOf(order("ACCEPTED", { discountRwf: 999_999 }), [])).toMatchObject({ total: 0, dueNow: 0 });
  });
});

describe("order steps", () => {
  it("work cannot start without the first payment or close with money missing", () => {
    const none = moneyOf(order("ACCEPTED"), []);
    expect(blockReason("IN_PROGRESS", "ACCEPTED", none)).toMatch(/first payment/);
    const half = moneyOf(order("IN_PROGRESS"), [{ amountRwf: 60_000, status: "CONFIRMED" }]);
    expect(blockReason("DONE", "IN_PROGRESS", half)).toMatch(/still unpaid/);
    expect(blockReason("BALANCE_DUE", "IN_PROGRESS", half)).toBeNull();
    const all = moneyOf(order("BALANCE_DUE"), [{ amountRwf: 120_000, status: "CONFIRMED" }]);
    expect(blockReason("DONE", "BALANCE_DUE", all)).toBeNull();
  });
  it("finished orders are final", () => {
    for (const to of ["REQUESTED", "ACCEPTED", "IN_PROGRESS", "BALANCE_DUE", "CANCELLED"] as const) expect(canMove("DONE", to)).toBe(false);
    expect(canMove("CANCELLED", "ACCEPTED")).toBe(false);
  });
});

describe("phone and transaction numbers", () => {
  it("accepts Rwandan and international numbers", () => {
    for (const p of ["0788123456", "+250 788 123 456", "250788123456", "00250788123456"]) expect(normalisePhone(p)).toBe("250788123456");
    expect(normalisePhone("+7 999 123-45-67")).toBe("79991234567");
    expect(normalisePhone("+256 772 123456")).toBe("256772123456");
  });
  it("rejects bad numbers", () => {
    for (const p of ["", "123", "hello", "0123456789", "+250 12", "+250988123456", "<script>"]) expect(normalisePhone(p)).toBeNull();
  });
  it("transaction IDs compare without spaces, dashes and case", () => {
    expect(normaliseTxn(" 1234-abc 99 ")).toBe("1234ABC99");
  });
});

describe("readiness check", () => {
  const best: Answers = { level: "bachelor", certificate: "yes", passport: "long", translation: "yes", medical: "yes", field: "both", letter: "yes", russian: "good", money: "scholarship" };
  it("everything ready = 100, no steps, and we say they can apply alone", () => {
    expect(evaluate(best)).toMatchObject({ score: 100, selfReady: true, route: "scholarship" });
    expect(evaluate(best).steps).toHaveLength(0);
  });
  it("no passport comes first and is urgent", () => {
    const r = evaluate({ ...best, passport: "no" });
    expect(r.steps[0]).toMatchObject({ urgent: true });
    expect(r.steps[0].title).toMatch(/passport/);
    expect(r.selfReady).toBe(false);
  });
  it("money chooses the route", () => {
    expect(evaluate({ ...best, money: "self" }).route).toBe("contract");
    expect(evaluate({ ...best, money: "either" }).route).toBe("both");
  });
  it("only known answers are accepted, and every combination stays between 0 and 100", () => {
    expect(isComplete({ ...best, passport: "hack" })).toBe(false);
    expect(isComplete({})).toBe(false);
    for (const q of QUESTIONS) for (const o of q.options) {
      const s = evaluate({ ...best, [q.id]: o.value }).score;
      expect(s).toBeGreaterThanOrEqual(0);
      expect(s).toBeLessThanOrEqual(100);
    }
  });
});
