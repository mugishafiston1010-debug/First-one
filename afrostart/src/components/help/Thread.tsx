type M = { id: string; fromTeam: boolean; system: boolean; body: string; createdAt: Date };
const when = (d: Date) => `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** Messages of one order. `mine` tells whose side is on the right. */
export function Thread({ messages, mine, other }: { messages: M[]; mine: "team" | "customer"; other: string }) {
  if (!messages.length) return <p className="text-sm text-muted">No messages yet.</p>;
  return (
    <ul className="space-y-3">
      {messages.map((m) => {
        const own = (mine === "team") === m.fromTeam;
        if (m.system) return <li key={m.id} className="border-l-2 border-brand-200 pl-3 text-sm text-muted"><span className="block text-ink">{m.body}</span><span className="text-xs">{when(m.createdAt)}</span></li>;
        return (
          <li key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-6 ${own ? "ml-auto bg-brand-600 text-white" : "bg-brand-50 text-ink"}`}>
            <span className={`block text-xs font-semibold ${own ? "text-white/80" : "text-brand-700"}`}>{own ? "You" : other}</span>
            <span className="whitespace-pre-line break-words">{m.body}</span>
            <span className={`mt-1 block text-xs ${own ? "text-white/75" : "text-muted"}`}>{when(m.createdAt)}</span>
          </li>
        );
      })}
    </ul>
  );
}
