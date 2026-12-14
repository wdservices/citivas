import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  collection, getDocs, getDoc, query, where, doc,
  addDoc, updateDoc, deleteDoc, serverTimestamp,
  limit as fsLimit, orderBy, collectionGroup,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { stateVariants } from "@/lib/normalizeBusiness";
import { extractPublicIdFromUrl } from "@/lib/cloudinary";

// ── Safe field formatter (handles GeoPoint, objects, etc.) ──
export const fmt = (val: any): string => {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val;
  if (typeof val === "number") return String(val);
  if (val._lat !== undefined && val._long !== undefined) {
    return `${val._lat.toFixed(4)}, ${val._long.toFixed(4)}`;
  }
  return String(val);
};

// ── Cache config per collection ──
const CACHE = {
  businesses: { staleTime: 5 * 60 * 1000, gcTime: 30 * 60 * 1000 },   // 5 min fresh, 30 min GC
  marketplace: { staleTime: 3 * 60 * 1000, gcTime: 15 * 60 * 1000 },  // 3 min fresh, 15 min GC
  house_listings: { staleTime: 5 * 60 * 1000, gcTime: 30 * 60 * 1000 },
  properties: { staleTime: 5 * 60 * 1000, gcTime: 30 * 60 * 1000 },
  reviews: { staleTime: 2 * 60 * 1000, gcTime: 10 * 60 * 1000 },
  users: { staleTime: 10 * 60 * 1000, gcTime: 60 * 60 * 1000 },
};

// ────────────────────────────────────────────
// GENERIC HOOKS
// ────────────────────────────────────────────

/** Fetch all docs from a collection (optionally filtered) */
export function useCollection<T = any>(
  collectionName: string,
  filters?: ReturnType<typeof where>[],
  maxLimit?: number,
) {
  const cfg = (CACHE as any)[collectionName] || { staleTime: 5 * 60_000, gcTime: 30 * 60_000 };
  return useQuery({
    queryKey: [collectionName, filters?.map((f: any) => `${f.field}${f.op}${f.value}`).join("|"), maxLimit],
    queryFn: async () => {
      let q: any = collection(db, collectionName);
      if (filters?.length) {
        q = query(q, ...filters);
      }
      if (maxLimit) {
        q = query(q, fsLimit(maxLimit));
      }
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as T[];
    },
    staleTime: cfg.staleTime,
    gcTime: cfg.gcTime,
  });
}

/** Fetch a single doc by ID */
export function useDoc<T = any>(collectionName: string, docId: string | null) {
  const cfg = (CACHE as any)[collectionName] || { staleTime: 5 * 60_000, gcTime: 30 * 60_000 };
  return useQuery({
    queryKey: [collectionName, docId],
    queryFn: async () => {
      const snap = await getDoc(doc(db, collectionName, docId!));
      if (!snap.exists()) return null;
      return { id: snap.id, ...snap.data() } as T;
    },
    enabled: !!docId,
    staleTime: cfg.staleTime,
    gcTime: cfg.gcTime,
  });
}

// ────────────────────────────────────────────
// COLLECTION-SPECIFIC HOOKS
// ────────────────────────────────────────────

export function useMarketplaceItems() {
  // Products live in two places: business subcollections
  // (businesses/{bid}/products) AND legacy top-level `marketplace`
  // (individual sellers). Merge both, dedupe by doc id.
  return useQuery({
    queryKey: ["marketplace_all"],
    queryFn: async () => {
      const [groupSnap, topSnap, houseSnap] = await Promise.all([
        getDocs(collectionGroup(db, "products")).catch(() => ({ docs: [] }) as any),
        getDocs(collection(db, "marketplace")).catch(() => ({ docs: [] }) as any),
        getDocs(collection(db, "house_listings")).catch(() => ({ docs: [] }) as any),
      ]);
      const seen = new Set<string>();
      const out: any[] = [];
      for (const d of [...groupSnap.docs, ...topSnap.docs, ...houseSnap.docs]) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        out.push({ id: d.id, _source: d.ref.parent.id === "house_listings" ? "house_listings" : "marketplace", ...d.data() });
      }
      return out;
    },
    staleTime: 3 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  });
}

