import {
  detectImageType,
  findShareImage,
  MAX_IMAGE_BYTES,
  parseSafeLink,
  type ImageType,
} from "./image-link-rules";
import { logError } from "./logger.server";

export type FetchedImage =
  | { ok: true; bytes: Uint8Array<ArrayBuffer>; type: ImageType }
  | { ok: false; error: string };

const NOT_FOUND =
  "No picture was found at that link. Instagram and Facebook often hide pictures from other sites: open the picture itself, copy its image address and paste that instead.";

// Follows redirects by hand so every hop is checked against the same link rules.
async function openLink(start: URL): Promise<{ response: Response; url: URL } | null> {
  let url = start;
  for (let hop = 0; hop < 5; hop++) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; AlyaraShop/1.0)",
        accept: "image/webp,image/png,image/jpeg,text/html;q=0.8,*/*;q=0.5",
      },
    });
    if (response.status < 300 || response.status >= 400) return { response, url };
    const location = response.headers.get("location");
    await response.body?.cancel();
    const next = location ? parseSafeLink(new URL(location, url).href) : null;
    if (!next) return null;
    url = next;
  }
  return null;
}

// Stops reading as soon as the download passes the size limit.
async function readCapped(response: Response): Promise<Uint8Array<ArrayBuffer> | null> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

async function download(link: URL): Promise<{ bytes: Uint8Array<ArrayBuffer>; url: URL } | "refused" | "too-big"> {
  const opened = await openLink(link);
  if (!opened || !opened.response.ok) {
    await opened?.response.body?.cancel();
    return "refused";
  }
  const bytes = await readCapped(opened.response);
  return bytes ? { bytes, url: opened.url } : "too-big";
}

export async function fetchImageFromLink(raw: string): Promise<FetchedImage> {
  const link = parseSafeLink(raw);
  if (!link) return { ok: false, error: "Please paste a full web link that starts with https://" };
  const tooBig: FetchedImage = { ok: false, error: "That picture is larger than 5 MB." };
  try {
    const first = await download(link);
    if (first === "too-big") return tooBig;
    if (first === "refused") return { ok: false, error: "That link didn't open. " + NOT_FOUND };
    const type = detectImageType(first.bytes);
    if (type) return { ok: true, bytes: first.bytes, type };

    // Not a picture: treat it as a page and look for the picture it shares.
    const html = new TextDecoder().decode(first.bytes.subarray(0, 1_500_000));
    const shared = findShareImage(html, first.url);
    const sharedLink = shared ? parseSafeLink(shared) : null;
    if (!sharedLink) return { ok: false, error: NOT_FOUND };
    const second = await download(sharedLink);
    if (second === "too-big") return tooBig;
    if (second === "refused") return { ok: false, error: NOT_FOUND };
    const sharedType = detectImageType(second.bytes);
    if (!sharedType) {
      return { ok: false, error: "The picture at that link isn't a JPG, PNG or WebP." };
    }
    return { ok: true, bytes: second.bytes, type: sharedType };
  } catch (error) {
    logError("fetchImageFromLink failed", { error: error });
    return { ok: false, error: "That link couldn't be reached. Please check it and try again." };
  }
}
