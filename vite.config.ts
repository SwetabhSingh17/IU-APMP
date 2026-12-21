import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import { networkInterfaces } from "os";

export function getAllowedHosts(): string[] {
  const envHosts = (process.env.ALLOWED_HOSTS || "")
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);

  const lanHosts = Object.values(networkInterfaces())
    .flat()
    .filter((net): net is NonNullable<typeof net> => Boolean(net && net.family === "IPv4" && !net.internal))
    .map((net) => net.address);

  return Array.from(new Set(["localhost", "127.0.0.1", "::1", "[::1]", ...lanHosts, ...envHosts]));
}

export default defineConfig({
  plugins: [
    react(),
    ...(process.env.NODE_ENV !== "production" &&
      process.env.REPL_ID !== undefined
      ? [
        await import("@replit/vite-plugin-cartographer").then((m) =>
          m.cartographer(),
        ),
      ]
      : []),
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname, "client"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'wouter'],
          'vendor-ui': ['lucide-react', 'framer-motion'],
          'vendor-charts': ['recharts'],
          'vendor-utils': ['date-fns'],
        }
      }
    }
  },
  server: {
    host: true, // Listen on all addresses, including IPv4 and IPv6
    port: 5173,
    strictPort: false,
    allowedHosts: getAllowedHosts(),
  },
});
