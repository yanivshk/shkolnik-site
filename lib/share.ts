import { OWNER_FULL_NAME, SEARCH_SNIPPET, SITE_NAME, SITE_URL } from "@/lib/config";

/** הטקסט שיוצא עם קישור משותף: "יניב שקולניק | שם הדף" (בעמוד הבית ובדף של יניב — רק השם) */
export function shareTitle(page?: string | null): string {
  return !page || page === OWNER_FULL_NAME ? OWNER_FULL_NAME : `${OWNER_FULL_NAME} | ${page}`;
}

/** כרטיס הקישור (וואטסאפ, פייסבוק וכו׳) של דף: הכותרת "יניב שקולניק | שם הדף". שאר השדות כמו בברירת המחדל של האתר */
export function pageOpenGraph(page: string, path: string, extra: { type?: "website" | "article" | "profile"; description?: string } = {}) {
  return {
    type: extra.type ?? "website",
    locale: "he_IL",
    siteName: SITE_NAME,
    url: `${SITE_URL}${path}`,
    title: shareTitle(page),
    description: extra.description ?? SEARCH_SNIPPET,
  } as const;
}
