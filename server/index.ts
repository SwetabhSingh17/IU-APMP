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
// Enable a production-safe CSP while keeping local/LAN HTTP deployments functional
// (HSTS and upgrade-insecure-requests remain gated on ENABLE_HSTS === "true").
const isDev = process.env.NODE_ENV === "development";
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: isDev ? ["'self'", "'unsafe-inline'", "'unsafe-eval'"] : ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      imgSrc: ["'self'", "data:", "blob:"],
      connectSrc: ["'self'", "ws:", "wss:"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      ...(process.env.ENABLE_HSTS === "true" ? { upgradeInsecureRequests: [] } : {}),
    },
  },
  crossOriginResourcePolicy: { policy: "same-origin" },
  hsts: process.env.ENABLE_HSTS === "true",
}));

// Configure middleware for application/json and form-url parsing with explicit size bounds.
// POST /api/admin/import mounts its own route-level 25mb JSON parser after RBAC checks.
const defaultJsonParser = express.json({ limit: "1mb" });
app.use((req: Request, res: Response, next: NextFunction) => {
  if (req.method === "POST" && req.path.replace(/\/+$/, "") === "/api/admin/import") {
    return next();
  }
  return defaultJsonParser(req, res, next);
});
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

    // 3.5 Centralized Express error handler (must be mounted after routes/middleware)
    app.use((err: any, req: Request, res: Response, next: NextFunction) => {
      if (res.headersSent) {
        return next(err);
      }

      console.error("[error]", {
        method: req.method,
        path: req.path,
        name: err?.name,
        code: err?.code,
        type: err?.type,
        status: err?.status ?? err?.statusCode,
        message: err?.message,
        stack: err?.stack,
      });

      if (err instanceof SyntaxError && (err as any).status === 400 && "body" in err) {
        return res.status(400).json({ message: "Invalid JSON payload" });
      }

      if (
        err?.type === "entity.too.large" ||
        err?.status === 413 ||
        err?.statusCode === 413 ||
        err?.code === "LIMIT_FILE_SIZE"
      ) {
        return res.status(413).json({ message: "Request payload too large" });
      }

      if (err?.name === "MulterError") {
        return res.status(400).json({ message: "Invalid file upload request" });
      }

      const rawStatus = err?.status ?? err?.statusCode;
      const status =
        typeof rawStatus === "number" && Number.isInteger(rawStatus) && rawStatus >= 400 && rawStatus < 600
          ? rawStatus
          : 500;

      if (status >= 500) {
        return res.status(status).json({ message: "Internal server error" });
      }

      const clientMessages: Record<number, string> = {
        400: "Bad request",
        401: "Unauthorized",
        403: "Forbidden",
        404: "Not found",
        415: "Unsupported media type",
        429: "Too many requests",
      };
      return res.status(status).json({ message: clientMessages[status] || "Request could not be processed" });
    });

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
