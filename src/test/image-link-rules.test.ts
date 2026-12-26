import { describe, expect, it } from "vitest";
import { detectImageType, findShareImage, parseSafeLink } from "@/lib/image-link-rules";

describe("picture link rules", () => {
  it("accepts ordinary public web links", () => {
    expect(parseSafeLink(" https://scontent.cdninstagram.com/v/pic.jpg?x=1 ")?.hostname).toBe(
      "scontent.cdninstagram.com",
    );
  });

  it("refuses links that are not public web addresses", () => {
    for (const link of [
      "not a link",
      "ftp://example.com/a.jpg",
      "http://localhost/a.jpg",
      "http://127.0.0.1/a.jpg",
      "http://192.168.1.5/a.jpg",
      "http://[::1]/a.jpg",
      "https://user:pass@example.com/a.jpg",
      "https://printer.local/a.jpg",
    ]) {
      expect(parseSafeLink(link), link).toBeNull();
    }
  });

  it("recognises JPG, PNG and WebP files by their contents", () => {
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe("image/png");
    const webp = new TextEncoder().encode("RIFF0000WEBPVP8 ");
    expect(detectImageType(webp)).toBe("image/webp");
    expect(detectImageType(new TextEncoder().encode("<!doctype html>"))).toBeNull();
  });

  it("finds the picture a post shares", () => {
    const base = new URL("https://www.instagram.com/p/abc/");
    const html = `<head><meta name="description" content="x"><meta content="https://cdn.example.com/p.jpg?a=1&amp;b=2" property="og:image" /></head>`;
    expect(findShareImage(html, base)).toBe("https://cdn.example.com/p.jpg?a=1&b=2");
    expect(findShareImage("<head><title>Login</title></head>", base)).toBeNull();
  });
});