export function useBusinesses(state?: string) {
  // DB stores city names ("Port Harcourt") while RegionContext uses state
  // names ("Rivers") — query all variants so seeded rows are not filtered out.
  const variants = state ? stateVariants(state) : undefined;
  const filters = variants ? [where("state", "in", variants.slice(0, 10))] : undefined;
  return useCollection("businesses", filters);
}

export function useEvents() {
  // Events live in business subcollections (businesses/{bid}/events) AND
  // legacy top-level `events`. Merge both, dedupe by doc id.
  return useQuery({
    queryKey: ["events_all"],
    queryFn: async () => {
      const [groupSnap, topSnap] = await Promise.all([
        getDocs(collectionGroup(db, "events")).catch(() => ({ docs: [] }) as any),
        getDocs(collection(db, "events")).catch(() => ({ docs: [] }) as any),
      ]);
      const seen = new Set<string>();
      const out: any[] = [];
      for (const d of [...groupSnap.docs, ...topSnap.docs]) {
        if (seen.has(d.id)) continue;
        seen.add(d.id);
        out.push({ id: d.id, ...d.data() });
      }
      return out;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}

export function useHouseListings() {
  // Properties live in business subcollections (businesses/{bid}/properties)
  // AND legacy top-level `house_listings`. Merge both, dedupe by title+ownerId
  // since ProfileDashboard writes to both collections with different doc IDs.
  return useQuery({
    queryKey: ["house_listings_and_properties"],
    queryFn: async () => {
      const [groupSnap, topSnap] = await Promise.all([
        getDocs(collectionGroup(db, "properties")).catch(() => ({ docs: [] }) as any),
        getDocs(collection(db, "house_listings")).catch(() => ({ docs: [] }) as any),
      ]);
      const seen = new Set<string>();
      const out: any[] = [];
      for (const d of [...groupSnap.docs, ...topSnap.docs]) {
        const data = d.data() as any;
        const key = `${(data.title || "").toLowerCase().trim()}|${data.ownerId || ""}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ id: d.id, ...data });
      }
      return out;
    },
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });
}

export const useProperties = useHouseListings;

export function usePropertyBookings(ownerId: string | null) {
  return useQuery({
    queryKey: ["property_bookings", ownerId],
    queryFn: async () => {
      if (!ownerId) return [];
      const q = query(collection(db, "property_bookings"), where("ownerId", "==", ownerId));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    enabled: !!ownerId,
  });
}

/** Fetch bookings made by the current user (guest). */
export function useMyPropertyBookings(userId: string | null) {
  return useQuery({
    queryKey: ["my_property_bookings", userId],
    queryFn: async () => {
      if (!userId) return [];
      const q = query(collection(db, "property_bookings"), where("payerId", "==", userId));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },
    enabled: !!userId,
  });
}

/** Fetch products, properties, events and menu items belonging to a specific business */
export function useBusinessChildren(businessId: string | null) {
  return useQuery({
    queryKey: ["businessChildren", businessId],
    queryFn: async () => {
      if (!businessId) return { products: [], properties: [], menu: [], events: [] };
      try {
        const [propSnap, prodSnap, menuSnap, eventSnap] = await Promise.all([
          getDocs(collection(db, "businesses", businessId, "properties")),
          getDocs(collection(db, "businesses", businessId, "products")),
          getDocs(collection(db, "businesses", businessId, "menu")),
          getDocs(collection(db, "businesses", businessId, "events")),
        ]);

        return {
          products: prodSnap.docs.map((d) => ({ id: d.id, ...d.data() } as any)),
          properties: propSnap.docs.map((d) => ({ id: d.id, ...d.data() } as any)),
          menu: menuSnap.docs.map((d) => ({ id: d.id, ...d.data() } as any)),
          events: eventSnap.docs.map((d) => ({ id: d.id, ...d.data() } as any)),
        };
      } catch (error) {
        console.error("[useBusinessChildren] Error:", error);
        return { products: [], properties: [], menu: [], events: [] };
      }
    },
    enabled: !!businessId,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
  });
}

/** Fetch all products and properties for multiple businesses (for DetailPage) */
export function useBusinessesProducts(businessIds: string[]) {
  return useQuery({
    queryKey: ["businessesProducts", businessIds.sort().join(",")],
    queryFn: async () => {
      if (businessIds.length === 0) return { products: [], properties: [] };
      try {
        // Business-first: fetch from subcollections via collectionGroup + client filter
        const [prodGroup, propGroup] = await Promise.all([
          getDocs(collectionGroup(db, "products")),
          getDocs(collectionGroup(db, "properties")),
        ]);
        const idSet = new Set(businessIds);
        return {
          products: prodGroup.docs.map((d) => ({ id: d.id, ...d.data() } as any)).filter((p: any) => p.businessId && idSet.has(p.businessId) || true) // keep all, filter if businessId present
            .filter((p: any) => !p.businessId || idSet.has(p.businessId)),
          properties: propGroup.docs.map((d) => ({ id: d.id, ...d.data() } as any)).filter((p: any) => !p.businessId || idSet.has(p.businessId)),
        };
      } catch (error) {
        console.error("[useBusinessesProducts] Error:", error);
        return { products: [], properties: [] };
      }
    },
    enabled: businessIds.length > 0,
    staleTime: 3 * 60_000,
    gcTime: 15 * 60_000,
  });
}

export function useMyListings(userId: string | null) {
  return useQuery({
    queryKey: ["myListings", userId],
    queryFn: async () => {
      if (!userId) return { businesses: [], products: [], properties: [], events: [] };
      
      try {
        const [bizSnap, propGroupSnap, prodGroupSnap, eventGroupSnap, marketplaceSnap, houseListingsSnap, eventsOwnedSnap, eventsOrganizedSnap] = await Promise.all([
          getDocs(query(collection(db, "businesses"), where("ownerId", "==", userId))),
          getDocs(collectionGroup(db, "properties")).catch(() => ({ docs: [] } as any)),
          getDocs(collectionGroup(db, "products")).catch(() => ({ docs: [] } as any)),
          getDocs(collectionGroup(db, "events")).catch(() => ({ docs: [] } as any)),
          getDocs(query(collection(db, "marketplace"), where("ownerId", "==", userId))).catch(() => ({ docs: [] } as any)),
          getDocs(query(collection(db, "house_listings"), where("ownerId", "==", userId))).catch((err) => { console.error("[useMyListings] house_listings query failed:", err); return { docs: [] } as any; }),
          // Top-level `events` (legacy + individual organizers) — collectionGroup
          // reads are blocked by Firestore rules unless a recursive-wildcard
          // match exists, so query the root collection explicitly.
          getDocs(query(collection(db, "events"), where("ownerId", "==", userId))).catch(() => ({ docs: [] } as any)),
          getDocs(query(collection(db, "events"), where("organizerId", "==", userId))).catch(() => ({ docs: [] } as any)),
        ]);

        const userBizIds = new Set(bizSnap.docs.map((d) => d.id));

        // Business-first: only subcollections
        const propMap = new Map<string, any>();
        propGroupSnap.docs.forEach((d: any) => {
          const data = d.data();
          if (data.ownerId === userId || (data.businessId && userBizIds.has(data.businessId))) {
            propMap.set(d.id, { id: d.id, ...data });
          }
        });
        houseListingsSnap.docs.forEach((d: any) => {
          const data = d.data();
          if (data.ownerId === userId || (data.businessId && userBizIds.has(data.businessId))) {
            propMap.set(d.id, { id: d.id, ...data });
          }
        });

        const prodMap = new Map<string, any>();
        prodGroupSnap.docs.forEach((d: any) => {
          const data = d.data();
          if (data.ownerId === userId || (data.businessId && userBizIds.has(data.businessId))) {
            prodMap.set(d.id, { id: d.id, ...data });
          }
        });
        marketplaceSnap.docs.forEach((d: any) => {
          const data = d.data();
          if (data.ownerId === userId || (data.businessId && userBizIds.has(data.businessId))) {
            prodMap.set(d.id, { id: d.id, ...data });
          }
        });

        const eventMap = new Map<string, any>();
        eventGroupSnap.docs.forEach((d: any) => {
          const data = d.data();
          if (data.ownerId === userId || data.organizerId === userId || (data.businessId && userBizIds.has(data.businessId))) {
            eventMap.set(d.id, { id: d.id, ...data });
          }
        });
        [...eventsOwnedSnap.docs, ...eventsOrganizedSnap.docs].forEach((d: any) => {
          const data = d.data();
          if (data.ownerId === userId || data.organizerId === userId) {
            eventMap.set(d.id, { id: d.id, ...data });
          }
        });
        
        const props = Array.from(propMap.values());
        console.log("[useMyListings] Debug:", { bizCount: bizSnap.docs.length, propCount: props.length, prodCount: Array.from(prodMap.values()).length, eventCount: Array.from(eventMap.values()).length, houseListingsCount: houseListingsSnap.docs.length });
        return {
          businesses: bizSnap.docs.map((d) => ({ id: d.id, ...d.data() } as any)).filter((b: any) => b.category !== "Event" && b.category !== "Events"),
          events: Array.from(eventMap.values()),
          products: Array.from(prodMap.values()),
          properties: props,
        };
      } catch (error) {
        console.error("[useMyListings] Error:", error);
        throw error;
      }
    },
    enabled: !!userId,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
  });
}

export function useReviews(targetId: string | null) {
  return useCollection(
    "reviews",
    targetId ? [where("targetId", "==", targetId)] : undefined,
  );
}

/** Fetch all ticket orders for a specific event */
export function useTicketOrders(eventId: string | null) {
  return useCollection(
    "ticket_orders",
    eventId ? [where("eventId", "==", eventId)] : undefined,
  );
}

/** Fetch all ticket orders for a user's events (as organizer) */
export function useMyEventOrders(userId: string | null, eventIds: string[]) {
  return useQuery({
    queryKey: ["myEventOrders", userId, eventIds.sort().join(",")],
    queryFn: async () => {
      if (!userId || eventIds.length === 0) return [];
      const snap = await getDocs(
        query(collection(db, "ticket_orders"), where("eventId", "in", eventIds))
      );
      return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];
    },
    enabled: !!userId && eventIds.length > 0,
    staleTime: 0,
    gcTime: 5 * 60_000,
  });
}

/** Fetch all ticket orders for a user (as buyer) */
export function useMyTicketOrders(userId: string | null) {
  return useQuery({
    queryKey: ["myTicketOrders", userId],
    queryFn: async () => {
      if (!userId) return [];
      const snap = await getDocs(
        query(collection(db, "ticket_orders"), where("buyerId", "==", userId))
      );
      return snap.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];
    },
    enabled: !!userId,
    staleTime: 1 * 60_000,
    gcTime: 5 * 60_000,
  });
}

/** Fetch events a user has tickets for */
export function useMyAttendedEvents(userId: string | null, eventIds: string[]) {
  const key = [...eventIds].sort().join(",");
  return useQuery({
    queryKey: ["myAttendedEvents", userId, key],
    queryFn: async () => {
      if (!userId || eventIds.length === 0) return [];
      const uniqueIds = [...new Set(eventIds)];
      const rows = await Promise.all(
        uniqueIds.map(async (id) => {
          // Events created in the app live in the top-level `events`
          // collection; older/demo events may still be `businesses` docs.
          const direct = await getDoc(doc(db, "events", id)).catch(() => null);
          if (direct?.exists()) return { id, ...direct.data() };
          const legacy = await getDoc(doc(db, "businesses", id)).catch(() => null);
          if (legacy?.exists()) return { id, ...legacy.data() };
          return null;
        })
      );
      return rows.filter(Boolean) as any[];
    },
    enabled: !!userId && eventIds.length > 0,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });
}

/** Fetch the signed-in user's own activity history (newest first). */
export function useMyActivityLogs(userId: string | null, max = 100) {
  return useQuery({
    queryKey: ["myActivityLogs", userId, max],
    queryFn: async () => {
      if (!userId) return [];
      // No orderBy here: a userId+timestamp query would need a composite
      // index; the per-user history is small, so sort client-side.
      const snap = await getDocs(
        query(collection(db, "activity_logs"), where("userId", "==", userId), fsLimit(max))
      );
      return snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a: any, b: any) => {
          const ta = a.timestamp?.toMillis?.() ?? (Date.parse(a.createdAt || "") || 0);
          const tb = b.timestamp?.toMillis?.() ?? (Date.parse(b.createdAt || "") || 0);
          return tb - ta;
        });
    },
    enabled: !!userId,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });
}

// ────────────────────────────────────────────
// MUTATIONS (with cache invalidation)
// ────────────────────────────────────────────

export function useCreateDoc(collectionName: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: any) => {
      return addDoc(collection(db, collectionName), {
        ...data,
        createdAt: serverTimestamp(),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [collectionName] });
      qc.invalidateQueries({ queryKey: ["myListings"] });
    },
  });
}

export function useUpdateDoc(collectionName: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      return updateDoc(doc(db, collectionName, id), data);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [collectionName] });
      qc.invalidateQueries({ queryKey: ["myListings"] });
    },
  });
}

export function useDeleteDoc(collectionName: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      return deleteDoc(doc(db, collectionName, id));
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [collectionName] });
      qc.invalidateQueries({ queryKey: ["myListings"] });
      if (collectionName === "ticket_orders") {
        // Cancelling a registration must refresh the buyer's dashboards.
        qc.invalidateQueries({ queryKey: ["myTicketOrders"] });
        qc.invalidateQueries({ queryKey: ["myAttendedEvents"] });
        qc.invalidateQueries({ queryKey: ["myEventOrders"] });
      }
    },
  });
}

export function useCreateReview() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: any) => {
      return addDoc(collection(db, "reviews"), {
        ...data,
        createdAt: serverTimestamp(),
      });
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["reviews", variables.targetId] });
    },
  });
}

// ── User Image Asset Library ──

export interface UserUpload {
  id: string;
  url: string;
  publicId: string;
  folder: string;
  bytes: number;
  createdAt: any;
}

export function useUserAssets(userId: string | null) {
  return useQuery({
    queryKey: ["userAssets", userId],
    queryFn: async () => {
      if (!userId) return [];
      try {
        // 1) Explicitly tracked uploads (written by ImageUpload / MultiImageUpload).
        // Resilient: if Firestore rules block this read, fall through to the
        // harvest below instead of wiping out the whole library.
        const trackedSnap = await getDocs(
          query(collection(db, "user_uploads"), where("userId", "==", userId))
        ).catch((err) => {
          console.warn("[useUserAssets] user_uploads read blocked, using harvest only:", err?.code || err);
          return { docs: [] } as any;
        });
        const tracked = trackedSnap.docs.map((d) => ({ id: d.id, ...d.data() } as UserUpload));
        const seenUrls = new Set(tracked.map((t) => t.url));

        // 2) Harvest images already stored on the user's own docs (uploaded
        // before library tracking existed, or via untracked paths). These
        // live in Cloudinary + Firestore but have no user_uploads record.
        const ownedCols = ["businesses", "house_listings", "marketplace", "events"];
        const ownedSnaps = await Promise.all(
          ownedCols.map((c) =>
            getDocs(query(collection(db, c), where("ownerId", "==", userId), fsLimit(100))).catch(
              () => ({ docs: [] } as any)
            )
          )
        );

        const harvested: UserUpload[] = [];
        const pushHarvest = (url: unknown, publicId: unknown, folder: unknown, ts: any) => {
          if (typeof url !== "string" || seenUrls.has(url)) return;
          const isHttp = url.startsWith("http://") || url.startsWith("https://");
          const isDataUrl = url.startsWith("data:image/");
          if (!isHttp && !isDataUrl) return;
          if (url.includes("placeholder.svg")) return;
          seenUrls.add(url);
          const pid =
            typeof publicId === "string" && publicId
              ? publicId
              : isHttp
                ? (extractPublicIdFromUrl(url) ?? "")
                : "";
          harvested.push({
            id: `harvested-${ownedSnaps.length}-${harvested.length}`,
            url,
            publicId: pid,
            folder: typeof folder === "string" && folder ? folder : "listings",
            bytes: 0,
            createdAt: ts ?? null,
          } as any);
        };

        for (const snap of ownedSnaps) {
          for (const d of snap.docs as any[]) {
            const data = d.data();
            const ts = data?.updatedAt ?? data?.createdAt ?? null;
            // Singular image fields + their parallel public-id fields
            const singular: Array<[string, string]> = [
              ["image", "imagePublicId"],
              ["logo", "logoPublicId"],
              ["cover", "coverPublicId"],
              ["coverImage", "coverImagePublicId"],
              ["banner", "bannerPublicId"],
              ["flyer", "flyerPublicId"],
              ["photo", "photoPublicId"],
            ];
            for (const [urlKey, idKey] of singular) {
              pushHarvest(data?.[urlKey], data?.[idKey], undefined, ts);
            }
            // Array image fields + parallel public-id arrays
            const arrays: Array<[string, string]> = [
              ["images", "imagePublicIds"],
              ["gallery", "galleryPublicIds"],
              ["photos", "photoPublicIds"],
            ];
            for (const [arrKey, idsKey] of arrays) {
              if (Array.isArray(data?.[arrKey])) {
                const ids = Array.isArray(data?.[idsKey]) ? data[idsKey] : [];
                data[arrKey].forEach((u: unknown, i: number) => pushHarvest(u, ids[i], undefined, ts));
              }
            }
            // Room images (mini-site / hospitality listings)
            if (Array.isArray(data?.rooms)) {
              for (const room of data.rooms) {
                if (Array.isArray(room?.images)) {
                  const ids = Array.isArray(room?.imagePublicIds) ? room.imagePublicIds : [];
                  room.images.forEach((u: unknown, i: number) => pushHarvest(u, ids[i], undefined, ts));
                }
              }
            }
          }
        }

        // 3) Backfill harvested http(s) images into user_uploads so the
        // library is populated going forward (no re-upload needed). Data-URL
        // images are display-only (too large to duplicate).
        const merged: UserUpload[] = [...tracked];
        const BACKFILL_CAP = 100;
        let backfilled = 0;
        for (const h of harvested) {
          const isHttp = h.url.startsWith("http");
          if (isHttp && backfilled < BACKFILL_CAP) {
            try {
              const ref = await addDoc(collection(db, "user_uploads"), {
                userId,
                url: h.url,
                publicId: h.publicId,
                folder: h.folder,
                bytes: 0,
                createdAt: serverTimestamp(),
              });
              merged.push({ ...h, id: ref.id });
              backfilled++;
              continue;
            } catch {
              // fall through: keep display-only entry
            }
          }
          merged.push(h);
        }

        return merged.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
      } catch (err) {
        console.error("[useUserAssets] Error:", err);
        return [];
      }
    },
    enabled: !!userId,
    staleTime: 30_000,
    gcTime: 5 * 60_000,
  });
}

export function useTrackUpload() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { userId: string; url: string; publicId: string; folder: string; bytes: number }) => {
      return addDoc(collection(db, "user_uploads"), {
        ...data,
        createdAt: serverTimestamp(),
      });
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["userAssets", variables.userId] });
    },
  });
}

export function useDeleteAsset() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, userId }: { id: string; userId: string }) => {
      await deleteDoc(doc(db, "user_uploads", id));
      return id;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: ["userAssets", variables.userId] });
    },
  });
}
