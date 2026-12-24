import "server-only";
import { after } from "next/server";
import { SITE_URL } from "./site";

/** Telegram message to the team. Optional: without the two variables nothing is sent. Never slows or breaks a page. */
export function notifyTeam(text: string, path = "") {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_ADMIN_CHAT_ID;
  if (!token || !chat) return;
  after(async () => {
    try {
      const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chat, text: path ? `${text}\n${SITE_URL}${path}` : text, disable_web_page_preview: true }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!r.ok) console.error("notifyTeam failed:", r.status);
    } catch (e) {
      console.error("notifyTeam failed:", e instanceof Error ? e.message : "unknown error");
    }
  });
}
