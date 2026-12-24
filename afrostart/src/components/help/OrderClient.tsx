"use client";
import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { sendCustomerMessage, submitPayment } from "@/app/actions/help";
import type { FormState } from "@/app/actions/public";
import { keepValuesOnSubmit } from "@/lib/use-keep-form";
import { Field, FormAlert } from "./fields";

/** Looks for news every 30 seconds while the page is open. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 30_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}

export function PaymentForm({ token, due, methods }: { token: string; due: number; methods: string[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitPayment.bind(null, token), {});
  const e = state.errors ?? {};
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      <FormAlert>{state.message}</FormAlert>
      <div>
        <label htmlFor="method" className="label">Where did you pay?</label>
        <select id="method" name="method" className="input text-base sm:text-sm" defaultValue={state.values?.method ?? (methods.length === 1 ? methods[0] : "")} aria-invalid={!!e.method}>
          <option value="" disabled>Choose…</option>
          {methods.map((m) => <option key={m}>{m}</option>)}
        </select>
        {e.method && <p className="error">{e.method}</p>}
      </div>
      <Field label="Amount you sent (RWF)" name="amountRwf" inputMode="numeric" required error={e.amountRwf} defaultValue={state.values?.amountRwf ?? String(due)} />
      <Field label="Transaction ID" name="txnId" required maxLength={60} autoComplete="off" error={e.txnId} hint="It is in the confirmation message from your mobile money or bank." defaultValue={state.values?.txnId} />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Sending…" : "I have paid"}</button>
    </form>
  );
}

export function MessageForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(sendCustomerMessage.bind(null, token), {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state.ok) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} onSubmit={keepValuesOnSubmit(action)} className="mt-4 space-y-3" noValidate>
      <FormAlert>{state.message ?? state.errors?.body}</FormAlert>
      <label htmlFor="body" className="sr-only">Your message</label>
      <textarea id="body" name="body" rows={3} maxLength={2000} className="input text-base sm:text-sm" placeholder="Write to us. Please don't send passport numbers or passwords." />
      <button className="btn-primary" disabled={pending}>{pending ? "Sending…" : "Send message"}</button>
    </form>
  );
}
