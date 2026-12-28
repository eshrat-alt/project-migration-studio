// Link-preview (Open Graph / Twitter Card) metadata helpers.
// Crawlers need absolute image + page URLs, so everything here resolves against
// the site origin: VITE_SITE_URL when set, otherwise the Vercel URL at runtime,
// otherwise the current browser origin (or localhost during SSR in dev).

export const SITE_NAME = "Alyara Perfumes";
export const DEFAULT_PREVIEW_IMAGE = "/og-image.jpg";
export const PREVIEW_IMAGE_WIDTH = "1200";
export const PREVIEW_IMAGE_HEIGHT = "630";

function configuredOrigin(): string | undefined {
  const fromVite = (import.meta.env["VITE_SITE_URL"] as string | undefined)?.trim();
  if (fromVite) return fromVite;

  if (typeof process !== "undefined" && process.env) {
    const explicit = (process.env["VITE_SITE_URL"] ?? process.env["SITE_URL"])?.trim();
    if (explicit) return explicit;
    if (process.env["VERCEL_PROJECT_PRODUCTION_URL"]) {
      return `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`;
    }
    if (process.env["VERCEL_URL"]) return `https://${process.env["VERCEL_URL"]}`;
  }
  return undefined;
}

export function siteOrigin(): string {
  const configured = configuredOrigin();
  if (configured) return configured.replace(/\/+$/, "");
  if (typeof window !== "undefined") return window.location.origin;
  return "http://localhost:3000";
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${siteOrigin()}${path.startsWith("/") ? path : `/${path}`}`;
}

export interface PreviewMetaInput {
  title: string;
  description: string;
  /** Site-relative page path, e.g. "/shop" or "/product/<id>". Adds og:url. */
  path?: string;
  /** Image URL or site-relative path. Falls back to the branded /og-image.jpg. */
  image?: string | null;
  imageAlt?: string;
  type?: "website" | "product" | "article";
}

/**
 * Returns the full <head> meta list for a page: title, description, Open Graph
 * and Twitter Card tags. Use this from every content route's head().
 */
export function previewMeta({
  title,
  description,
  path,
  image,
  imageAlt,
  type = "website",
}: PreviewMetaInput) {
  const usingDefaultImage = !image;
  const imageUrl = absoluteUrl(image || DEFAULT_PREVIEW_IMAGE);
  const alt = imageAlt || title;
  const url = path ? absoluteUrl(path) : undefined;

  return [
    { title },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    { property: "og:type", content: type },
    { property: "og:site_name", content: SITE_NAME },
    { property: "og:locale", content: "en_US" },
    ...(url ? [{ property: "og:url", content: url }] : []),
    { property: "og:image", content: imageUrl },
    ...(usingDefaultImage
      ? [
          { property: "og:image:width", content: PREVIEW_IMAGE_WIDTH },
          { property: "og:image:height", content: PREVIEW_IMAGE_HEIGHT },
        ]
      : []),
    { property: "og:image:alt", content: alt },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "twitter:title", content: title },
    { name: "twitter:description", content: description },
    { name: "twitter:image", content: imageUrl },
    { name: "twitter:image:alt", content: alt },
  ];
}
