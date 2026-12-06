"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";

/**
 * מפת בסיס לדף הגשם: Esri כהה (רקע + שמות ערים מעל שכבת הגשם), גרירה וזום.
 * Leaflet נטען רק בדפדפן; הקומפוננטה מחזירה את המפה כשהיא מוכנה.
 */
export function useLeafletMap(opts: { center: [number, number]; zoom: number; minZoom?: number; maxZoom?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ctx, setCtx] = useState<{ L: typeof Leaflet; map: Leaflet.Map } | null>(null);
  useEffect(() => {
    let map: Leaflet.Map | null = null;
    let alive = true;
    (async () => {
      const L = (await import("leaflet")).default;
      if (!alive || !ref.current) return;
      map = L.map(ref.current, { center: opts.center, zoom: opts.zoom, minZoom: opts.minZoom ?? 6, maxZoom: opts.maxZoom ?? 12, zoomControl: false, attributionControl: true });
      L.control.zoom({ position: "bottomleft" }).addTo(map);
      map.attributionControl.setPrefix(false);
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}", { attribution: "Esri", maxZoom: 16 }).addTo(map);
      // שמות ערים וגבולות — מעל שכבת הגשם
      map.createPane("labels");
      const lp = map.getPane("labels")!;
      lp.style.zIndex = "450";
      lp.style.pointerEvents = "none";
      L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}", { pane: "labels", maxZoom: 16 }).addTo(map);
      setCtx({ L, map });
    })();
    return () => { alive = false; map?.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { ref, ctx };
}
