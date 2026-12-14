/**
 * Mini-site catalogue — restaurants, hotels and shortlets that have a
 * Citivas "mini website" (own page, gallery, menu / rooms, ordering).
 *
 * Every seeded entry is flagged `listedBy: "admin"` so the admin dashboard
 * can identify and remove them. Removals are stored in Firestore
 * (`mini_site_removals/{slug}`) so a delete in the dashboard also hides the
 * mini site inside the app.
 */

export type MiniSiteType = "restaurant" | "hotel" | "shortlet";

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  section: string;
  image?: string;
  popular?: boolean;
}

export interface RoomType {
  id: string;
  name: string;
  description: string;
  price: number;
  capacity: number;
  beds: number;
  image?: string;
  imagePublicId?: string;
}

export interface MiniSite {
  slug: string;
  name: string;
  type: MiniSiteType;
  tagline: string;
  description: string;
  cover: string;
  gallery: string[];
  logo?: string;
  logoPublicId?: string;
  imagePublicId?: string;
  coverPublicId?: string;
  galleryPublicIds?: string[];
  city: string;
  address: string;
  phone: string;
  whatsapp: string;
  email: string;
  website?: string;
  hours: string;
  rating: number;
  reviews: number;
  priceFrom: number;
  tags: string[];
  amenities: string[];
  menu?: MenuItem[];
  rooms?: RoomType[];
  /** Unified stay/property fields — shared by seeded mini sites and
   *  properties users list from the dashboard, so both render identically. */
  propertyType?: string;
  guests?: number;
  bedrooms?: number;
  bathrooms?: number;
  checkIn?: string;
  checkOut?: string;
  state?: string;
  priceUnit?: string;
  sellerType?: "individual" | "business";
  status?: string;
  hostName?: string;
  listedBy: "admin" | "user";
  listedOn: string;
  /** Firestore id when the mini site comes from a user listing. */
  sourceId?: string;
  sourceCollection?: "house_listings" | "marketplace";
}



/**
 * Tolerant slug matching so a mini site opens whether the link used the
 * stored slug, a name-only slug (e.g. `asemi-shortlets`) or the raw doc id.
 */
export const findMiniSite = <T extends { slug: string; name: string; id?: string }>(
  sites: T[],
  slug?: string
): T | undefined => {
  if (!slug) return undefined;
  const key = slug.toLowerCase();
  return (
    sites.find((s) => s.slug.toLowerCase() === key) ??
    sites.find((s) => slugifyName(s.name) === key) ??
    sites.find((s) => s.slug.toLowerCase().startsWith(key) || key.startsWith(s.slug.toLowerCase())) ??
    sites.find((s) => (s as any).id === slug)
  );
};


/** Naira symbol written as an escape so editors/builds can't mangle it. */
export const formatNaira = (value: number) =>
  `\u20A6${value.toLocaleString("en-NG")}`;

export const MINI_SITE_TYPE_LABEL: Record<MiniSiteType, string> = {
  restaurant: "Restaurant",
  hotel: "Hotel",
  shortlet: "Shortlet",
};

export const slugifyName = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "listing";

/** Slug used for user-listed properties: readable name + short doc id. */
export const propertySlug = (title: string, id: string) =>
  `${slugifyName(title)}-${id.slice(0, 6)}`;

