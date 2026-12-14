import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { MiniSite, propertyDocToMiniSite, marketplaceDocToMiniSite } from "@/content/miniSites";

/**
 * Mini sites are built from live Firestore data only:
 *  1. properties users list from the dashboard (`house_listings`), and
 *  2. property listings from the marketplace (`marketplace`) — these are
 *     mapped onto the same MiniSite shape so all render identically.
 * Anything an admin deletes is recorded in `mini_site_removals/{slug}`.
 * No seeded/demo listings are shown; an empty result is a valid state.
 */
export function useMiniSites() {
  const [sites, setSites] = useState<MiniSite[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [removalRes, propRes, mpRes] = await Promise.allSettled([
          getDocs(collection(db, "mini_site_removals")),
          getDocs(collection(db, "house_listings")),
          getDocs(collection(db, "marketplace")),
        ]);
        const removed = new Set(
          removalRes.status === "fulfilled" ? removalRes.value.docs.map((d) => d.id) : []
        );

        // Properties from house_listings (only mini-site eligible)
        const userSites =
          propRes.status === "fulfilled"
            ? propRes.value.docs
                .filter((d) => (d.data() as any).miniSiteActive === true)
                .map((d) => propertyDocToMiniSite(d.id, d.data() as any))
            : [];

        // Property-type items from marketplace (shortlet, hotel, apartment, etc.).
        // Filter on the raw document: the mapper gives non-property items a
        // default propertyType, which previously let phones slip in.
        const PROPERTY_RE = /property|shortlet|hotel|apartment|house|real.estate/i;
        const mpSites =
          mpRes.status === "fulfilled"
            ? mpRes.value.docs
                .filter((d) => {
                  const raw = d.data() as any;
                  const category = String(raw.category ?? raw.type ?? raw.propertyType ?? "");
                  return PROPERTY_RE.test(category);
                })
                .map((d) => marketplaceDocToMiniSite(d.id, d.data() as any))
            : [];

        // Merge live sources, dedupe by slug (house_listings wins over marketplace)
        const slugMap = new Map<string, MiniSite>();
        for (const s of [...mpSites, ...userSites]) {
          if (!slugMap.has(s.slug)) slugMap.set(s.slug, s);
        }
        const all = Array.from(slugMap.values()).filter((s) => !removed.has(s.slug));
        if (active) setSites(all);
      } catch {
        if (active) setSites([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return { sites, loading };
}
