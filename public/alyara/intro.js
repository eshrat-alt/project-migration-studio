/* Alyara Perfumes — cinematic first-visit introduction.
 * Based on the provided intro.js; adapted for the TanStack Start app:
 *  - sessionStorage-gated (once per browser tab session)
 *  - object-fit: contain (no stretching, distortion or cropping)
 *  - full 3-second playback, 600ms fade-out + homepage fade-in
 *  - ivory #F9F6EC backdrop, espresso #31271D Skip Intro button
 *  - scroll lock, reduced-motion, playback-failure and safety timeouts
 */
(() => {
  "use strict";

  const SESSION_KEY = "alyara_intro_seen";
  const FADE_MS = 600;
  const SAFETY_MS = 10000;
  const STARTUP_MS = 2000;
  const IVORY = "#F9F6EC";

  const reducedMotion = () =>
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const sessionSeen = () => {
    try {
      return sessionStorage.getItem(SESSION_KEY) === "1";
    } catch {
      return false;
    }
  };

  const markSeen = () => {
    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* storage unavailable (private mode) — intro still works */
    }
  };

  const boot = () => {
    const script = document.currentScript;
    if (
      !script ||
      !document.body ||
      document.getElementById("alyara-ivory") ||
      reducedMotion() ||
      navigator.connection?.saveData ||
      sessionSeen()
    ) {
      return;
    }

    markSeen();

    const rootEl = document.documentElement;
    const bodyEl = document.body;
    const prevHtmlBg = rootEl.style.backgroundColor;
    const prevHtmlOverflow = rootEl.style.overflow;
    const prevBodyOverflow = bodyEl.style.overflow;
    const prevBodyOpacity = bodyEl.style.opacity;

    // Ivory backdrop before first paint and scroll lock while the intro is visible.
    rootEl.style.backgroundColor = IVORY;
    rootEl.style.overflow = "hidden";
    bodyEl.style.overflow = "hidden";
    // Hide the page instantly behind the opaque overlay; enable transition only for reveal.
    bodyEl.style.transition = "none";
    bodyEl.style.opacity = "0";

    const layer = document.createElement("div");
    layer.id = "alyara-ivory";
    layer.style.cssText = [
      "position:fixed",
      "inset:0",
      "width:100%",
      "height:100dvh",
      "z-index:2147483647",
      `background:${IVORY}`,
      "display:flex",
      "align-items:center",
      "justify-content:center",
      "overflow:hidden",
      `transition:opacity ${FADE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
    ].join(";");

    // Shadow DOM keeps the intro's styles isolated from the storefront.
    const shadow = layer.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }
        .stage { position: fixed; inset: 0; display: flex; align-items: center;
                 justify-content: center; background: ${IVORY}; }
        video { display: block; width: 100%; height: 100%;
                object-fit: contain; object-position: center;
                background: ${IVORY}; }
        button {
          position: fixed;
          bottom: calc(16px + env(safe-area-inset-bottom, 0px));
          right: clamp(16px, 4vw, 40px);
          z-index: 2;
          background: transparent;
          color: #31271D;
          border: 0;
          border-radius: 0;
          cursor: pointer;
          padding: 12px 8px;
          font: 400 11px/1 "Jost", Arial, sans-serif;
          letter-spacing: 0.22em;
          text-transform: uppercase;
          opacity: 0.82;
          transition: opacity 200ms ease;
        }
        button:hover, button:focus-visible { opacity: 1; }
        button:focus-visible { outline: 1px solid #31271D; outline-offset: 2px; }
      </style>
      <div class="stage">
        <video muted playsinline autoplay preload="auto" aria-label="Alyara Perfumes introduction"></video>
        <button type="button">Skip intro</button>
      </div>`;

    const film = shadow.querySelector("video");
    const skip = shadow.querySelector("button");
    let dismissed = false;
    let safetyTimer = 0;
    let startupTimer = 0;
    let removeTimer = 0;

    const restoreScrollAndReveal = () => {
      rootEl.style.overflow = prevHtmlOverflow;
      bodyEl.style.overflow = prevBodyOverflow;
      rootEl.style.backgroundColor = prevHtmlBg;
      bodyEl.style.transition = `opacity ${FADE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      bodyEl.style.opacity = prevBodyOpacity || "1";
    };

    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      clearTimeout(safetyTimer);
      clearTimeout(startupTimer);
      document.removeEventListener("keydown", onKeyDown);
      skip.disabled = true;
      // Restore scrolling and start both transitions in the same frame.
      restoreScrollAndReveal();
      layer.style.opacity = "0";
      removeTimer = window.setTimeout(() => {
        try { film.pause(); } catch { /* ignore */ }
        film.removeAttribute("src");
        film.load();
        layer.remove();
      }, FADE_MS + 40);
    };

    const onKeyDown = (event) => {
      if (event.key === "Escape") dismiss();
    };

    skip.addEventListener("click", dismiss);
    document.addEventListener("keydown", onKeyDown);
    film.addEventListener("ended", dismiss);
    film.addEventListener("error", dismiss);
    film.addEventListener("playing", () => clearTimeout(startupTimer));

    // Append to <html>, not <body>, so body's fade-in does not affect the overlay.
    rootEl.appendChild(layer);

    // Only the selected video is ever requested.
    const isPortraitMobile =
      window.matchMedia &&
      window.matchMedia("(orientation: portrait) and (max-width: 1024px)").matches;
    const file = isPortraitMobile ? "alyara-mobile.mp4" : "alyara-desktop.mp4";
    film.src = new URL(file, script.src).href;
    film.muted = true;
    film.play().catch(dismiss);

    startupTimer = window.setTimeout(dismiss, STARTUP_MS);
    safetyTimer = window.setTimeout(dismiss, SAFETY_MS);
  };

  if (document.body) boot();
  else document.addEventListener("DOMContentLoaded", boot, { once: true });
})();
