import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminHeader, Panel, Saved } from "@/components/admin/ui";
import { AdminForm, DateField, TextArea, TextField, Toggle, TodayButton } from "@/components/admin/Form";
import { saveSettings } from "@/app/actions/help-admin";
import { getSettings, ordersOpen } from "@/lib/settings";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  await requireOwner();
  const [{ saved }, s, open, accounts] = await Promise.all([searchParams, getSettings(), ordersOpen(), db.paymentAccount.count({ where: { active: true } })]);
  const todo = [
    [!(s.whatsapp || s.telegram || s.email), "Add at least one contact below", "/admin/settings"],
    [accounts === 0, "Add the account where customers pay", "/admin/prices"],
    [!s.aboutHelper, "Write two sentences about who helps", "/admin/settings"],
    [!s.scholarshipCheckedAt, "Check the scholarship status and set the date", "/admin/settings"],
  ].filter(([x]) => x) as [boolean, string, string][];
  return (
    <>
      <AdminHeader title="Settings" sub={open ? "Orders are open." : "Orders are closed."} />
      <Saved show={!!saved} />
      {todo.length > 0 && (
        <Panel title="Before you share the site" className="mb-6"><ul className="list-disc space-y-1 pl-5 text-sm">{todo.map(([, t, h]) => <li key={t}><Link href={h} className="font-semibold text-brand-600 hover:underline">{t}</Link></li>)}</ul></Panel>
      )}
      <AdminForm action={saveSettings} className="max-w-3xl">
        <Panel title="Contacts">
          <div className="grid gap-4 sm:grid-cols-3">
            <TextField name="whatsapp" label="WhatsApp" defaultValue={s.whatsapp ? `+${s.whatsapp}` : ""} placeholder="+250 788 123 456" />
            <TextField name="telegram" label="Telegram username" defaultValue={s.telegram} />
            <TextField name="email" label="Email" type="email" defaultValue={s.email} />
          </div>
          <p className="hint">Everyone can see these. An empty field hides its button.</p>
        </Panel>
        <Panel title="Orders">
          <Toggle name="acceptingOrders" label="Take new orders" hint="Turn off when you have exams or too much work. Existing orders continue." defaultChecked={s.acceptingOrders} />
          <div className="mt-4"><TextArea name="aboutHelper" label="Who helps (shown on the help page)" rows={4} defaultValue={s.aboutHelper} hint="For example: your first name, university and year. Only write what is true." /></div>
        </Panel>
        <Panel title="Government scholarship">
          <div className="space-y-4">
            <Toggle name="scholarshipOpen" label="The round is open" hint="Turn on only after you have seen it on the official source." defaultChecked={s.scholarshipOpen} />
            <TextArea name="scholarshipText" label="Text for students" rows={5} defaultValue={s.scholarshipText} hint="When it opens, add the dates and the official link." />
            <div><DateField name="scholarshipCheckedAt" label="Last checked on the official source" defaultValue={s.scholarshipCheckedAt} /><TodayButton target="scholarshipCheckedAt" /></div>
          </div>
        </Panel>
      </AdminForm>
    </>
  );
}
