import passport from "passport";
import { Strategy as LocalStrategy } from "passport-local";
import { Express, Request, Response, NextFunction } from "express";
import session from "express-session";
import { rateLimit } from "express-rate-limit";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { DBStorage } from "./db-storage";
import { User as SelectUser, UserRole, normalizeGithubProfile } from "@shared/schema";
import { z } from "zod";

/**
 * Rate limiter for authentication endpoints (login, register).
 * Limits failed attempts per IP to mitigate brute-force attacks without blocking legitimate users.
 */
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  skipSuccessfulRequests: true,
  message: { message: "Too many failed attempts. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

let ephemeralDevSecret: string | null = null;

/**
 * Resolves the Express session HMAC secret.
 * Production requires an explicit SESSION_SECRET; development generates a per-process secret.
 */
const PLACEHOLDER_SESSION_SECRET = "change-me-to-a-secure-random-string";

export function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length > 0) {
    if (process.env.NODE_ENV === "production") {
      if (configured === PLACEHOLDER_SESSION_SECRET) {
        throw new Error(
          "FATAL: SESSION_SECRET is set to the default placeholder value. Configure a strong random secret in production."
        );
      }
      if (configured.length < 32) {
        throw new Error(
          "FATAL: SESSION_SECRET must be at least 32 characters long in production."
        );
      }
    }
    return process.env.SESSION_SECRET!;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("FATAL: SESSION_SECRET environment variable must be configured in production.");
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = randomBytes(32).toString("hex");
    console.warn("[security] SESSION_SECRET not set; using ephemeral development secret.");
  }
  return ephemeralDevSecret;
}

declare global {
  namespace Express {
    interface User extends SelectUser { }
  }
}

const scryptAsync = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

const SCRYPT_HASH_PATTERN = /^[0-9a-f]{128}\.[0-9a-f]{32}$/i;

export async function comparePasswords(supplied: string, stored: string): Promise<boolean> {
  if (!supplied || !stored) return false;

  if (SCRYPT_HASH_PATTERN.test(stored)) {
    try {
      const [hashed, salt] = stored.split(".");
      const hashedBuf = Buffer.from(hashed, "hex");
      const suppliedBuf = (await scryptAsync(supplied, salt, 64)) as Buffer;
      return hashedBuf.length === suppliedBuf.length && timingSafeEqual(hashedBuf, suppliedBuf);
    } catch (err) {
      console.error("Error evaluating hashed password:", err);
      return false;
    }
  }

  // Fallback for legacy unhashed plaintext passwords in database (timing-safe comparison)
  try {
    const storedBuf = Buffer.from(stored, "utf8");
    const suppliedBuf = Buffer.from(supplied, "utf8");
    if (storedBuf.length !== suppliedBuf.length) {
      return false;
    }
    return timingSafeEqual(storedBuf, suppliedBuf);
  } catch (err) {
    console.error("Error evaluating plaintext password match:", err);
    return false;
  }
}

// Role-based authorization middleware
export const requireRole = (roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    if (!roles.includes(req.user!.role as UserRole)) {
      return res.status(403).json({ message: "Forbidden: Insufficient permissions" });
    }

    next();
  };
};

