"use client";
import { useActionState } from "react";
import { createHelpOrder } from "@/app/actions/help";
import type { FormState } from "@/app/actions/public";
import { keepValuesOnSubmit } from "@/lib/use-keep-form";
import { Check, Field, FormAlert, PersonFields } from "./fields";
import { SourceField } from "./Source";

export function OrderForm({ slug, instant }: { slug: string; instant: boolean }) {
  const [state, action, pending] = useActionState<FormState, FormData>(createHelpOrder.bind(null, slug), {});
  const e = state.errors ?? {};
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="card space-y-5 p-6 sm:p-8" noValidate>
      <FormAlert>{state.message}</FormAlert>
      <SourceField />
      <PersonFields errors={e} values={state.values} />
      <Field label="Email" name="email" type="email" maxLength={160} autoComplete="email" error={e.email} defaultValue={state.values?.email} />
      <div>
        <label htmlFor="message" className="label">Your situation in a few words <span className="font-normal text-muted">(optional)</span></label>
        <textarea id="message" name="message" rows={4} maxLength={1000} defaultValue={state.values?.message} className="input text-base sm:text-sm" placeholder="What you want to study, what you already have, what worries you" />
        <p className="hint">Please don&apos;t write passport numbers or passwords here.</p>
      </div>
      <Check name="terms" error={e.terms}>I accept the <a href="/terms" target="_blank" className="underline">terms and refund rules</a>. I know AfroStart can&apos;t promise admission, a scholarship or a visa. If I am under 18, my parent or guardian agrees to this order.</Check>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Sending…" : instant ? "Create my order" : "Send my request"}</button>
      <p className="text-center text-xs text-muted">{instant ? "You pay on the next page." : "You pay nothing until we confirm that we can take your request."}</p>
    </form>
  );
}
