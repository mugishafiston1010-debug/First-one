"use client";
import { useActionState } from "react";
import { CircleCheck } from "lucide-react";
import { saveLead } from "@/app/actions/help";
import type { FormState } from "@/app/actions/public";
import { keepValuesOnSubmit } from "@/lib/use-keep-form";
import { Check, FormAlert, PersonFields } from "./fields";
import { SourceField } from "./Source";

/** Used for the free plan (with answers) and for the scholarship alert (without). */
export function LeadForm({ answers, alertDefault, button, done }: { answers?: string; alertDefault: boolean; button: string; done: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveLead, {});
  if (state.ok)
    return (
      <div role="status" className="flex items-start gap-3 rounded-xl bg-leaf-50 p-4 text-sm leading-6 text-leaf-700">
        <CircleCheck className="mt-0.5 h-5 w-5 shrink-0" /> <span>{done}</span>
      </div>
    );
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="space-y-4" noValidate>
      <FormAlert>{state.message}</FormAlert>
      {answers && <input type="hidden" name="answers" value={answers} readOnly />}
      <SourceField />
      <PersonFields errors={state.errors} values={state.values} />
      {answers
        ? <Check name="alert" defaultChecked={alertDefault}>Also tell me when the scholarship round opens.</Check>
        : <input type="hidden" name="alert" value="on" readOnly />}
      <Check name="consent" error={state.errors?.consent}>I agree that AfroStart keeps these details to write to me about studying in Russia. I can ask to delete them at any time. <a href="/privacy" className="underline">Privacy</a></Check>
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Saving…" : button}</button>
    </form>
  );
}
