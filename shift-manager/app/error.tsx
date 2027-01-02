"use client";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="grid min-h-dvh place-content-center gap-4 p-6 text-center">
      <h1 className="text-lg font-semibold">טעינת הסידור נכשלה</h1>
      <p className="text-sm text-zinc-400">ייתכן שמסד הנתונים אינו זמין כרגע.</p>
      <button onClick={reset} className="mx-auto h-11 rounded-lg bg-zinc-100 px-5 text-sm font-medium text-zinc-900 hover:bg-white">
        ניסיון נוסף
      </button>
    </main>
  );
}
