"use client";

import { setMenuCover } from "@/lib/menu-cover";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ShareButton } from "@/components/share-button";
import { ScrollTrack } from "@/components/scroll-track";
import { HomePill } from "@/components/home-pill";

/** כל דפי האתר (רשימה שטוחה — משמשת גם את כפתור השיתוף לשם הדף) */
export const MENU = [
  { href: "/hebrew-calendar", label: "לוח שנה עברי" },
  { href: "/sea", label: "ים, רוח, גלים" },
  { href: "/rain", label: "גשם גשם מטפטף" },
  { href: "/sports-tables", label: "טבלאות ספורט" },
  { href: "/funds", label: "קרנות השתלמות" },
  { href: "/kupot-gemel", label: "קופות גמל" },
  { href: "/pension", label: "פנסיה - ביטוח מנהלים" },
  { href: "/shopping", label: "קניות" },
  { href: "/salary-calculator", label: "מחשבון מברוטו לנטו" },
  { href: "/savings-calculator", label: "מחשבון חיסכון" },
  { href: "/loan-calculator", label: "מחשבון הלוואה" },
  { href: "/maze-munch", label: "Paci" },
  { href: "/space-invasion", label: "פלישת חלל" },
  { href: "/galgal", label: "גאלגאל" },
  { href: "/highway", label: "כביש מהיר" },
  { href: "/circuit", label: "אליפות המסלול" },
  { href: "/gold-cave", label: "מערת הזהב" },
  { href: "/neon-storm", label: "סערת ניאון" },
  { href: "/vortex", label: "מערבולת" },
  { href: "/ai-tools", label: "כלי AI" },
  { href: "/support-tools", label: "כלי תמיכה" },
  { href: "/articles", label: "מאמרים" },
  { href: "/yaniv-shkolnik", label: "יניב שקולניק" },
  { href: "/tomer-shkolnik", label: "תומר שקולניק" },
  { href: "/guy-shkolnik", label: "גיא שקולניק" },
  { href: "/noa-shkolnik", label: "נועה שקולניק" },
];

/* ---------- מסך האריחים ---------- */

const ICON: Record<string, string> = {
  "/rain": "M7 14h10a4 4 0 0 0 .6-8A6 6 0 0 0 6 5.5 4.3 4.3 0 0 0 7 14zM8 17l-1 3M12 17l-1 3M16 17l-1 3",
  "/sea": "M2 15c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 19c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M12 3v6M9 6l3-3 3 3",
  "/hebrew-calendar": "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4",
  "/sports-tables": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3c3 3 3 15 0 18M3 12h18",
  "/funds": "M4 20V10M10 20V4M16 20v-7M22 20H2",
  "/kupot-gemel": "M12 2v20M17 6H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  "/pension": "M12 3 3 8v2h18V8zM5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18",
  "/shopping": "M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2M10 20h.01M17 20h.01",
  "/ai-tools": "M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6",
  "/support-tools": "M3 4h18v12H3zM8 20h8M12 16v4M9 9l2 2 4-4",
  "/articles": "M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
  "/maze-munch": "M6 11h4M8 9v4M15 12h.01M18 10h.01M17.3 5H6.7A4 4 0 0 0 2.8 8.5L2 15a3 3 0 0 0 5.4 2L9 15h6l1.6 2a3 3 0 0 0 5.4-2l-.8-6.5A4 4 0 0 0 17.3 5z",
  "/space-invasion": "M12 3l2 4h-4l2-4zM9 7h6v4H9zM6 11h12l2 4H4l2-4zM8 15v3M16 15v3M12 15v5",
  "/galgal": "M12 14l-3 6h6l-3-6zM12 14V9M4 6l3 2 2-3M20 6l-3 2-2-3M7 13c-2-1-3-3-3-5M17 13c2-1 3-3 3-5",
  "/highway": "M8 21l2.5-18M16 21l-2.5-18M12 5v2.5M12 11v2.5M12 17v2.5",
  "/circuit": "M5 21V4M5 4h13l-2.5 4 2.5 4H5M9 4v8M13 4v8M5 8h13",
  "/gold-cave": "M3 20h18M5 20l4-11 3 5 2-3 5 9M9 9V5M7 7h4M15.5 6.5a1.5 1.5 0 1 0 0-.01",
  "/neon-storm": "M12 3l3 7 6 5-6-1-1 4h-4l-1-4-6 1 6-5zM12 20v1.5M9 19l-1 2M15 19l1 2",
  "/vortex": "M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0M12 12m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M12 3v4M21 12h-4",
  "/salary-calculator": "M5 3h14v18H5zM8 7h8M8 11h2M12 11h2M16 11h0M8 15h2M12 15h2M8 18h6",
  "/savings-calculator": "M12 3v2M7 8.5C7 6.6 9.2 5 12 5s5 1.6 5 3.5M5 12a7 5 0 0 0 14 0 7 5 0 0 0-14 0zM5 12v4c0 2.8 3.1 5 7 5s7-2.2 7-5v-4",
  "/loan-calculator": "M3 21h18M4 10h16M12 3l8 5H4zM6 10v8M10 10v8M14 10v8M18 10v8",
};
const PERSON = "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6";

