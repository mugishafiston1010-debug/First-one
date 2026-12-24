import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminHeader, Panel, Pill } from "@/components/admin/ui";
import { AdminForm, TextArea, TextField, Toggle } from "@/components/admin/Form";
import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { addPaymentAccount, savePackage, setPaymentAccountActive } from "@/app/actions/help-admin";
import { formatRwf } from "@/lib/help-rules";

export default async function Prices() {
  await requireOwner();
  const [packages, accounts] = await Promise.all([db.helpPackage.findMany({ orderBy: { sortOrder: "asc" } }), db.paymentAccount.findMany({ orderBy: [{ active: "desc" }, { sortOrder: "asc" }] })]);
  return (
    <>
      <AdminHeader title="Prices & payment" sub="Changes are live at once. Existing orders keep the price they were made with." />
      <div className="grid items-start gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          {packages.map((p) => (
            <details key={p.id} className="card p-5">
              <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 font-bold text-ink"><span>{p.name}</span><span className="flex items-center gap-2 font-normal">{formatRwf(p.priceRwf)} <Pill tone={p.active ? "green" : "gray"}>{p.active ? "on sale" : "hidden"}</Pill></span></summary>
              <AdminForm action={savePackage.bind(null, p.id)} idPrefix={p.id} className="mt-5">
                <TextField name="name" label="Name" required defaultValue={p.name} />
                <TextField name="summary" label="One sentence" required defaultValue={p.summary} maxLength={240} />
                <div className="grid gap-4 sm:grid-cols-3">
                  <TextField name="priceRwf" label="Price (RWF)" type="number" required defaultValue={p.priceRwf} />
                  <TextField name="depositPct" label="First payment (%)" type="number" required defaultValue={p.depositPct} hint="100 = one payment" />
                  <TextField name="sortOrder" label="Position" type="number" defaultValue={p.sortOrder} />
                </div>
                <TextField name="turnaround" label="How long it takes" required defaultValue={p.turnaround} />
                <TextArea name="includes" label="Included (one per line)" required rows={6} defaultValue={p.includes} />
                <TextArea name="excludes" label="Not included (one per line)" required rows={3} defaultValue={p.excludes} />
                <Toggle name="instant" label="Can be paid right away" hint="Off: you accept each request before the customer pays." defaultChecked={p.instant} />
                <Toggle name="active" label="On sale" defaultChecked={p.active} />
              </AdminForm>
            </details>
          ))}
          {!packages.length && <p className="card p-6 text-sm text-muted">No packages yet. Run the starter content once (npm run db:seed).</p>}
        </div>
        <div className="space-y-6">
          <Panel title="Where customers pay">
            {!accounts.some((a) => a.active) && <p className="mb-4 rounded-lg bg-sun-50 px-3 py-2 text-sm text-sun-700">Orders stay closed until you add an account.</p>}
            <ul className="divide-y divide-line">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <span><strong className="text-ink">{a.label}</strong><span className="block text-muted">{a.number}, {a.holderName}</span></span>
                  <ConfirmButton action={setPaymentAccountActive.bind(null, a.id, !a.active)} confirm={a.active ? `Stop showing ${a.label}?` : undefined}>{a.active ? "Hide" : "Show again"}</ConfirmButton>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Add an account">
            <AdminForm action={addPaymentAccount} submitLabel="Add" resetOnSuccess idPrefix="acc">
              <TextField name="label" label="Name" placeholder="MTN MoMo" required maxLength={60} />
              <TextField name="number" label="Number" required maxLength={60} />
              <TextField name="holderName" label="Name on the account" required maxLength={80} hint="Customers check this name before they send." />
              <TextArea name="instructions" label="How to pay" rows={3} />
              <TextField name="sortOrder" label="Position" type="number" defaultValue={100} />
            </AdminForm>
          </Panel>
        </div>
      </div>
    </>
  );
}
