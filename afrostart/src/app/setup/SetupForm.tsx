"use client";
import { useActionState } from "react";
import { runSetup } from "@/app/actions/setup";
import type { FormState } from "@/app/actions/public";
import { keepValuesOnSubmit } from "@/lib/use-keep-form";
import { Field, FormAlert } from "@/components/help/fields";

export function SetupForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(runSetup, {});
  const e = state.errors ?? {};
  return (
    <form action={action} onSubmit={keepValuesOnSubmit(action)} className="mt-6 space-y-4" noValidate>
      <FormAlert>{state.message}</FormAlert>
      <Field label="Setup code" name="token" type="password" required autoComplete="off" error={e.token} hint="The value of SETUP_TOKEN in your hosting settings." />
      <Field label="Your name" name="name" required maxLength={80} autoComplete="name" error={e.name} defaultValue={state.values?.name} />
      <Field label="Email" name="email" type="email" required autoComplete="username" error={e.email} defaultValue={state.values?.email} />
      <Field label="New password" name="password" type="password" required autoComplete="new-password" error={e.password} hint="At least 12 characters." />
      <button className="btn-primary w-full" disabled={pending}>{pending ? "Creating…" : "Create owner account"}</button>
    </form>
  );
}
