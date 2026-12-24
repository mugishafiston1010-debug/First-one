"use client";
import { useEffect, useState } from "react";

const KEY = "afs_from";
const clean = (v: string | null) => (v && /^[\w-]{1,40}$/.test(v) ? v : "");

/** Remembers ?from=... from a shared link for this visit, so the team knows which group or friend works. */
export function CaptureSource() {
  useEffect(() => {
    const v = clean(new URLSearchParams(window.location.search).get("from"));
    try { if (v) sessionStorage.setItem(KEY, v); } catch { /* storage blocked: fine */ }
  }, []);
  return null;
}

export function SourceField() {
  const [v, setV] = useState("");
  useEffect(() => {
    let s = clean(new URLSearchParams(window.location.search).get("from"));
    try { s ||= clean(sessionStorage.getItem(KEY)); } catch { /* storage blocked: fine */ }
    setV(s);
  }, []);
  return <input type="hidden" name="source" value={v} readOnly />;
}