/** גוונים עדינים לכל נושא (רקע, צבע אייקון/טקסט, זוהר) */
type Tint = { bg: string; ink: string; glow: string };
const TINT: Record<string, Tint> = {
  weather: { bg: "#e7f1fb", ink: "#2f6fb3", glow: "rgba(47,111,179,.35)" },
  cal: { bg: "#efeafb", ink: "#6f55c2", glow: "rgba(111,85,194,.32)" },
  sport: { bg: "#fbe9ec", ink: "#c0475b", glow: "rgba(192,71,91,.30)" },
  money: { bg: "#e5f5ee", ink: "#2c8f66", glow: "rgba(44,143,102,.32)" },
  shop: { bg: "#fbf2d9", ink: "#a8800a", glow: "rgba(185,140,0,.32)" },
  tools: { bg: "#ebebfb", ink: "#5656c8", glow: "rgba(86,86,200,.30)" },
  family: { bg: "#f6e9ef", ink: "#a2466c", glow: "rgba(162,70,108,.28)" },
  games: { bg: "#fdeee0", ink: "#c2620c", glow: "rgba(194,98,12,.30)" },
  calc: { bg: "#e3f4f6", ink: "#1f7a8c", glow: "rgba(31,122,140,.30)" },
};

const HINT: Record<string, string> = {
  "/rain": "מכ״ם ותחזית", "/sea": "גלים ורוח", "/hebrew-calendar": "חגים ופרשה", "/sports-tables": "ליגות ותוצאות",
  "/funds": "תשואות", "/kupot-gemel": "כל הסוגים", "/pension": "דירוג", "/shopping": "איפה הכי זול",
  "/ai-tools": "כלים חינמיים", "/maze-munch": "משחק מבוך", "/salary-calculator": "מדרגות 2026", "/savings-calculator": "ריבית דריבית", "/loan-calculator": "שפיצר וקרן שווה", "/space-invasion": "משחק יריות", "/galgal": "להקות צוללות", "/highway": "עקיפות וניטרו", "/circuit": "3 הקפות מול 3 מתחרים", "/gold-cave": "משחק הרפתקאות", "/neon-storm": "יריות מעל עיר ניאון", "/vortex": "יריות במנהרה הולוגרפית", "https://calendar.2net.co.il/": "באתר 2net", "/support-tools": "השתלטות מרחוק", "/articles": "פרופילים וכתבות",
};

/** השהיות כניסה לקבוצות (לא אחידות — מתקצרות, כמו בתנועה טבעית); סך הכול פחות מ-200ms */
const STAGGER = [0, 40, 75, 105, 130, 150, 165, 178, 188];

const label = (href: string) => MENU.find((m) => m.href === href)?.label ?? href;
/** אריח לקישור חיצוני: name — שם האריח (אינו דף באתר, ולכן אינו ב-MENU) */
const GROUPS: { title: string; tint: string; items: { href: string; tint?: string; name?: string; external?: boolean }[] }[] = [
  { title: "מזג אוויר ולוח שנה", tint: "weather", items: [{ href: "/rain" }, { href: "/sea" }, { href: "https://calendar.2net.co.il/", tint: "cal", name: "לוח שנה עברי", external: true }] },
  { title: "ספורט", tint: "sport", items: [{ href: "/sports-tables" }] },
  { title: "כסף וחיסכון", tint: "money", items: [{ href: "/funds" }, { href: "/kupot-gemel" }, { href: "/pension" }, { href: "/shopping", tint: "shop" }] },
  { title: "מחשבונים", tint: "calc", items: [{ href: "/salary-calculator" }, { href: "/savings-calculator" }, { href: "/loan-calculator" }] },
  { title: "משחקים", tint: "games", items: [{ href: "/maze-munch" }, { href: "/space-invasion" }, { href: "/galgal" }, { href: "/highway" }, { href: "/circuit" }, { href: "/gold-cave" }, { href: "/neon-storm" }, { href: "/vortex" }] },
  { title: "כלים", tint: "tools", items: [{ href: "/ai-tools" }, { href: "/support-tools" }] },
  { title: "משפחת שקולניק", tint: "family", items: [{ href: "/articles" }, { href: "/yaniv-shkolnik" }, { href: "/tomer-shkolnik" }, { href: "/guy-shkolnik" }, { href: "/noa-shkolnik" }] },
];