export function setupAuth(app: Express, storage: DBStorage) {
  const sessionSettings: session.SessionOptions = {
    secret: getSessionSecret(),
    resave: false,
    saveUninitialized: false,
    store: storage.sessionStore,
    rolling: true, // Extend session on every request (inactivity timeout)
    cookie: {
      maxAge: 15 * 60 * 1000, // 15 minutes inactivity limit
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.COOKIE_SECURE === "true",
    }
  };

  if (process.env.TRUST_PROXY === "1") {
    app.set("trust proxy", 1);
  }
  app.use(session(sessionSettings));
  app.use(passport.initialize());
  app.use(passport.session());

  // Security interceptor: users with forced password reset can only access profile or change password
  // Blocks access to all other operational APIs until mandatory password reset is completed
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.isAuthenticated() && req.user?.forcePasswordReset) {
      const allowedPaths = [
        "/api/user",
        "/api/user/profile",
        "/api/user/change-password",
        "/api/logout",
      ];
      if (req.path.startsWith("/api") && !allowedPaths.includes(req.path)) {
        return res.status(403).json({
          message: "You must update your password on your first login before accessing the system.",
          code: "PASSWORD_RESET_REQUIRED",
          forcePasswordReset: true,
        });
      }
    }
    next();
  });


  passport.use(
    new LocalStrategy(async (username, password, done) => {
      try {
        const user = await storage.getUserByUsername(username);
        if (!user) {
          return done(null, false, { message: "Invalid username or password", code: "USER_NOT_FOUND" } as any);
        }
        if (user.isDeleted) {
          return done(null, false, { message: "This account has been deactivated. Please contact an administrator.", code: "ACCOUNT_DEACTIVATED" } as any);
        }
        const isMatch = await comparePasswords(password, user.password);
        if (!isMatch) {
          return done(null, false, { message: "Invalid username or password", code: "INVALID_PASSWORD" } as any);
        }

        // Automatic security upgrade: If user password was unhashed / plaintext, transparently rehash it
        if (!user.password.includes(".")) {
          try {
            const upgradedHash = await hashPassword(password);
            await storage.updateUser(user.id, { password: upgradedHash });
          } catch (upgradeErr) {
            console.error("Failed to automatically upgrade unhashed password:", upgradeErr);
          }
        }

        return done(null, user);
      } catch (error: any) {
        console.error("Authentication internal error:", error);
        return done(error, false, { message: "Internal server error during authentication", code: "AUTH_INTERNAL_ERROR" } as any);
      }
    }),
  );

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id: number, done) => {
    try {
      const user = await storage.getUser(id);
      if (!user) {
        return done(null, false);
      }
      done(null, user);
    } catch (error) {
      done(error);
    }
  });

  const registerSchema = z.object({
    username: z.string().trim().min(3).max(64),
    password: z.string().min(8).max(128),
    email: z.string().trim().email().max(255),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    mobile: z.string().trim().max(20).optional(),
    course: z.string().trim().max(50).optional(),
    enrollmentNumber: z.string().trim().min(1).max(64),
    department: z.string().trim().max(100).optional(),
  }).strict();

  app.post("/api/register", authLimiter, async (req, res, next) => {
    try {
      if (process.env.ALLOW_SELF_REGISTRATION !== "true") {
        return res.status(403).json({ message: "Registration is currently closed" });
      }

      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          message: parsed.error.errors[0]?.message || "Invalid registration details",
          errors: parsed.error.errors,
        });
      }

      const safeData = parsed.data;

      const existingUser = await storage.getUserByUsername(safeData.username);
      if (existingUser) {
        return res.status(400).json({ message: "Username already exists" });
      }

      // Check for duplicate enrollment number
      const existingEnrollment = await storage.getUserByEnrollmentNumber(safeData.enrollmentNumber);
      if (existingEnrollment) {
        return res.status(400).json({
          message: "This enrollment number is already registered"
        });
      }

      const hashedPassword = await hashPassword(safeData.password);
      const user = await storage.createUser({
        username: safeData.username,
        password: hashedPassword,
        email: safeData.email,
        firstName: safeData.firstName,
        lastName: safeData.lastName,
        mobile: safeData.mobile,
        course: safeData.course,
        enrollmentNumber: safeData.enrollmentNumber,
        department: safeData.department,
        role: UserRole.STUDENT,
      });

      req.login(user, (err) => {
        if (err) return next(err);
        const { password, ...userWithoutPassword } = user;
        res.status(201).json(userWithoutPassword);
      });
    } catch (error) {
      next(error);
    }
  });

  app.post("/api/login", authLimiter, (req: Request, res: Response, next: NextFunction) => {
    passport.authenticate("local", (err: any, user: Express.User | false, info: any) => {
      if (err) {
        console.error("Login authentication error:", err);
        return res.status(500).json({
          message: err.message || "An internal error occurred during authentication",
          code: info?.code || "AUTH_SERVER_ERROR",
        });
      }
      if (!user) {
        return res.status(401).json({
          message: info?.message || "Invalid username or password",
          code: info?.code || "INVALID_CREDENTIALS",
        });
      }

      req.login(user, (err) => {
        if (err) {
          console.error("Login session establishment error:", err);
          return res.status(500).json({
            message: "Failed to establish user session",
            code: "SESSION_CREATION_FAILED",
          });
        }
        const { password, ...userWithoutPassword } = user;
        res.status(200).json({
          ...userWithoutPassword,
          code: "LOGIN_SUCCESS",
        });
      });
    })(req, res, next);
  });

  app.post("/api/logout", (req, res, next) => {
    req.logout((err) => {
      if (err) return next(err);
      res.sendStatus(200);
    });
  });

  app.get("/api/user", (req, res) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const { password, ...userWithoutPassword } = req.user;
    res.json(userWithoutPassword);
  });



  // Update own profile
  app.patch("/api/user/profile", async (req, res, next) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    try {
      const userRole = (req.user as any)?.role;
      const isAdminOrCoordinator = userRole === UserRole.ADMIN || userRole === UserRole.COORDINATOR;

      // RBAC check: Only ADMIN and COORDINATOR can modify designation
      if (req.body.designation !== undefined && req.body.designation !== (req.user as any)?.designation) {
        if (!isAdminOrCoordinator) {
          return res.status(403).json({
            message: "Access denied. Only administrators and coordinators can update designation.",
            field: "designation",
          });
        }
      }

      const allowedFields = ['firstName', 'lastName', 'email', 'prefix', 'mobile'];
      if (isAdminOrCoordinator) {
        allowedFields.push('designation');
      }

      const updateData = Object.entries(req.body).reduce((acc, [key, value]) => {
        if (allowedFields.includes(key)) {
          acc[key] = value;
        }
        return acc;
      }, {} as Record<string, any>);

      const user = await storage.updateUser(req.user.id, updateData);
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const { password, ...userWithoutPassword } = user;
      res.status(200).json(userWithoutPassword);
    } catch (error) {
      next(error);
    }
  });

  // Update own GitHub profile details
  app.patch("/api/user/github-profile", async (req, res, next) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    try {
      const normalized = normalizeGithubProfile({
        githubUsername: req.body?.githubUsername,
        githubProfileUrl: req.body?.githubProfileUrl,
        githubRepoUrl: req.body?.githubRepoUrl,
        githubEmail: req.body?.githubEmail,
      });

      const user = await storage.updateUser(req.user.id, {
        ...normalized,
        githubUpdatedAt: new Date(),
      });
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      const { password, ...userWithoutPassword } = user;
      res.status(200).json(userWithoutPassword);
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({
          message: error.errors[0]?.message || "Invalid GitHub profile details",
          errors: error.errors,
        });
      }
      next(error);
    }
  });

  // Change password
  app.post("/api/user/change-password", async (req, res, next) => {
    if (!req.isAuthenticated()) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    try {
      const { currentPassword, newPassword } = req.body;
      const user = await storage.getUser(req.user.id);

      if (!user || !(await comparePasswords(currentPassword, user.password))) {
        return res.status(400).json({ message: "Current password is incorrect" });
      }

      if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ message: "New password must be at least 6 characters long" });
      }

      // Generate secure hash for the new password and clear the forced reset flag
      const hashedPassword = await hashPassword(newPassword);
      const updatedUser = await storage.updateUser(req.user.id, {
        password: hashedPassword,
        forcePasswordReset: false,
      });

      if (req.user) {
        (req.user as any).forcePasswordReset = false;
      }

      const { password, ...userWithoutPassword } = updatedUser || user;
      res.status(200).json({
        message: "Password updated successfully",
        user: { ...userWithoutPassword, forcePasswordReset: false },
      });
    } catch (error) {
      next(error);
    }
  });


}
