/**
 * Server Entry Point — APMS (Academic Project Management System)
 *
 * Bootstraps the Express application with:
 *  1. JSON/URL-encoded body parsing
 *  2. Request logging middleware (API routes only)
 *  3. Passport.js session authentication
 *  4. REST API route registration
 *  5. Vite dev server (development) or static file serving (production)
 *  6. Database migration runner on startup
 *
 * Listens on all network interfaces (0.0.0.0) for LAN dev access.
 */
import "dotenv/config";
import express, { type Request, Response, NextFunction } from "express";
import helmet from "helmet";
import { registerRoutes } from "./routes";
import { setupVite, serveStatic, log } from "./vite";
import { runMigrations, db } from "./db";
import { DBStorage } from "./db-storage";
import passport from "passport";
import { createServer } from "http";
import { setupAuth } from "./auth";
import { setupWebSocket } from "./websocket";

// Initialize core express application instance
const app = express();

// Security: Set robust HTTP headers via helmet
// In local/LAN deployments (HTTP), disable HSTS and CSP upgrade-insecure-requests
// so remote LAN clients and local browsers are not forcibly upgraded to HTTPS.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
  hsts: process.env.ENABLE_HSTS === "true",
}));

// Configure middleware for application/json and form-url parsing with explicit size bounds
app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: false, limit: "2mb" }));

/**
 * Diagnostics & Logging Middleware
 * Captures request latency and JSON body responses for all `/api` routes
 * to facilitate telemetry and debugging.
 */
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, any> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (res.statusCode >= 400 && capturedJsonResponse?.message) {
        logLine += ` — ${String(capturedJsonResponse.message).slice(0, 200)}`;
      }
      log(logLine);
    }
  });

  next();
});

// Create storage instance
const storage = new DBStorage();

// Setup authentication
setupAuth(app, storage);

// Register routes
registerRoutes(app, storage);

// Start server
const port = process.env.PORT || 3000;

/**
 * Application Bootstrap Function
 * Ensures deterministic startup sequence:
 * 1. Database schema migration
 * 2. HTTP server bindings
 * 3. Environment-aware static routing or Vite HMR hook
 */
async function startServer(): Promise<void> {
  try {
    // 1. Validate DB schema before serving traffic
    await runMigrations();

    // 1.5 Initialize default admin user (safe to run after DB connection is verified)
    await storage.initializeDefaultUser();

    // 2. Initialize bound physical web server
    const server = createServer(app);

    // 2.5 Initialize WebSocket Server (session-authenticated)
    setupWebSocket(server, storage);

    // 3. Mount assets dynamically based on environment
    if (process.env.NODE_ENV === "development") {
      await setupVite(app, server);
    } else {
      serveStatic(app);
    }

    // 4. Begin accepting incoming requests explicitly on all IPv4 network interfaces
    server.listen(Number(port), "0.0.0.0", async () => {
      log(`Server running on port ${port}`);
      log(`Local: http://localhost:${port}`);

      // Probe OS interfaces for broadcast IP
      const { networkInterfaces } = await import('os');
      const nets = networkInterfaces();
      const networkIP = Object.values(nets)
        .flat()
        .find(net => net?.family === 'IPv4' && !net.internal)?.address;

      if (networkIP) {
        log(`Network: http://${networkIP}:${port}`);
      }
    });
  } catch (error) {
    console.error("Failed to start server. System halted:", error);
    process.exit(1);
  }
}

// Invoke boot procedure
startServer();
