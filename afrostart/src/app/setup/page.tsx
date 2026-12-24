import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { Logo } from "@/components/Logo";
import { SetupForm } from "./SetupForm";

export const metadata: Metadata = { title: "First setup", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (await db.adminUser.findFirst({ select: { id: true } })) redirect("/admin/login");
  const ready = (process.env.SETUP_TOKEN ?? "").length >= 16;
  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-950 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo light /></div>
        <div className="card p-7">
          <h1 className="text-xl font-extrabold text-ink">First setup</h1>
          {ready ? <><p className="mt-1 text-sm text-muted">Create the owner account. This page closes after the first account.</p><SetupForm /></>
            : <p className="mt-2 text-sm leading-6 text-muted">Add SETUP_TOKEN (at least 16 characters) to your hosting settings, deploy again and come back.</p>}
        </div>
      </div>
    </main>
  );
}
