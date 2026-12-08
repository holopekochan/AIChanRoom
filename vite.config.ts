import { defineConfig, type ProxyOptions } from "vite";
import { PROXY_TARGETS } from "./src/proxyTargets";
import { aichanBridgePlugin } from "./tools/vite-bridge.mjs";

// When you run the game locally (npm run dev / npm run preview), AI requests can go
// through this small local proxy, so providers that block browser requests (CORS) still work.
// Your keys only travel from your browser to your own computer and on to the provider.

function proxies(): Record<string, ProxyOptions> {
  const out: Record<string, ProxyOptions> = {};
  for (const [id, target] of Object.entries(PROXY_TARGETS)) {
    // A regular expression key, so /proxy/moonshot never catches /proxy/moonshotcn.
    out[`^/proxy/${id}(?=/|\\?|$)`] = {
      target,
      changeOrigin: true,
      rewrite: (p) => p.replace(new RegExp(`^/proxy/${id}`), ""),
      configure: (proxy) => {
        // Strip browser-origin headers and cookies so providers treat this like a server request
        // and nothing from other local apps leaks out.
        proxy.on("proxyReq", (req) => {
          req.removeHeader("origin");
          req.removeHeader("referer");
          req.removeHeader("cookie");
        });
        proxy.on("proxyRes", (res) => {
          delete res.headers["set-cookie"];
        });
      },
    };
  }
  return out;
}

export default defineConfig({
  base: "./",
  plugins: [aichanBridgePlugin()],
  server: { proxy: proxies() },
  preview: { proxy: proxies() },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 3000, target: "es2022" },
});
