/** קריאת API מהדפדפן; זורקת Error עם הודעה בעברית. סשן שפג מחזיר למסך ההתחברות. */
export async function api<T>(url: string, method = "GET", data?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: data === undefined ? undefined : { "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  } catch {
    throw new Error("אין חיבור לרשת");
  }
  const json = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== "/api/login") window.location.reload();
  if (!res.ok) throw new Error(json.error ?? "הפעולה נכשלה");
  return json as T;
}