const num = (v: unknown, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

const str = (v: unknown, fallback = "") =>
  typeof v === "string" && v.trim() ? v.trim() : fallback;

/**
 * Maps a Firestore `house_listings` document onto the exact same MiniSite
 * shape the seeded catalogue uses, so a user-created shortlet (e.g. Asemi)
 * and a seeded mini site render with identical fields on `/m/:slug`.
 */
export function propertyDocToMiniSite(id: string, raw: Record<string, any>): MiniSite {
  const name = str(raw.title, "Untitled property");
  const propertyType = str(raw.type ?? raw.propertyType, "Shortlet apartment");
  const city = str(raw.city) || str(raw.location, "Nigeria");
  const state = str(raw.state);
  const cover = str(raw.image ?? raw.imageUrl, "/placeholder.svg");
  const gallery: string[] = Array.isArray(raw.gallery) && raw.gallery.length
    ? raw.gallery.filter((g: unknown) => typeof g === "string")
    : Array.isArray(raw.images) && raw.images.length
    ? raw.images.filter((g: unknown) => typeof g === "string")
    : [cover];
  const roomsArr: any[] = Array.isArray(raw.rooms) ? raw.rooms : [];
  const cheapestRoom = roomsArr.reduce((min: number, r: any) => {
    const p = num(r?.pricePerNight ?? r?.price);
    return p > 0 && (!min || p < min) ? p : min;
  }, 0);
  const price = num(raw.pricePerNight ?? raw.priceFrom ?? raw.price, cheapestRoom);
  const amenities: string[] = Array.isArray(raw.amenities) && raw.amenities.length
    ? raw.amenities
    : ["24h power", "Self check-in", "Free wifi", "Secure parking"];
  const bedrooms = num(raw.bedrooms, 1);
  const bathrooms = num(raw.bathrooms, 1);
  const guests = num(raw.guests, bedrooms * 2);

  return {
    slug: str(raw.slug) || propertySlug(name, id),
    name,
    type: /hotel/i.test(propertyType) ? "hotel" : "shortlet",
    tagline: str(raw.tagline, `${propertyType} • ${[city, state].filter(Boolean).join(", ")}`),
    description: str(
      raw.description,
      `${name} is a ${propertyType.toLowerCase()} in ${city}. Contact the host for availability, rates and check-in details.`
    ),
    cover,
    gallery,
    logo: str(raw.logo) || undefined,
    logoPublicId: str(raw.logoPublicId) || undefined,
    imagePublicId: str(raw.imagePublicId ?? raw.imageCloudinaryId) || undefined,
    coverPublicId: str(raw.coverPublicId ?? raw.coverCloudinaryId) || undefined,
    galleryPublicIds: Array.isArray(raw.galleryPublicIds) && raw.galleryPublicIds.length
      ? raw.galleryPublicIds.filter((g: unknown) => typeof g === "string")
      : undefined,
    city: [city, state].filter(Boolean).join(", "),
    address: str(raw.address) || [city, state].filter(Boolean).join(", "),
    phone: str(raw.phone, "+234 000 000 0000"),
    whatsapp: str(raw.whatsapp) || str(raw.phone).replace(/\D/g, ""),
    email: str(raw.email, "hello@citivas.ng"),
    website: str(raw.website) || undefined,
    hours: `Check-in ${str(raw.checkIn, "14:00")} · Check-out ${str(raw.checkOut, "12:00")}`,
    rating: num(raw.rating, 0),
    reviews: num(raw.reviews, 0),
    priceFrom: price,
    tags: Array.isArray(raw.tags) && raw.tags.length ? raw.tags : [propertyType, city].filter(Boolean),
    amenities,
    rooms: [
      {
        id: `${id}-unit`,
        name: `${bedrooms} bedroom ${propertyType.toLowerCase()}`,
        description: `${bedrooms} bedroom · ${bathrooms} bathroom · sleeps ${guests}.`,
        price,
        capacity: guests,
        beds: bedrooms,
        image: cover,
        imagePublicId: str(raw.imagePublicId ?? raw.imageCloudinaryId) || undefined,
      },
    ],
    propertyType,
    guests,
    bedrooms,
    bathrooms,
    checkIn: str(raw.checkIn, "14:00"),
    checkOut: str(raw.checkOut, "12:00"),
    state,
    priceUnit: str(raw.priceUnit, "night"),
    sellerType: raw.sellerType === "business" ? "business" : "individual",
    status: str(raw.status, "Published"),
    hostName: str(raw.hostName ?? raw.ownerName, "Citivas host"),
    listedBy: "user",
    listedOn:
      typeof raw.createdAt?.toDate === "function"
        ? raw.createdAt.toDate().toISOString()
        : str(raw.listedOn, new Date().toISOString()),
    sourceId: id,
    sourceCollection: "house_listings",
  };
}

/** Convert a marketplace listing (property/shortlet/hotel) to MiniSite shape. */
export function marketplaceDocToMiniSite(id: string, raw: Record<string, any>): MiniSite {
  const name = str(raw.title, "Untitled property");
  const category = str(raw.category, "Property").toLowerCase();
  const isProperty = /property|shortlet|hotel|apartment|house|real.estate/i.test(category);
  const propertyType = isProperty ? str(raw.category, "Shortlet apartment") : "Shortlet apartment";
  const city = str(raw.city) || str(raw.location, "Nigeria");
  const state = str(raw.state);
  const cover = str(raw.image, "/placeholder.svg");
  const gallery: string[] = Array.isArray(raw.images) && raw.images.length
    ? raw.images.filter((g: unknown) => typeof g === "string")
    : [cover];
  const roomsArr: any[] = Array.isArray(raw.rooms) ? raw.rooms : [];
  const cheapestRoom = roomsArr.reduce((min: number, r: any) => {
    const p = num(r?.pricePerNight ?? r?.price);
    return p > 0 && (!min || p < min) ? p : min;
  }, 0);
  const price = num(raw.pricePerNight ?? raw.priceFrom ?? raw.price, cheapestRoom);
  const amenities: string[] = Array.isArray(raw.amenities) && raw.amenities.length
    ? raw.amenities
    : ["24h power", "Self check-in", "Free wifi", "Secure parking"];
  const bedrooms = num(raw.bedrooms, 1);
  const bathrooms = num(raw.bathrooms, 1);
  const guests = num(raw.guests, bedrooms * 2);

  return {
    slug: str(raw.slug) || propertySlug(name, id),
    name,
    type: /hotel/i.test(propertyType) ? "hotel" : "shortlet",
    tagline: str(raw.tagline, `${propertyType} • ${[city, state].filter(Boolean).join(", ")}`),
    description: str(
      raw.description,
      `${name} is a ${propertyType.toLowerCase()} in ${city}. Contact the host for availability, rates and check-in details.`
    ),
    cover,
    gallery,
    logo: str(raw.logo) || undefined,
    logoPublicId: str(raw.logoPublicId) || undefined,
    imagePublicId: str(raw.imagePublicId ?? raw.imageCloudinaryId) || undefined,
    coverPublicId: str(raw.coverPublicId ?? raw.coverCloudinaryId) || undefined,
    galleryPublicIds: Array.isArray(raw.galleryPublicIds) && raw.galleryPublicIds.length
      ? raw.galleryPublicIds.filter((g: unknown) => typeof g === "string")
      : undefined,
    city: [city, state].filter(Boolean).join(", "),
    address: str(raw.address) || [city, state].filter(Boolean).join(", "),
    phone: str(raw.phone, "+234 000 000 0000"),
    whatsapp: str(raw.whatsapp) || str(raw.phone).replace(/\D/g, ""),
    email: str(raw.email, "hello@citivas.ng"),
    website: str(raw.website) || undefined,
    hours: `Check-in ${str(raw.checkIn, "14:00")} · Check-out ${str(raw.checkOut, "12:00")}`,
    rating: num(raw.rating, 0),
    reviews: num(raw.reviews, 0),
    priceFrom: price,
    tags: Array.isArray(raw.tags) && raw.tags.length ? raw.tags : [propertyType, city].filter(Boolean),
    amenities,
    rooms: [
      {
        id: `${id}-unit`,
        name: `${bedrooms} bedroom ${propertyType.toLowerCase()}`,
        description: `${bedrooms} bedroom · ${bathrooms} bathroom · sleeps ${guests}.`,
        price,
        capacity: guests,
        beds: bedrooms,
        image: cover,
        imagePublicId: str(raw.imagePublicId ?? raw.imageCloudinaryId) || undefined,
      },
    ],
    propertyType,
    guests,
    bedrooms,
    bathrooms,
    checkIn: str(raw.checkIn, "14:00"),
    checkOut: str(raw.checkOut, "12:00"),
    state,
    priceUnit: str(raw.priceUnit, "night"),
    sellerType: raw.sellerType === "business" ? "business" : "individual",
    status: str(raw.status, "Published"),
    hostName: str(raw.hostName ?? raw.ownerName, "Citivas host"),
    listedBy: "user",
    listedOn:
      typeof raw.createdAt?.toDate === "function"
        ? raw.createdAt.toDate().toISOString()
        : str(raw.listedOn, new Date().toISOString()),
    sourceId: id,
    sourceCollection: "marketplace",
  };
}