function Ico({ d, className }: { d: string; className: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
}

/** כפתור תפריט (☰) שפותח מסך אריחים מלא: כל הדפים לפי נושא, הדף הנוכחי מסומן. יציאה: "לעמוד הבית", כפתור הבית, Escape או מעבר לדף */
/** גוף התפריט (כל האריחים) — ממוזכר: לא נבנה מחדש בכל שינוי מצב של הגרירה, כדי שתחילת המשיכה תהיה מיידית */
const MenuBody = memo(function MenuBody({ navRef, path, onPick }: { navRef: React.RefObject<HTMLElement | null>; path: string; onPick: () => void }) {
  return (
    <nav ref={navRef} className="menu-nav relative mx-auto max-w-xl px-4 pb-28" style={{ paddingTop: "calc(16px + env(safe-area-inset-top, 0px))" }}>
      <div className="menu-group mb-4 flex items-center justify-between gap-2" style={{ ["--d" as string]: "0ms" }}>
        <a href="/" className="flex items-center gap-2 text-[15px] font-bold text-royal">
          <Ico d="M5 12h14M13 6l6 6-6 6" className="h-4 w-4" />
          לעמוד הבית
        </a>
        {/* בית ושיתוף: קפסולה אחת, מרווח נוח ומפריד דק ביניהם */}
        <span className="flex items-center gap-2.5 rounded-[20px] bg-white/70 p-1.5 shadow-[0_10px_24px_-18px_rgba(19,48,110,.7)] ring-1 ring-royal/10">
          <ShareButton className="h-11 w-11" look="rounded-[15px] bg-white text-royal shadow-[inset_0_0_0_1px_rgba(29,74,168,.12)]" />
          <span className="h-7 w-px bg-gradient-to-b from-transparent via-royal/25 to-transparent" aria-hidden />
          <a href="/" aria-label="מסך הבית" className="grid h-11 w-11 place-items-center rounded-[15px] bg-white text-royal shadow-[inset_0_0_0_1px_rgba(29,74,168,.12)]">
            <Ico d="M3 11 12 4l9 7v9H3zM9 20v-6h6v6" className="h-[26px] w-[26px]" />
          </a>
        </span>
      </div>

      {GROUPS.map((g, gi) => {
        const gt = TINT[g.tint];
        return (
          <section key={g.title} className="menu-group mb-5" aria-label={g.title} style={{ ["--d" as string]: `${STAGGER[Math.min(gi + 1, STAGGER.length - 1)]}ms` }}>
            <h2 className={`mb-3 flex items-center gap-2 px-1 font-black ${g.tint === "family" ? "text-[17px]" : "text-[26px] leading-tight"}`} style={{ color: gt.ink }}>
              {g.title}
              <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, transparent, ${gt.glow})` }} />
              <span className="text-[13px] font-bold text-faint">{g.items.length}</span>
            </h2>
            <div className="grid grid-cols-3 gap-3">
              {g.items.map((it) => {
                const t = TINT[it.tint ?? g.tint];
                const cur = path === it.href;
                return (
                  <a
                    key={it.href}
                    href={it.href}
                    // קישור חיצוני נפתח בלשונית חדשה — התפריט נשאר פתוח, כך שבחזרה לאתר רואים אותו
                    onClick={() => { if (!it.external) onPick(); }}
                    {...(it.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    aria-current={cur ? "page" : undefined}
                    className={`tile tile-light tile-raised relative flex min-h-[140px] flex-col justify-between overflow-hidden rounded-[22px] p-3 ${cur ? "tile-cur" : ""}`}
                    style={{ ["--ink" as string]: t.ink, ["--tint" as string]: t.bg, ["--glow" as string]: t.glow }}
                  >
                    <span className="tile-shine" aria-hidden />
                    <span className="flex items-start justify-between">
                      <span className="tile-orb grid h-12 w-12 place-items-center rounded-2xl"><Ico d={ICON[it.href] ?? (it.external ? ICON["/hebrew-calendar"] : PERSON)} className="h-6 w-6" /></span>
                      {cur ? <span className="rounded-full bg-gold px-1.5 py-0.5 text-[9.5px] font-black text-navy">כאן</span> : <span className="tile-arrow text-[13px]" aria-hidden>↖</span>}
                    </span>
                    <span className="relative">
                      <span className="block text-[17.5px] font-black leading-[1.15] text-ink">{it.name ?? label(it.href)}</span>
                      {HINT[it.href] && <span className="tile-hint mt-1 inline-flex items-center gap-1 text-[11.5px] font-bold"><span className="tile-dot" />{HINT[it.href]}</span>}
                    </span>
                  </a>
                );
              })}
            </div>
          </section>
        );
      })}
    </nav>
  );
});


export function SiteMenu({ large = false, edgeHandle = true, button = true }: {
  /** כפתור גדול ובולט יותר */ large?: boolean;
  /** ידית משיכה ("תריס") בצד שמאל: גוררים ימינה והתפריט נפתח יחד עם האצבע — פעילה כברירת מחדל בכל העמודים */ edgeHandle?: boolean;
  /** כפתור התפריט בשורה העליונה (בעמוד הבית — בלי כפתור, רק התריס) */ button?: boolean;
} = {}) {
  const [open, setOpen] = useState(false);
  // shown: מצב הכניסה/יציאה של האנימציה (התפריט נשאר מורכב בזמן היציאה)
  const [shown, setShown] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openMenu = () => {
    if (scroller.current) delete scroller.current.dataset.via;
    // פתיחה מחדש באמצע יציאה: מבטלים את ההסרה וממשיכים מהמצב הנוכחי (מעבר CSS מתהפך באמצע)
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    if (open) setShown(true); else setOpen(true);
  };
  /* ---------- "תריס" = צעד אחד אחורה: בתוך אריח → התפריט הראשי; מהתפריט הראשי → עמוד הבית ---------- */
  const router = useRouter();
  const openRef = useRef(false);
  useEffect(() => { openRef.current = open; }, [open]);
  // כשהתפריט נפתח (או נגרר) הוא מכסה את העמוד — עוצרים את אנימציות העמוד שמתחת דרך ה-API (בלי חישוב סגנון מחדש),
  // וממשיכים אותן כשהתפריט נסגר. כך הגרירה עצמה חלקה יותר והסוללה נחסכת
  const paused = useRef<Animation[]>([]);
  // רשימת האנימציות בעמוד נאספת מראש (אחרי הטעינה ומדי כמה שניות) — כדי שהעצירה במגע הראשון תהיה מיידית
  const animCache = useRef<Animation[]>([]);
  useEffect(() => {
    if (typeof document.getAnimations !== "function") return;
    const collect = () => { animCache.current = document.getAnimations(); };
    const t = setTimeout(collect, 1500), iv = setInterval(collect, 4000);
    return () => { clearTimeout(t); clearInterval(iv); };
  }, []);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausePage = useCallback(() => {
    if (resumeTimer.current) { clearTimeout(resumeTimer.current); resumeTimer.current = null; }
    if (paused.current.length || typeof document.getAnimations !== "function") return;
    paused.current = (animCache.current.length ? animCache.current : document.getAnimations()).filter((an) => {
      const t = (an.effect as KeyframeEffect | null)?.target as Element | null;
      return an.playState === "running" && !!t && !t.closest(".tiles-root, .edge-handle, .menu-edge, .scroll-cue");
    });
    for (const an of paused.current) an.pause();
  }, []);
  // ממשיכים את אנימציות העמוד רק אחרי שהתריס נח — לא באותו פריים שבו הוא מסיים לזוז
  const resumeLater = useCallback(() => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => { resumeTimer.current = null; resumePageRef.current(); }, 260);
  }, []);
  const resumePage = useCallback(() => { for (const an of paused.current) { try { an.play(); } catch { /* ignore */ } } paused.current = []; }, []);
  const pausePageRef = useRef(pausePage); pausePageRef.current = pausePage;
  const resumePageRef = useRef(resumePage); resumePageRef.current = resumePage;
  useEffect(() => { setMenuCover(open); }, [open]);
  useEffect(() => { if (open) { pausePage(); if (onSubpage()) router.prefetch("/"); } else resumeLater(); }, [open, pausePage, resumeLater, router]); // באריח: עמוד הבית נטען מראש — החזרה דרך התריס מיידית
  useEffect(() => () => resumePage(), [resumePage]);
  const onSubpage = () => (location.pathname.replace(/\/$/, "") || "/") !== "/";
  const goHome = useCallback(() => router.push("/"), [router]);
  const closeMenu = useCallback(() => { setShown(false); closeTimer.current = setTimeout(() => { viaDrag.current = false; setOpen(false); }, 200); }, []);
  useEffect(() => {
    if (!open || viaDrag.current) return;
    // פריים אחד במצב "סגור" ואז מעבר למצב "פתוח" — כך הכניסה מונפשת
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
    return () => cancelAnimationFrame(id);
  }, [open]);
  /* ---------- ידית המשיכה: מעקב 1:1 אחרי האצבע, ובשחרור — השלמה או חזרה לפי מרחק ומהירות ---------- */
  const [mounted, setMounted] = useState(false);
  // עם ידית משיכה: התפריט נבנה מראש (מוסתר) אחרי הטעינה — כדי שהגרירה תגיב מהפיקסל הראשון, בלי השהיית בנייה
  const [premount, setPremount] = useState(false);
  useEffect(() => {
    setMounted(true);
    if (!edgeHandle) return;
    const t = setTimeout(() => setPremount(true), 700);
    return () => clearTimeout(t);
  }, [edgeHandle]);
  const viaDrag = useRef(false);
  // הגענו לעמוד הבית ב"אחורה" מתוך אריח — פותחים את תפריט האריחים (במקום להשאיר את עמוד הבית החשוף)
  useEffect(() => {
    if (!edgeHandle || (location.pathname.replace(/\/$/, "") || "/") !== "/") return;
    const take = (k: string) => { try { const v = Number(sessionStorage.getItem(k) || 0); sessionStorage.removeItem(k); return v; } catch { return 0; } };
    const check = (cameBack: boolean) => {
      const spa = take("sb-open-menu"), doc = take("sb-left-tile");
      const fresh = (v: number) => v > 0 && Date.now() - v < 5000;
      if (fresh(spa) || (cameBack && fresh(doc))) { viaDrag.current = false; setOpen(true); setShown(true); }
    };
    const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
    check(nav?.type === "back_forward");
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) check(true); };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, [edgeHandle]);
  // זמן המחווה האחרונה על התריס / פתיחת התפריט — באייפון גרירה מקצה המסך מפעילה גם את "אחורה" של הדפדפן;
  // "אחורה" שמגיע כחלק מאותה מחווה לא אמור להוביל לעמוד הבית
  const lastGesture = useRef(0);
  // החלקה אחורה של הדפדפן (למשל מקצה המסך באייפון) בתוך אריח: קודם פותחת את התפריט הראשי, ורק אחר כך חוזרת לעמוד הבית.
  // מוסיפים רשומת היסטוריה "שומרת" לאותה כתובת; כשהיא נשלפת — פותחים את התפריט במקום לעזוב את העמוד.
  useEffect(() => {
    if (!edgeHandle || !onSubpage()) return;
    const here = location.pathname;
    const guard = () => { if (location.pathname === here && !history.state?.sbGuard) history.pushState({ ...(history.state ?? {}), sbGuard: 1 }, "", location.href); };
    const t = setTimeout(guard, 300);
    const onPop = () => {
      if (location.pathname !== here) {
        // הדפדפן יצא מהאריח לעמוד הבית בעצמו (באייפון: החלקה מקצה המסך / גרירת התריס, כשרשומת השמירה דולגה) —
        // מסמנים לעמוד הבית לפתוח מיד את תפריט האריחים: צעד אחד אחורה מאריח = התפריט הראשי, תמיד
        const toHome = (location.pathname.replace(/\/$/, "") || "/") === "/";
        if (toHome && (!openRef.current || g.current || Date.now() - lastGesture.current < 1500)) {
          try { sessionStorage.setItem("sb-open-menu", String(Date.now())); } catch { /* ignore */ }
        }
        return;
      }
      if (history.state?.sbGuard) return;
      if (g.current || Date.now() - lastGesture.current < 1500) { setTimeout(guard, 60); return; } // חלק מגרירת התריס — נשארים בתפריט
      if (openRef.current) { setTimeout(() => router.push("/"), 40); return; } // אחרי שהנתב של Next מסיים לטפל בחזרה
      // באמצע משחק (שליטה במגע פעילה) — לא פותחים תפריט מעל המשחק; רק מחזירים את הרשומה השומרת
      if (!document.documentElement.classList.contains("game-touch")) { viaDrag.current = false; setOpen(true); }
      setTimeout(guard, 60);
    };
    // יציאה מהאריח במעבר דף מלא (למשל "אחורה" של הדפדפן לעמוד הבית) — רושמים; עמוד הבית יבדוק שהגיע ב"אחורה"
    const onHide = () => {
      if (!openRef.current || g.current || Date.now() - lastGesture.current < 1500) {
        try { sessionStorage.setItem("sb-left-tile", String(Date.now())); } catch { /* ignore */ }
      }
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("pagehide", onHide);
    return () => { clearTimeout(t); window.removeEventListener("popstate", onPop); window.removeEventListener("pagehide", onHide); };
  }, [edgeHandle, router]);
  const backdrop = useRef<HTMLDivElement>(null);
  const navEl = useRef<HTMLElement>(null);
  const edgeEl = useRef<HTMLDivElement>(null);
  const handleEl = useRef<HTMLButtonElement>(null); // ידית פתיחה (צמודה לשמאל המסך)
  const closeEl = useRef<HTMLButtonElement>(null); // ידית סגירה (צמודה לימין התפריט הפתוח)
  /** mode: open — גוררים ימינה מהקצה השמאלי; close — גוררים שמאלה את התפריט הפתוח (תריס שנסגר מימין לשמאל) */
  const g = useRef<{ mode: "open" | "close"; id: number; x0: number; x: number; t: number; t0: number; v: number; W: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  /** היסט התפריט לפי מיקום האצבע: 0 = פתוח לגמרי, −W = סגור לגמרי. מעבר לקצוות — "גומייה" עם התנגדות */
  const rubber = (d: number) => 40 * (1 - 1 / (d / 160 + 1));
  const offsetOf = (x: number) => {
    const s = g.current!; const raw = s.mode === "open" ? x - s.W : x - s.x0;
    return raw > 0 ? rubber(raw) : raw < -s.W ? -s.W - rubber(-s.W - raw) : raw;
  };
  const curTx = useRef(0);
  const groupsEl = useRef<HTMLElement[]>([]);
  const willOpen = useRef<boolean | null>(null);
  /**
   * כתיבה ישירה ל-DOM (בלי רינדור), רק transform ו-opacity:
   * התפריט זז עם האצבע; התוכן שבתוכו מפגר מעט אחריו (פרלקסה) והקבוצות נכנסות בזו אחר זו לפי ההתקדמות;
   * הרקע מתכהה; "תפר" זהב זוהר בקצה התפריט; הידית נמתחת ומאירה כשהשחרור יפתח.
   */
  type Sink = Map<HTMLElement, Record<string, string>>;
  /** כותב ישר ל-DOM — או, עם sink, רק אוסף את הערכים (לבניית אנימציית שחרור שרצה על מעבד הגרפיקה) */
  const applyTx = (tx: number, sink?: Sink) => {
    const s = g.current; if (!s) return;
    if (!sink) curTx.current = tx;
    const put = (el: HTMLElement | null | undefined, prop: "transform" | "opacity", val: string) => {
      if (!el) return;
      if (sink) { const r = sink.get(el) ?? {}; r[prop] = val; sink.set(el, r); } else el.style[prop] = val;
    };
    const p = Math.max(0, Math.min(1, 1 + tx / s.W)), q = 1 - p, over = Math.max(0, tx);
    put(scroller.current, "transform", `translate3d(${tx}px,0,0)`);
    put(backdrop.current, "opacity", String(0.42 * p));
    // תוכן התפריט זז יחד איתו כגוש אחד (בלי פרלקסה ובלי כניסה מדורגת של קבוצות בזמן גרירה — חוסך ציור מחדש בכל פריים)
    // קצה התפריט: דהייה פנימית (התוכן נגמר ברכות), קו זהב דק, וצל שהתפריט מטיל על העמוד
    if (edgeEl.current) {
      put(edgeEl.current, "transform", `translate3d(${s.W + tx}px,0,0)`);
      const [, seam, shade] = edgeEl.current.children as unknown as HTMLElement[];
      put(seam, "opacity", String(Math.min(1, Math.sin(Math.PI * Math.min(p, 1)) * 0.75 + (over > 0 ? 0.2 : 0))));
      put(shade, "opacity", String(Math.min(1, 0.25 + p * 1.2)));
      put(edgeEl.current, "opacity", p > 0.004 && p < 0.999 || over > 0 ? "1" : "0");
    }
    // הלשונית צמודה לקצה התפריט (גם במשיכה מעבר לסוף — אז היא "נמעכת" מעט)
    if (s.mode === "open" && handleEl.current) {
      put(handleEl.current, "transform", `translate3d(${Math.max(0, s.W + tx)}px,0,0) scaleX(${over > 0 ? Math.max(0.86, 1 - over / 300) : 1})`);
      if (!sink) handleEl.current.style.setProperty("--pull", String(Math.min(1, p * 2)));
    }
    if (s.mode === "close" && closeEl.current) {
      put(closeEl.current, "transform", `translate3d(${Math.min(0, tx)}px,0,0)`);
      if (!sink) closeEl.current.style.setProperty("--pull", String(Math.min(1, q * 2)));
    }
  };
  const setPos = (x: number) => { const s = g.current; if (!s) return; s.x = x; applyTx(offsetOf(x)); };
  useLayoutEffect(() => { if (g.current && !springRaf.current) setPos(g.current.x); });
  const clearStyles = () => {
    for (const el of [scroller.current, handleEl.current, closeEl.current, backdrop.current, navEl.current, edgeEl.current, ...groupsEl.current]) if (el) { el.style.transition = ""; el.style.transform = ""; el.style.opacity = ""; }
    if (edgeEl.current) for (const el of Array.from(edgeEl.current.children) as HTMLElement[]) el.style.opacity = "";
    handleEl.current?.style.removeProperty("--pull"); closeEl.current?.style.removeProperty("--pull");
    handleEl.current?.classList.remove("will-open", "dragging"); closeEl.current?.classList.remove("will-open", "dragging");
  };
  /**
   * שחרור: קפיץ פיזיקלי שממשיך את מהירות האצבע. המסלול מחושב מראש ומנוגן כאנימציית transform/opacity
   * שרצה על מעבד הגרפיקה — כך היא נשארת חלקה גם כשהעמוד שמתחת "מתעורר" (אנימציות, ניווט) באותו רגע.
   */
  const springRaf = useRef(0);
  const settleAnims = useRef<Animation[]>([]);
  const settle = (targetTx: number, v0: number, done: () => void) => {
    const s = g.current; if (!s) return done();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const k = reduce ? 900 : 380, c = reduce ? 60 : 2 * Math.sqrt(k) * 0.88; // מעט פחות מריסון קריטי — נחיתה רכה עם "נשימה" קטנה
    let x = curTx.current, v = reduce ? 0 : Math.max(-6000, Math.min(6000, v0 * 1000));
    // סימולציה מראש ב-240 צעדים לשנייה, דגימה כל 1/60 שנייה
    const xs = [x];
    for (let f = 0; f < 180; f++) {
      for (let i = 0; i < 4; i++) { const h = 1 / 240, acc = -k * (x - targetTx) - c * v; v += acc * h; x += v * h; }
      if (x < -s.W - 2) { x = -s.W; v = 0; } // לא עוברים את הקצה הסגור
      xs.push(x);
      if (Math.abs(x - targetTx) < 0.4 && Math.abs(v) < 12) break;
    }
    xs[xs.length - 1] = targetTx;
    const finish = () => {
      for (const a of settleAnims.current) a.cancel();
      settleAnims.current = [];
      applyTx(targetTx); springRaf.current = 0; done();
    };
    springRaf.current = 1;
    if (xs.length < 3 || typeof Element.prototype.animate !== "function") { finish(); return; }
    // מסגרות מפתח לכל אלמנט
    const frames = new Map<HTMLElement, Record<string, string>[]>();
    for (const tx of xs) {
      const sink: Sink = new Map(); applyTx(tx, sink);
      for (const [el, st] of sink) { const arr = frames.get(el) ?? []; arr.push(st); frames.set(el, arr); }
    }
    const duration = (xs.length - 1) * (1000 / 60);
    settleAnims.current = [];
    for (const [el, kf] of frames) {
      if (kf.length !== xs.length) continue;
      settleAnims.current.push(el.animate(kf as Keyframe[], { duration, easing: "linear", fill: "forwards" }));
    }
    const main = settleAnims.current[0];
    if (!main) { finish(); return; }
    curTx.current = targetTx;
    main.finished.then(finish, () => {});
  };
  const begin = (mode: "open" | "close", e: React.PointerEvent) => {
    if (g.current) return false;
    e.preventDefault();
    willOpen.current = null;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; }
    lastGesture.current = Date.now();
    g.current = { mode, id: e.pointerId, x0: e.clientX, x: e.clientX, t: e.timeStamp, t0: e.timeStamp, v: 0, W: window.innerWidth, moved: false };
    groupsEl.current = scroller.current ? Array.from(scroller.current.querySelectorAll<HTMLElement>(".menu-group")) : [];
    // התחלה מיידית, בלי שום עדכון מצב של React: התפריט כבר בנוי ומצויר מראש מחוץ למסך — רק מזיזים אותו
    const sc = scroller.current;
    if (sc) { sc.classList.remove("tiles-idle"); sc.dataset.state = "drag"; sc.dataset.via = "drag"; sc.style.transition = "none"; }
    (mode === "open" ? handleEl.current : closeEl.current)?.classList.add("dragging");
    setMenuCover(true);
    pausePageRef.current(); // מיד במגע: עוצרים את אנימציות העמוד (רשימה מוכנה מראש — זול)
    setPos(e.clientX);
    return true;
  };
  const onHandleDown = (e: React.PointerEvent) => {
    if (!begin("open", e)) return;
    viaDrag.current = true;
  };
  const onCloseDown = (e: React.PointerEvent) => { begin("close", e); };
  const onDragMove = (e: React.PointerEvent) => {
    const s = g.current; if (!s || s.id !== e.pointerId) return;
    const native = e.nativeEvent as PointerEvent;
    const pts = native.getCoalescedEvents?.().length ? native.getCoalescedEvents() : [native];
    for (const pt of pts) {
      const now = pt.timeStamp || e.timeStamp, x = pt.clientX, dt = Math.max(1, now - s.t);
      s.v = 0.7 * ((x - s.x) / dt) + 0.3 * s.v; // מהירות (פיקסלים למילישנייה), מוחלקת
      s.x = x; s.t = now;
    }
    if (Math.abs(s.x - s.x0) > 6) s.moved = true;
    setPos(s.x);
    // משוב סף: הידית מאירה (ורטט קצר בטלפונים שתומכים) כשהשחרור כבר יפתח/יסגור
    // סף עם היסטרזיס: נדלק מעל 50%, נכבה רק מתחת ל-42% — בלי הבהובים סביב הסף
    const prog = s.mode === "open" ? s.x / s.W : -(s.x - s.x0) / s.W;
    const will = willOpen.current ? prog > 0.42 : prog > 0.5;
    if (will !== willOpen.current) {
      if (willOpen.current !== null && will) navigator.vibrate?.(8);
      willOpen.current = will;
      (s.mode === "open" ? handleEl.current : closeEl.current)?.classList.toggle("will-open", will);
    }
  };
  /** סגירה מלאה: מסתירים מיד (התפריט כבר מחוץ למסך) ורק אחר כך מנקים את ההיסט — בלי הבזק */
  const finishClosed = () => {
    const wasOpen = openRef.current;
    g.current = null; viaDrag.current = false;
    const sc = scroller.current;
    if (wasOpen) { setShown(false); setOpen(false); } // נסגר תפריט שהיה פתוח — React מחזיר אותו למצב מנוחה
    else if (sc) { sc.dataset.state = "closed"; sc.classList.add("tiles-idle"); resumeLater(); } // הציצה חזרה — רק מחזירים את ה-DOM
    if (sc) delete sc.dataset.via;
    setMenuCover(false);
    requestAnimationFrame(() => requestAnimationFrame(clearStyles));
  };
  const finishOpen = () => { lastGesture.current = Date.now(); g.current = null; clearStyles(); viaDrag.current = true; setOpen(true); setShown(true); };
  const onDragUp = (e: React.PointerEvent) => {
    const s = g.current; if (!s || s.id !== e.pointerId) return;
    suppressClick.current = true;
    const now = e.timeStamp, fresh = now - s.t > 120 ? 0 : s.v;
    const dx = s.x - s.x0, avg = dx / Math.max(1, now - s.t0);
    if (s.mode === "open") {
      // הקשה, יותר מחצי מסך (בלי משיכה חזרה), או הטלה מהירה ימינה → נפתח עד הסוף. אחרת — חוזר
      // הטלה מהירה מכריעה בכל מקום; אחרת — לפי הסף (עם ההיסטרזיס של המשוב)
      const complete = !s.moved || (Math.abs(fresh) > 0.4 ? fresh > 0 : (willOpen.current ?? s.x / s.W > 0.5)) || (dx > 40 && avg > 0.5 && fresh > -0.2);
      settle(complete ? 0 : -s.W, complete ? Math.max(fresh, 0) : Math.min(fresh, 0), complete ? finishOpen : finishClosed);
    } else {
      // הקשה, יותר מחצי הדרך שמאלה, או הטלה מהירה שמאלה → נסגר. אחרת — חוזר להיות פתוח
      const complete = !s.moved || (Math.abs(fresh) > 0.4 ? fresh < 0 : (willOpen.current ?? -dx / s.W > 0.5)) || (dx < -40 && avg < -0.5 && fresh < 0.2);
      settle(complete ? -s.W : 0, complete ? Math.min(fresh, 0) : Math.max(fresh, 0), complete ? () => { finishClosed(); if (onSubpage()) goHome(); } : finishOpen);
    }
  };

  const [path, setPath] = useState("");
  const [here, setHere] = useState("/");
  useEffect(() => { setHere(location.pathname.replace(/\/$/, "") || "/"); }, []);
  const pickTile = useCallback(() => { setShown(false); setOpen(false); }, []);
  // מחוון גלילה: כמה מהתפריט נגלל (0–1), והאם יש בכלל מה לגלול
  const scroller = useRef<HTMLDivElement>(null);
  const [prog, setProg] = useState(0);
  const [scrollable, setScrollable] = useState(false);
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setScrollable(max > 40);
    setProg(max > 0 ? Math.min(1, el.scrollTop / max) : 0);
  }, []);
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", measure); };
  }, [open, measure]);
  const atEnd = prog > 0.97;
  const nudge = () => {
    const el = scroller.current;
    if (!el) return;
    if (atEnd) el.scrollTo({ top: 0, behavior: "smooth" });
    else el.scrollBy({ top: el.clientHeight * 0.75, behavior: "smooth" });
  };

  useEffect(() => {
    if (!open) return;
    setPath(location.pathname.replace(/\/$/, "") || "/");
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeMenu();
    document.addEventListener("keydown", onKey);
    const root = document.documentElement, prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); root.style.overflow = prev; };
  }, [open, closeMenu]);

  return (
    <>
      {button && <button
        type="button"
        onClick={openMenu}
        aria-label="פתיחת תפריט"
        aria-expanded={open}
        className={`menu-btn grid place-items-center rounded-xl border bg-white/70 text-royal ${large ? "h-11 w-11 border-royal/20 shadow-[0_6px_16px_-8px_rgba(19,48,110,.55)]" : "h-9 w-9 border-line"}`}
      >
        <svg viewBox="0 0 24 24" className={large ? "h-6 w-6" : "h-5 w-5"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h16M4 12h16M4 17h16" /></svg>
      </button>}

      {mounted && edgeHandle && (here !== "/" || open) && createPortal(
        <HomePill scrollerRef={scroller} menuOpen={open} onHome={() => { if (here === "/") { closeMenu(); return; } setShown(false); setOpen(false); router.push("/"); }} />,
        document.body,
      )}
      {mounted && edgeHandle && createPortal(<div ref={backdrop} className="menu-backdrop" aria-hidden />, document.body)}
      {mounted && edgeHandle && createPortal(<div ref={edgeEl} className="menu-edge" aria-hidden><span className="menu-edge-fade" /><span className="menu-edge-seam" /><span className="menu-edge-shade" /></div>, document.body)}
      {edgeHandle && mounted && !open && createPortal(
        <>
          <button
            ref={handleEl}
            type="button"
            className="edge-handle"
            aria-label="פתיחת תפריט — גררו ימינה"
            onPointerDown={onHandleDown}
            onPointerMove={onDragMove}
            onPointerUp={onDragUp}
            onPointerCancel={onDragUp}
            onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } openMenu(); }}
          >
            <span className="edge-handle-glow" aria-hidden />
          <span className="edge-handle-pill">
              <span className="edge-handle-gold" aria-hidden /><span className="edge-handle-grip" aria-hidden />
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
            </span>
          </button>
        </>,
        document.body,
      )}

      {mounted && open && shown && createPortal(
        <button
          ref={closeEl}
          type="button"
          className="edge-handle edge-handle-close"
          aria-label="חזרה אחורה — גררו שמאלה"
          onPointerDown={onCloseDown}
          onPointerMove={onDragMove}
          onPointerUp={onDragUp}
          onPointerCancel={onDragUp}
          onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } closeMenu(); if (onSubpage()) goHome(); }}
        >
          <span className="edge-handle-glow" aria-hidden />
          <span className="edge-handle-pill">
            <span className="edge-handle-gold" aria-hidden /><span className="edge-handle-grip" aria-hidden />
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
          </span>
        </button>,
        document.body,
      )}

      {(open || premount) && createPortal(
        <div ref={scroller} onScroll={measure} data-state={shown ? "open" : "closed"} aria-hidden={open ? undefined : true} inert={!open || undefined} className={`${open ? "" : "tiles-idle "}tiles-root fixed inset-0 z-[80] overflow-y-auto overscroll-contain text-ink`} role="dialog" aria-modal="true" aria-label="כל הדפים" dir="rtl">
          <div className="tiles-aura" aria-hidden />
          <MenuBody navRef={navEl} path={path} onPick={pickTile} />

          {/* מחוון גלילה: פס בצד ימין (כמו בשאר הדפים), וכפתור צף — חץ למטה כשיש עוד, וחץ למעלה בסוף התפריט */}
          {scrollable && (
            <>
              <ScrollTrack target={scroller} z={83} />
              <button type="button" onClick={nudge} aria-label={atEnd ? "חזרה לראש התפריט" : "גלילה למטה — יש עוד דפים"} className={`scroll-cue ${atEnd ? "scroll-cue-up" : ""}`} style={{ ["--p" as string]: prog }}>
                <span className="scroll-cue-ring" aria-hidden />
                <svg viewBox="0 0 24 24" className="scroll-cue-arrow h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 9l6 6 6-6" /></svg>
                <span className="text-[13px] font-extrabold">{atEnd ? "לראש התפריט" : "יש עוד למטה"}</span>
              </button>
            </>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
