// Rules for "use a picture from a link" in the admin panel. Pure and safe to test.

export type ImageType = "image/jpeg" | "image/png" | "image/webp";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// Only ordinary public web addresses are fetched: no sign-in details, no bare machine names
// and no numeric addresses, so a link can never point the server at a private network.
export function parseSafeLink(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (!host.includes(".") || host.includes(":") || host.startsWith("[")) return null;
  if (/^[0-9.]+$/.test(host)) return null;
  if (/\.(local|localhost|internal|lan|home|corp)$/.test(host)) return null;
  return url;
}

// The picture type is read from the file itself, never from what the other site claims.
export function detectImageType(bytes: Uint8Array): ImageType | null {
  const at = (i: number) => bytes[i] ?? -1;
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) return "image/jpeg";
  if (at(0) === 0x89 && at(1) === 0x50 && at(2) === 0x4e && at(3) === 0x47) return "image/png";
  const text = (from: number) => String.fromCharCode(at(from), at(from + 1), at(from + 2), at(from + 3));
  if (bytes.length >= 12 && text(0) === "RIFF" && text(8) === "WEBP") return "image/webp";
  return null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#x27;|&#39;/gi, "'")
    .replace(/&#x2F;|&#47;/gi, "/");
}

// A post or product page names its main picture in a "share image" tag; this finds it.
export function findShareImage(html: string, base: URL): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    if (!/(?:property|name)\s*=\s*["']?(?:og:image(?::secure_url)?|twitter:image)["'\s/>]/i.test(tag)) {
      continue;
    }
    const match = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    const value = match?.[1] ?? match?.[2];
    if (!value) continue;
    try {
      return new URL(decodeEntities(value.trim()), base).href;
    } catch {
      continue;
    }
  }
  return null;
}
