"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, RotateCcw } from "lucide-react";
import { evaluate, isComplete, QUESTIONS, type Answers } from "@/lib/readiness";
import { LeadForm } from "./LeadForm";

const KEY = "afs_check";

export function ReadinessCheck({ price }: { price: string | null }) {
  const [a, setA] = useState<Partial<Answers>>({});
  const [i, setI] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const result = useMemo(() => (isComplete(a) && i >= QUESTIONS.length ? evaluate(a) : null), [a, i]);

  // Answers stay on this device, so a dropped connection does not lose them.
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (s && isComplete(s)) { setA(s); setI(QUESTIONS.length); }
    } catch { /* nothing saved */ }
  }, []);
  useEffect(() => {
    if (moved.current) top.current?.scrollIntoView({ block: "start" });
  }, [i]);

  const go = (n: number) => { moved.current = true; setI(n); };
  const choose = (v: string) => {
    const next = { ...a, [QUESTIONS[i].id]: v };
    setA(next);
    if (i + 1 >= QUESTIONS.length) try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked: fine */ }
    go(i + 1);
  };
  const restart = () => { try { localStorage.removeItem(KEY); } catch { /* fine */ } setA({}); go(0); };

  if (!result) {
    const q = QUESTIONS[Math.min(i, QUESTIONS.length - 1)];
    return (
      <div ref={top} className="card mx-auto max-w-2xl scroll-mt-24 p-6 sm:p-8">
        <div className="flex items-center justify-between text-sm text-muted">
          <span>Question {i + 1} of {QUESTIONS.length}</span>
          {i > 0 && <button type="button" onClick={() => go(i - 1)} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:text-brand-800"><ArrowLeft className="h-4 w-4" /> Back</button>}
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-brand-50" role="progressbar" aria-valuemin={0} aria-valuemax={QUESTIONS.length} aria-valuenow={i} aria-label="Progress">
          <div className="h-full rounded-full bg-brand-600 transition-all" style={{ width: `${(i / QUESTIONS.length) * 100}%` }} />
        </div>
        <fieldset className="mt-6">
          <legend className="font-display text-xl font-extrabold text-ink sm:text-2xl">{q.title}</legend>
          {q.hint && <p className="mt-2 text-sm text-muted">{q.hint}</p>}
          <div className="mt-5 grid gap-3">
            {q.options.map((o) => (
              <button key={o.value} type="button" onClick={() => choose(o.value)} aria-pressed={a[q.id] === o.value} className={`flex min-h-14 items-center justify-between gap-3 rounded-xl border px-4 py-3 text-left text-[15px] font-medium transition hover:border-brand-400 hover:bg-brand-50 ${a[q.id] === o.value ? "border-brand-500 bg-brand-50 text-brand-800" : "border-line bg-white text-ink"}`}>
                {o.label} <ArrowRight className="h-4 w-4 shrink-0 text-brand-400" />
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    );
  }

  return (
    <div ref={top} className="grid scroll-mt-24 items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
      <div className="space-y-6">
        <section className="card p-6 sm:p-8" aria-labelledby="result-title">
          <p className="text-sm text-muted">Your documents are</p>
          <h2 id="result-title" className="mt-1 font-display text-4xl font-extrabold text-ink sm:text-5xl">{result.score}% ready</h2>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-brand-50"><div className="h-full rounded-full bg-brand-600" style={{ width: `${result.score}%` }} /></div>
          <p className="mt-3 text-sm leading-6 text-muted">This shows how complete your paperwork is. It is not your chance of admission.</p>
          <div className="mt-6 rounded-xl bg-sun-50 p-4">
            <p className="font-bold text-ink">Your route: {result.routeTitle}</p>
            <p className="mt-1 text-sm leading-6 text-ink/80">{result.routeText}</p>
          </div>
        </section>
        <section className="card p-6 sm:p-8">
          <h3 className="font-display text-xl font-extrabold text-ink">{result.steps.length ? "What to do next, in this order" : "You have what most students are missing"}</h3>
          {result.steps.length ? (
            <ol className="mt-5 space-y-5">
              {result.steps.map((s, n) => (
                <li key={s.title} className="flex gap-4">
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${s.urgent ? "bg-sun-400 text-brand-950" : "bg-brand-50 text-brand-700"}`}>{n + 1}</span>
                  <span>
                    <span className="flex flex-wrap items-center gap-2 font-semibold text-ink">{s.title}{s.urgent && <span className="chip bg-sun-100 text-sun-700"><CircleAlert className="h-3.5 w-3.5" /> First</span>}</span>
                    <span className="mt-1 block text-sm leading-6 text-muted">{s.detail}</span>
                  </span>
                </li>
              ))}
            </ol>
          ) : <p className="mt-3 text-sm leading-6 text-muted">Check the dates on the official website and apply.</p>}
          <button type="button" onClick={restart} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800"><RotateCcw className="h-4 w-4" /> Start again</button>
        </section>
      </div>
      <aside className="space-y-6">
        <section className="card p-6">
          <h3 className="font-display text-lg font-extrabold text-ink">Save my plan and tell me when it opens</h3>
          <p className="mb-4 mt-1 text-sm leading-6 text-muted">Free. We send you a message when the scholarship round opens, so you don&apos;t have to search.</p>
          <LeadForm answers={JSON.stringify(a)} alertDefault button="Save my plan" done="Saved. We will write to you when the scholarship round opens. Start with step 1 today." />
        </section>
        <section className="card p-6">
          {result.selfReady ? (
            <>
              <p className="flex items-center gap-2 font-bold text-ink"><CircleCheck className="h-5 w-5 text-leaf-600" /> You can probably do this alone</p>
              <p className="mt-2 text-sm leading-6 text-muted">You are well prepared and applying is free. Pay for help only if you want a second pair of eyes.</p>
            </>
          ) : (
            <>
              <p className="font-bold text-ink">Want someone to go through it with you?</p>
              <p className="mt-2 text-sm leading-6 text-muted">A video call about your documents and a written plan{price ? ` for ${price}` : ""}. Or use our free guides and do it yourself.</p>
            </>
          )}
          <div className="mt-4 flex flex-col gap-2">
            <Link href="/help" className={result.selfReady ? "btn-ghost" : "btn-sun"}>See personal help</Link>
            <Link href="/guides" className="btn-ghost">Read the free guides</Link>
          </div>
        </section>
      </aside>
    </div>
  );
}
