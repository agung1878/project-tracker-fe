import { defineConfig, loadEnv, type ProxyOptions } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.API_PROXY_TARGET || "http://127.0.0.1:8080";
  const url = new URL(target);
  if (
    url.protocol !== "http:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error("API_PROXY_TARGET must be a plain HTTP loopback origin.");
  }
  const proxy: Record<string, ProxyOptions> = {};
  for (const path of ["/api", "/healthz", "/readyz"]) {
    proxy[path] = {
      target,
      changeOrigin: true,
      configure(server) {
        server.on("proxyReq", (outgoing, request) => {
          // The Go API compares Origin to Host. Translate only our own Vite
          // origin; leave foreign origins intact so the backend rejects them.
          if (request.headers.origin === `http://${request.headers.host}`) {
            outgoing.setHeader("Origin", url.origin);
          }
        });
      },
    };
  }
  return {
    plugins: [react()],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
  };
});
