"use client";

import { useState } from "react";
import { CalendarDays, LoaderCircle } from "lucide-react";
import { api } from "@/lib/client";

export function Login({ notice }: { notice?: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/login", "POST", { password });
      window.location.reload();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-6 sm:p-8">
        <CalendarDays className="size-7 text-indigo-400" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold">ניהול משמרות</h1>
        <p className="mt-1 text-sm text-zinc-400">הזינו סיסמה כדי לצפות בסידור</p>
        {notice && (
          <p role="alert" className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">
            האפליקציה עוד לא הוגדרה: {notice}
          </p>
        )}
        <label htmlFor="password" className="mt-6 block text-sm font-medium text-zinc-300">סיסמה</label>
        <input
          id="password"
          type="password"
          dir="ltr"
          autoComplete="current-password"
          autoFocus
          required
          maxLength={200}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={!!error}
          aria-describedby="login-error"
          className="mt-2 h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-base aria-invalid:border-red-500"
        />
        <p id="login-error" role="alert" className="mt-2 min-h-5 text-sm text-red-400">{error}</p>
        <button
          disabled={busy}
          className="mt-2 flex h-11 w-full items-center justify-center rounded-lg bg-zinc-100 text-sm font-semibold text-zinc-900 transition-colors hover:bg-white disabled:opacity-60"
        >
          {busy ? <LoaderCircle className="size-5 animate-spin" aria-label="מתחבר" /> : "כניסה"}
        </button>
      </form>
    </main>
  );
}
