import Link from "next/link";

export function CheckBanner({ alert = false }: { alert?: boolean }) {
  return (
    <aside className="mt-10 flex flex-col gap-4 rounded-2xl bg-brand-950 p-6 text-white sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="font-display text-lg font-extrabold">{alert ? "Know the day the scholarship opens" : "Are your documents ready for Russia?"}</p>
        <p className="mt-1 text-sm leading-6 text-white/75">{alert ? "Leave your number and get one message when the government round opens. Free." : "Nine short questions show you what is missing and what to do first. Free."}</p>
      </div>
      <Link href={alert ? "/alert" : "/check"} className="btn-sun shrink-0">{alert ? "Get the alert" : "Check my documents"}</Link>
    </aside>
  );
}
