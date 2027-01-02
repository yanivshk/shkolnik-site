"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";

/** חלון: גיליון תחתון בטלפון, ממורכז במחשב. dialog מקורי מטפל בפוקוס וב-Esc. */
export function Sheet({ title, subtitle, onClose, children }: {
  title: string; subtitle?: string; onClose: () => void; children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    if (!el.open) el.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      el.close();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="mx-auto mt-auto mb-0 w-full max-w-full rounded-t-2xl border border-zinc-800 bg-zinc-900 text-zinc-100 sm:my-auto sm:max-w-md sm:rounded-2xl"
    >
      <div className="flex max-h-[80dvh] flex-col p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-zinc-400">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label="סגירה" className="-m-1.5 grid size-10 shrink-0 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100">
            <X className="size-5" />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
