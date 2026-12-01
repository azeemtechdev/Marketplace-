// Change the name here and it changes everywhere in the app.
export const APP_NAME = "Marketplace";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
).replace(/\/$/, "");

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** False until .env.local has been filled in (see supabase/README.md). */
export const isSupabaseConfigured =
  SUPABASE_URL.startsWith("http") &&
  !SUPABASE_URL.includes("YOUR_PROJECT_REF") &&
  SUPABASE_KEY.length > 20;

export function storeLink(slug: string) {
  return `${SITE_URL}/s/${slug}`;
}

const naira = new Intl.NumberFormat("en-NG", {
  style: "currency",
  currency: "NGN",
  maximumFractionDigits: 0,
});
export function formatNaira(amount: number | string) {
  return naira.format(Number(amount));
}

/**
 * Only allow redirects to pages inside the app. Rejects "//host" and "/\\host"
 * (browsers treat a backslash like a slash, which would leave the site).
 */
export function safeNext(next: unknown, fallback = "/") {
  return typeof next === "string" && /^\/(?![/\\])[^\\\u0000-\u001f]*$/.test(next)
    ? next
    : fallback;
}

/**
 * Small version of a product photo for lists and cards. Photos uploaded
 * with a small copy are named "...-l.jpg" (large) and "...-s.jpg" (small).
 */
export function thumbUrl(url: string | undefined) {
  return url?.replace(/-l\.jpg$/, "-s.jpg");
}

export const NIGERIAN_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
  "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
  "FCT (Abuja)", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina",
  "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo",
  "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Supabase returns a joined row as an object or a one-item list; take the row. */
export function one<T>(value: T | T[] | null | undefined): T | null {
  return Array.isArray(value) ? (value[0] ?? null) : (value ?? null);
}
