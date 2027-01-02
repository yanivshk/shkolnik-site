"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { useLeafletMap } from "@/components/rain/leaflet-map";
import { ago, dayLabel, hms, threatName, type Active, type Alert, type News, type Status } from "@/lib/alerts";

/**
 * דף התרעות פיקוד העורף: מצב נוכחי, מפת אזורי התרעה, רשימת התרעות עם שעות מדויקות ומבזקים על נפילות ויירוטים.
 * מתעדכן כל 5 שניות — רק כשהדף גלוי. כשעוברים ללשונית אחרת / נועלים את המסך — העדכון נעצר לגמרי.
 */

type Data = {
  now: number; ok: boolean; status: Status; active: Active[]; alerts: Alert[];
  events: { event: number; start: number; end: number; threats: number[]; count: number; drill: boolean }[];
  cities: Record<string, [number, number, number, string, number]>; news: News[]; sources: { alerts: boolean; news: boolean };
};

const POLL_MS = 5000;
const THREAT_COLOR: Record<number, string> = { 0: "#ef4444", 5: "#a855f7", 2: "#f97316", 3: "#0ea5e9", 4: "#0ea5e9", 1: "#eab308", 6: "#eab308", 7: "#dc2626" };
const tColor = (t: number) => THREAT_COLOR[t] ?? "#64748b";
/** צבע לפי הזמן שעבר: אדום — עכשיו/10 דק׳, כתום — שעה, צהוב — 24 שעות */
const ageColor = (sec: number) => (sec < 600 ? "#ef4444" : sec < 3600 ? "#f97316" : "#facc15");

function usePolling() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  const [paused, setPaused] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(0);
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined, busy = false, alive = true;
    const tick = async () => {
      if (busy || document.visibilityState !== "visible") return;
      busy = true;
      try {
        const r = await fetch("/api/alerts", { cache: "no-store", signal: AbortSignal.timeout(4500) });
        if (!r.ok) throw new Error(String(r.status));
        const d = (await r.json()) as Data;
        if (alive) { setData(d); setErr(!d.ok); setFetchedAt(Date.now()); }
      } catch { if (alive) setErr(true); } finally { busy = false; }
    };
    const start = () => { setPaused(false); if (timer) return; tick(); timer = setInterval(tick, POLL_MS); };
    const stop = () => { setPaused(true); if (timer) clearInterval(timer); timer = undefined; };
    const onVis = () => (document.visibilityState === "visible" ? start() : stop());
    onVis();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", onVis);
    return () => { alive = false; stop(); document.removeEventListener("visibilitychange", onVis); window.removeEventListener("pagehide", stop); window.removeEventListener("pageshow", onVis); };
  }, []);
  return { data, err, paused, fetchedAt };
}

/** שעון מקומי שמתקדם כל שנייה (ל"לפני X" ולספירה) — גם הוא רק כשהדף גלוי */
function useTick() {
  const [, set] = useState(0);
  useEffect(() => { const id = setInterval(() => { if (document.visibilityState === "visible") set((n) => n + 1); }, 1000); return () => clearInterval(id); }, []);
}

export function AlertsPage() {
  const { data, err, paused, fetchedAt } = usePolling();
  useTick();
  const now = data ? data.now + Math.max(0, (Date.now() - fetchedAt) / 1000) : Date.now() / 1000;
  return (
    <div className="mt-4 flex flex-col gap-4">
      <LiveBar paused={paused} err={err} fetchedAt={fetchedAt} />
      <StatusCard data={data} now={now} />
      <AlertsMap data={data} now={now} />
      <NewsList data={data} now={now} />
      <AlertList data={data} now={now} />
      <Sources />
    </div>
  );
}

