/** יישובים קבועים לדף הגשם — לבחירה מהירה, לתחזית לפי יישוב ולתחנות המשוערות */
export type RainPlace = { name: string; lat: number; lon: number };

export const RAIN_PLACES: RainPlace[] = [
  // ראשונות ברשימה
  { name: "נס ציונה", lat: 31.9293, lon: 34.7987 },
  { name: "לוד", lat: 31.951, lon: 34.8881 },
  { name: "חולון", lat: 32.0158, lon: 34.7793 },
  { name: "נירית", lat: 32.1466, lon: 34.9844 },
  // ושאר הערים
  { name: "תל אביב", lat: 32.0853, lon: 34.7818 },
  { name: "ירושלים", lat: 31.7683, lon: 35.2137 },
  { name: "חיפה", lat: 32.794, lon: 34.9896 },
  { name: "באר שבע", lat: 31.252, lon: 34.7915 },
  { name: "אשדוד", lat: 31.8014, lon: 34.6435 },
  { name: "נתניה", lat: 32.3329, lon: 34.8599 },
  { name: "ראשון לציון", lat: 31.973, lon: 34.7925 },
  { name: "פתח תקווה", lat: 32.0878, lon: 34.886 },
  { name: "רחובות", lat: 31.8928, lon: 34.8113 },
  { name: "הרצליה", lat: 32.1663, lon: 34.8254 },
  { name: "רעננה", lat: 32.1836, lon: 34.8739 },
  { name: "כפר סבא", lat: 32.175, lon: 34.9069 },
  { name: "מודיעין", lat: 31.898, lon: 35.0104 },
  { name: "נהריה", lat: 33.0059, lon: 35.0941 },
  { name: "עפולה", lat: 32.6078, lon: 35.2897 },
  { name: "טבריה", lat: 32.7922, lon: 35.5312 },
  { name: "צפת", lat: 32.9646, lon: 35.496 },
  { name: "קרית שמונה", lat: 33.2073, lon: 35.5697 },
  { name: "דימונה", lat: 31.07, lon: 35.0333 },
  { name: "אילת", lat: 29.5577, lon: 34.9519 },
];

/** מרחק בק״מ */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** מיקום ברירת המחדל בדף */
export const DEFAULT_RAIN_PLACE = RAIN_PLACES.find((p) => p.name === "תל אביב")!;
