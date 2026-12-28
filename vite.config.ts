import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import tailwindcss from "@tailwindcss/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig, type Plugin } from "vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { securityHeaders } from "./src/lib/security-headers.server";

// Nitro's dev middleware assumes a request with `Sec-Fetch-Dest: image` is a static
// asset and skips TanStack Start server routes, so <img src="/api/..."> 404s in dev
// (curl works because it sends no such header). Normalise it for /api/* so image
// routes like /api/public/product-image/<id> reach their handler.
function devApiAssetFix(): Plugin {
  return {
    name: "dev-api-asset-fix",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith("/api/") && req.headers["sec-fetch-dest"]) {
          req.headers["sec-fetch-dest"] = "empty";
        }
        // Set before Nitro handles the request; Vite's server.headers is too late
        // for dev responses served by Nitro's middleware.
        for (const [key, value] of Object.entries(securityHeaders(false))) {
          res.setHeader(key, value);
        }
        next();
      });
    },
  };
}

// TanStack Start on Vercel: production builds use Nitro's Vercel preset (emits
// .vercel/output, detected via vercel.json). Local dev uses Nitro's plain dev
// server so API routes such as /api/public/product-image/<name>.jpg work.
export default defineConfig({
  // Allow sharing local dev via Cloudflare Tunnel / LAN (Vite 8 blocks unknown Host headers by default).
  server: { port: 3000, allowedHosts: true },
  // Vite's preview CORS middleware answers cross-origin OPTIONS with 204 before
  // our request middleware runs, so let the app's own 403 check handle preflights
  // in `vite preview` too (this does not weaken CORS or CSRF protections).
  preview: { cors: false },
  optimizeDeps: {
    // Pre-bundle the UI libraries up front so Vite does not re-optimize
    // (and rewrite its cache dir) mid-session when a page is first visited.
    include: [
      "react",
      "react-dom",
      "recharts",
      "lucide-react",
      "sonner",
      "date-fns",
      "zod",
      "clsx",
      "tailwind-merge",
      "class-variance-authority",
      "cmdk",
      "vaul",
      "input-otp",
      "react-day-picker",
      "react-hook-form",
      "@hookform/resolvers",
      "react-resizable-panels",
      "embla-carousel-react",
      "@supabase/supabase-js",
      "@radix-ui/react-accordion",
      "@radix-ui/react-alert-dialog",
      "@radix-ui/react-avatar",
      "@radix-ui/react-checkbox",
      "@radix-ui/react-collapsible",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-popover",
      "@radix-ui/react-progress",
      "@radix-ui/react-radio-group",
      "@radix-ui/react-scroll-area",
      "@radix-ui/react-select",
      "@radix-ui/react-separator",
      "@radix-ui/react-slider",
      "@radix-ui/react-slot",
      "@radix-ui/react-switch",
      "@radix-ui/react-tabs",
      "@radix-ui/react-toggle",
      "@radix-ui/react-toggle-group",
      "@radix-ui/react-tooltip",
    ],
  },
  plugins: [
    tanstackStart(),
    devApiAssetFix(),
    nitro(
      process.env["NODE_ENV"] === "production"
        ? { preset: process.env["NITRO_PRESET"] ?? "vercel" }
        : {},
    ),
    viteReact(),
    tailwindcss(),
    tsConfigPaths(),
  ],
});