function LiveBar({ paused, err, fetchedAt }: { paused: boolean; err: boolean; fetchedAt: number }) {
  const t = fetchedAt ? new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(new Date(fetchedAt)) : "--:--:--";
  return (
    <div className="glass flex items-center justify-between gap-2 rounded-2xl px-3 py-2 text-[12.5px] font-semibold text-muted">
      <span className="flex items-center gap-2">
        <span className="relative flex h-2.5 w-2.5">
          {!paused && !err && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${err ? "bg-amber-500" : paused ? "bg-slate-400" : "bg-emerald-500"}`} />
        </span>
        {err ? "אין חיבור למקור — מנסה שוב" : paused ? "העדכון מושהה (הדף ברקע)" : "מתעדכן כל 5 שניות"}
      </span>
      <span className="tabular" suppressHydrationWarning>עודכן {t}</span>
    </div>
  );
}

function groupByArea(cities: string[], info: Data["cities"]) {
  const m = new Map<string, { name: string; cd: number }[]>();
  for (const c of cities) { const i = info[c]; const a = i?.[3] || "אחר"; m.set(a, [...(m.get(a) ?? []), { name: c, cd: i?.[4] ?? -1 }]); }
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}
const cdLabel = (s: number) => (s < 0 ? "" : s === 0 ? "מיידי" : s < 60 ? `${s} שנ׳` : s === 60 ? "דקה" : `${Math.round(s / 60 * 10) / 10} דק׳`);

function StatusCard({ data, now }: { data: Data | null; now: number }) {
  if (!data) return <div className="glass h-[120px] animate-pulse rounded-3xl" aria-label="טוען" />;
  const { status, active } = data;
  const live = active.filter((a) => !a.drill);
  const recent = data.alerts.filter((a) => !a.drill && now - a.time < 600);
  if (status.level === "calm") {
    return (
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-emerald-700 p-4 text-white shadow-[0_18px_40px_-24px_rgba(5,150,105,.9)]" aria-live="polite">
        <div className="flex items-center gap-3">
          <ShieldIcon className="h-11 w-11 shrink-0 text-white/90" />
          <div className="min-w-0">
            <h2 className="text-[21px] font-black leading-tight">אין התרעות פעילות</h2>
            <p className="text-[13.5px] font-semibold text-white/85" suppressHydrationWarning>
              {status.last ? <>התרעה אחרונה: {dayLabel(status.last, now)} {hms(status.last)} · {ago(now - status.last)}</> : "אין התרעות בשבוע האחרון"}
            </p>
          </div>
        </div>
      </section>
    );
  }
  const list = status.level === "active" ? live : recent;
  const cities = [...new Set(list.flatMap((a) => a.cities))];
  const threats = [...new Set(list.map((a) => a.threat))];
  const t0 = Math.max(...list.map((a) => a.time));
  const activeNow = status.level === "active";
  return (
    <section className={`overflow-hidden rounded-3xl p-4 text-white ${activeNow ? "bg-gradient-to-br from-red-600 to-red-700 shadow-[0_18px_44px_-20px_rgba(220,38,38,.95)]" : "bg-gradient-to-br from-orange-500 to-orange-600 shadow-[0_18px_40px_-24px_rgba(234,88,12,.9)]"}`} aria-live="assertive">
      <div className="flex items-start gap-3">
        <SirenIcon className={`h-11 w-11 shrink-0 ${activeNow ? "animate-pulse" : ""}`} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[21px] font-black leading-tight">{activeNow ? "התרעה פעילה" : "התרעה בדקות האחרונות"}</h2>
          <p className="text-[14px] font-bold text-white/90" suppressHydrationWarning>{threats.map(threatName).join(" · ")} · {hms(t0)} · {ago(now - t0)}</p>
          <p className="mt-0.5 text-[12.5px] font-semibold text-white/80">{cities.length} יישובים · היכנסו למרחב המוגן לפי הנחיות פיקוד העורף</p>
        </div>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {groupByArea(cities, data.cities).slice(0, 6).map(([area, cs]) => (
          <div key={area}>
            <p className="text-[12px] font-black text-white/75">{area}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {cs.slice(0, 12).map((c) => (
                <span key={c.name} className="rounded-full bg-white/18 px-2 py-0.5 text-[12.5px] font-bold">
                  {c.name}{c.cd >= 0 && <span className="text-white/70"> · {cdLabel(c.cd)}</span>}
                </span>
              ))}
              {cs.length > 12 && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[12.5px] font-bold">ועוד {cs.length - 12}</span>}
            </div>
          </div>
        ))}
        {groupByArea(cities, data.cities).length > 6 && <p className="text-[12.5px] font-bold text-white/80">ועוד {groupByArea(cities, data.cities).length - 6} אזורים — הרשימה המלאה בהתרעות האחרונות למטה</p>}
      </div>
    </section>
  );
}

function AlertsMap({ data, now }: { data: Data | null; now: number }) {
  const { ref, ctx } = useLeafletMap({ center: [31.55, 34.95], zoom: 7, minZoom: 6, maxZoom: 13 });
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const polys = useRef(new Map<number, [number, number][]>());
  const [polyVer, setPolyVer] = useState(0);
  const fitted = useRef("");

  // היישובים למפה: פעילות + 24 שעות אחרונות, הצבע לפי הזמן
  const marks = useMemo(() => {
    if (!data) return [];
    const m = new Map<string, { name: string; time: number; threat: number; active: boolean }>();
    for (const a of data.active) if (!a.drill) for (const c of a.cities) m.set(c, { name: c, time: a.time, threat: a.threat, active: true });
    for (const a of data.alerts) if (!a.drill && now - a.time < 86400) for (const c of a.cities) if (!m.has(c)) m.set(c, { name: c, time: a.time, threat: a.threat, active: false });
    return [...m.values()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // פוליגונים חסרים — טוענים פעם אחת לכל יישוב
  useEffect(() => {
    if (!data) return;
    const ids = marks.map((m) => data.cities[m.name]?.[0]).filter((id): id is number => !!id && !polys.current.has(id));
    if (!ids.length) return;
    let alive = true;
    fetch(`/api/alerts/polygons?ids=${ids.slice(0, 600).join(",")}`).then((r) => r.json()).then((p: Record<string, [number, number][]>) => {
      if (!alive) return;
      for (const id of ids) polys.current.set(id, p[String(id)] ?? []);
      setPolyVer((v) => v + 1);
    }).catch(() => {});
    return () => { alive = false; };
  }, [marks, data]);

  useEffect(() => {
    if (!ctx || !data) return;
    const { L, map } = ctx;
    layer.current?.remove();
    const g = L.layerGroup().addTo(map);
    const pts: [number, number][] = [];
    for (const m of [...marks].sort((a, b) => a.time - b.time)) {
      const info = data.cities[m.name]; if (!info) continue;
      const color = m.active ? "#ef4444" : ageColor(now - m.time);
      const label = `<b>${m.name}</b><br/>${threatName(m.threat)}<br/>${dayLabel(m.time, now)} ${hms(m.time)}`;
      const poly = polys.current.get(info[0]);
      if (poly && poly.length > 2) L.polygon(poly, { color, weight: 1.2, fillColor: color, fillOpacity: m.active ? 0.5 : 0.32 }).bindPopup(label).addTo(g);
      else L.circleMarker([info[1], info[2]], { radius: 3.5, color, weight: 1.5, fillColor: color, fillOpacity: 0.7 }).bindPopup(label).addTo(g);
      pts.push([info[1], info[2]]);
    }
    layer.current = g;
    // התאמת תצוגה: רק כשהרשימה משתנה (לא בכל עדכון), כדי לא להזיז למשתמש את המפה
    const key = marks.map((m) => m.name).sort().join("|");
    if (key !== fitted.current) {
      fitted.current = key;
      if (pts.length) map.fitBounds(L.latLngBounds(pts).pad(0.25), { maxZoom: 11 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, data, marks, polyVer]);

  return (
    <section className="glass overflow-hidden rounded-3xl">
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <h2 className="text-[17px] font-black text-navy">מפת התרעות · 24 שעות</h2>
        <span className="flex items-center gap-2 text-[11.5px] font-bold text-muted">
          <Legend c="#ef4444" t="עכשיו" /><Legend c="#f97316" t="שעה" /><Legend c="#facc15" t="24 ש׳" />
        </span>
      </div>
      <div ref={ref} className="h-[360px] w-full bg-[#1b1f27] max-[399px]:h-[320px]" aria-label="מפת אזורי התרעה" />
      <p className="px-4 py-2.5 text-[12px] leading-snug text-muted">
        האזורים הצבועים הם אזורי ההתרעה של פיקוד העורף. פיקוד העורף לא מפרסם בזמן אמת מיקומי נפילה או יירוט — דיווחים עליהם מהחדשות מופיעים למטה, עם שעה ומקור.
      </p>
    </section>
  );
}
const Legend = ({ c, t }: { c: string; t: string }) => <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: c }} />{t}</span>;

function AlertList({ data, now }: { data: Data | null; now: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  if (!data) return null;
  const all = data.alerts.slice(0, 60), list = more ? all : all.slice(0, 12);
  return (
    <section className="glass rounded-3xl p-4">
      <h2 className="text-[17px] font-black text-navy">התרעות אחרונות</h2>
      <p className="text-[12px] text-muted">שעות מדויקות (שעון ישראל) · השבוע האחרון · הקישו על שורה לכל היישובים</p>
      {list.length === 0 ? (
        <p className="mt-3 text-[14px] font-semibold text-muted">אין התרעות בשבוע האחרון.</p>
      ) : (
        <ul className="mt-2 divide-y divide-royal/10">
          {list.map((a) => {
            const isOpen = open === a.key;
            return (
              <li key={a.key}>
                <button type="button" onClick={() => setOpen(isOpen ? null : a.key)} className="flex w-full items-start gap-3 py-2.5 text-right" aria-expanded={isOpen}>
                  <span className="w-[70px] shrink-0">
                    <span className="tabular block text-[15px] font-black text-navy" suppressHydrationWarning>{hms(a.time)}</span>
                    <span className="block text-[11.5px] font-semibold text-muted" suppressHydrationWarning>{dayLabel(a.time, now)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: tColor(a.threat) }} />
                      <span className="text-[13px] font-black" style={{ color: tColor(a.threat) }}>{threatName(a.threat)}{a.drill ? " · תרגיל" : ""}</span>
                      <span className="text-[11.5px] font-semibold text-muted">· {a.cities.length} יישובים</span>
                    </span>
                    {isOpen ? (
                      <span className="mt-1 flex flex-col gap-1.5">
                        {groupByArea(a.cities, data.cities).map(([area, cs]) => (
                          <span key={area} className="block text-[13px] leading-snug text-ink/85"><b className="text-navy">{area}:</b> {cs.map((c) => c.name).join(" · ")}</span>
                        ))}
                      </span>
                    ) : (
                      <span className="mt-0.5 block text-[13.5px] leading-snug text-ink/85">
                        {a.cities.slice(0, 6).join(" · ")}{a.cities.length > 6 && <b className="text-royal"> · ועוד {a.cities.length - 6}</b>}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {!more && all.length > 12 && (
        <button type="button" onClick={() => setMore(true)} className="press mt-2 w-full rounded-2xl bg-royal/[0.06] py-2 text-[14px] font-black text-royal">הצגת עוד {all.length - 12} התרעות</button>
      )}
    </section>
  );
}

function NewsList({ data, now }: { data: Data | null; now: number }) {
  if (!data) return null;
  return (
    <section className="glass rounded-3xl p-4">
      <h2 className="text-[17px] font-black text-navy">דיווחים על ירי, נפילות ויירוטים</h2>
      <p className="text-[12px] text-muted">מבזקי ynet ומעריב מ-12 השעות האחרונות, מסוננים לפי נושא</p>
      {data.news.length === 0 ? (
        <p className="mt-3 text-[14px] font-semibold text-muted">{data.sources.news ? "אין מבזקים רלוונטיים ב-12 השעות האחרונות." : "המבזקים לא זמינים כרגע."}</p>
      ) : (
        <ul className="mt-2 divide-y divide-royal/10">
          {data.news.map((n) => (
            <li key={n.link}>
              <a href={n.link} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 py-2.5">
                <span className="w-[70px] shrink-0">
                  <span className="tabular block text-[14px] font-black text-navy" suppressHydrationWarning>{hms(n.time).slice(0, 5)}</span>
                  <span className="block text-[11.5px] font-semibold text-muted" suppressHydrationWarning>{ago(now - n.time)}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-[14px] font-semibold leading-snug text-ink">{n.title}</span>
                  <span className="mt-0.5 block text-[11.5px] font-bold text-royal">{n.source} ↖</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Sources() {
  const links: [string, string, string][] = [
    ["https://www.oref.org.il/", "פיקוד העורף", "האתר הרשמי והנחיות התגוננות"],
    ["https://www.oref.org.il/heb/alerts-history", "היסטוריית התרעות רשמית", "פיקוד העורף"],
    ["https://www.tzevaadom.co.il/", "צבע אדום", "מקור ההתרעות בדף הזה"],
  ];
  return (
    <section className="glass rounded-3xl p-4">
      <h2 className="text-[15px] font-black text-navy">מקורות</h2>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
        {links.map(([href, t, s]) => (
          <a key={href} href={href} target="_blank" rel="noopener noreferrer" className="press flex flex-col rounded-2xl bg-royal/[0.05] px-3 py-2">
            <span className="text-[14px] font-black text-royal">{t} ↖</span>
            <span className="text-[12px] text-muted">{s}</span>
          </a>
        ))}
      </div>
      <p className="mt-3 text-[12px] leading-snug text-muted">
        ההתרעות מגיעות מפיקוד העורף דרך שירות &quot;צבע אדום&quot;, כי שרתי פיקוד העורף חוסמים גישה מחוץ לישראל. הדף הזה הוא מידע בלבד ולא תחליף לאפליקציית פיקוד העורף ולצופרים — פעלו תמיד לפי ההנחיות הרשמיות.
      </p>
    </section>
  );
}

export function SirenIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M7 18v-6a5 5 0 0 1 10 0v6" /><path d="M5 21h14v-3H5z" /><path d="M12 2v2M4.2 5.2l1.4 1.4M19.8 5.2l-1.4 1.4M2 11h2M20 11h2" />
    </svg>
  );
}
function ShieldIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3l8 3v6c0 4.5-3.4 8.2-8 9-4.6-.8-8-4.5-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" />
    </svg>
  );
}
